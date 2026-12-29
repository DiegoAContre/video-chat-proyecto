import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { TestWsClient, createFakeRepository, startTestServer } from './helpers';

let ctx: ReturnType<typeof startTestServer>;
let studentToken = '';
let judgeToken = '';
let guestToken = '';
let guestParticipantId = '';

beforeAll(async () => {
  ctx = startTestServer(createFakeRepository());
  const { code } = await ctx.repo.createThesis({
    title: 'Sala WS',
    description: 'Pruebas de WebSocket',
    defenders: [
      {
        firstName: 'Ana',
        lastName: 'Pérez',
        idCard: '12345678',
        email: 'ana@uvm.edu.ve',
        careerId: 2,
      },
    ],
    judges: [
      { firstName: 'Luis', lastName: 'Gómez', email: 'luis@uvm.edu.ve' },
      { firstName: 'María', lastName: 'Díaz', email: 'maria@uvm.edu.ve' },
      { firstName: 'Pedro', lastName: 'Ruiz', email: 'pedro@uvm.edu.ve' },
    ],
  });
  const roomResponse = await fetch(`${ctx.baseUrl}/api/rooms/${code}`);
  const room = (await roomResponse.json()) as {
    id: number;
    code: string;
    title: string;
    description: string;
  };
  const summary = {
    id: room.id,
    code: room.code,
    title: room.title,
    description: room.description,
  };
  studentToken = ctx.sessions.create(summary, 'student', 'Ana_Pérez').token;
  judgeToken = ctx.sessions.create(summary, 'judge', 'Luis_Gómez').token;
  const guestSession = ctx.sessions.create(summary, 'guest', 'Invitado-abc123');
  guestToken = guestSession.token;
  guestParticipantId = guestSession.participant.id;
});

afterAll(() => {
  ctx.server.stop(true);
});

describe('WebSocket signaling', () => {
  test('joins, broadcasts presence, chat, audio controls and disconnect', async () => {
    const student = new TestWsClient(ctx.wsUrl);
    const judge = new TestWsClient(ctx.wsUrl);
    const guest = new TestWsClient(ctx.wsUrl);
    await Promise.all([student.open(), judge.open(), guest.open()]);

    try {
      student.send({ type: 'join', token: studentToken, peerId: 'peer-student' });
      const studentJoined = await student.waitFor('joined');
      expect(studentJoined.participant.username).toBe('Ana_Pérez');
      expect(studentJoined.participants).toEqual([]);

      judge.send({ type: 'join', token: judgeToken, peerId: 'peer-judge' });
      const judgeJoined = await judge.waitFor('joined');
      expect(judgeJoined.participants.map((participant) => participant.peerId)).toEqual([
        'peer-student',
      ]);

      const studentSeesJudge = await student.waitFor('participant-joined');
      expect(studentSeesJudge.participant.peerId).toBe('peer-judge');
      expect(studentSeesJudge.participant.role).toBe('judge');

      guest.send({ type: 'join', token: guestToken, peerId: 'peer-guest' });
      const guestJoined = await guest.waitFor('joined');
      expect(guestJoined.participant.id).toBe(guestParticipantId);
      await judge.waitFor(
        'participant-joined',
        (message) => message.participant.peerId === 'peer-guest',
      );
      await student.waitFor(
        'participant-joined',
        (message) => message.participant.peerId === 'peer-guest',
      );

      student.send({ type: 'chat', text: 'Hola a todos' });
      const studentChat = await student.waitFor(
        'chat',
        (message) => message.message.text === 'Hola a todos',
      );
      expect(studentChat.message.username).toBe('Ana_Pérez');
      await judge.waitFor('chat', (message) => message.message.text === 'Hola a todos');

      guest.send({ type: 'audio-request', requesting: true });
      const request = await judge.waitFor(
        'audio-request',
        (message) => message.participantId === guestParticipantId && message.requesting,
      );
      expect(request.username).toBe('Invitado-abc123');

      guest.send({ type: 'audio-control', targetParticipantId: guestParticipantId, allowed: true });
      const unauthorized = await guest.waitFor('error');
      expect(unauthorized.message).toContain('Solo el jurado');

      judge.send({
        type: 'audio-control',
        targetParticipantId: guestParticipantId,
        allowed: true,
      });
      const control = await guest.waitFor('audio-control');
      expect(control.allowed).toBe(true);

      judge.send({ type: 'mute-all' });
      await guest.waitFor('mute-all');

      guest.close();
      const left = await judge.waitFor(
        'participant-left',
        (message) => message.peerId === 'peer-guest',
      );
      expect(left.participantId).toBe(guestParticipantId);
    } finally {
      student.close();
      judge.close();
      guest.close();
    }
  });

  test('rejects invalid tokens and unjoined messages', async () => {
    const client = new TestWsClient(ctx.wsUrl);
    await client.open();
    try {
      client.send({ type: 'chat', text: 'sin unir' });
      const error = await client.waitFor('error');
      expect(error.message).toContain('unirte');

      client.send({ type: 'join', token: 'token-invalido', peerId: 'peer-x' });
      const invalid = await client.waitFor('error');
      expect(invalid.message).toContain('Sesión inválida');
    } finally {
      client.close();
    }
  });
});
