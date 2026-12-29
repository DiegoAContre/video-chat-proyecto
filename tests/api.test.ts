import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createFakeRepository, startTestServer } from './helpers';

const roomPayload = {
  title: 'Sistema de video-chat',
  description: 'Defensa de tesis de prueba',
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
};

let ctx: ReturnType<typeof startTestServer>;
let roomCode = '';

async function postJson(path: string, body: unknown) {
  const response = await fetch(`${ctx.baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: (await response.json()) as Record<string, unknown> };
}

beforeAll(async () => {
  ctx = startTestServer(createFakeRepository());
  const created = await postJson('/api/rooms', roomPayload);
  roomCode = String(created.data.code);
});

afterAll(() => {
  ctx.server.stop(true);
});

describe('HTTP API', () => {
  test('health and careers endpoints respond', async () => {
    const health = await fetch(`${ctx.baseUrl}/api/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    const careers = await fetch(`${ctx.baseUrl}/api/careers`);
    expect(careers.status).toBe(200);
    const list = (await careers.json()) as unknown[];
    expect(list.length).toBe(2);
  });

  test('creates a room and returns its full information', async () => {
    expect(roomCode).toMatch(/^TEST\d{8}$/);
    const response = await fetch(`${ctx.baseUrl}/api/rooms/${roomCode}`);
    expect(response.status).toBe(200);
    const room = (await response.json()) as {
      title: string;
      defenders: Array<{ role: string; defender: { firstName: string; careerName: string } }>;
      judges: Array<{ role: string; judge: { firstName: string } }>;
    };
    expect(room.title).toBe(roomPayload.title);
    expect(room.defenders[0]?.role).toBe('primary');
    expect(room.defenders[0]?.defender.firstName).toBe('Ana');
    expect(room.defenders[0]?.defender.careerName).toBe('Ing. Computación');
    expect(room.judges.map((item) => item.role)).toEqual(['tutor', 'president', 'member']);
  });

  test('rejects invalid room payloads and unknown rooms', async () => {
    const invalid = await postJson('/api/rooms', { ...roomPayload, judges: [] });
    expect(invalid.status).toBe(400);
    const missing = await fetch(`${ctx.baseUrl}/api/rooms/NOEXISTE`);
    expect(missing.status).toBe(404);
  });

  test('reuses existing people by id', async () => {
    const roomResponse = await fetch(`${ctx.baseUrl}/api/rooms/${roomCode}`);
    const room = (await roomResponse.json()) as {
      defenders: Array<{ defender: { id: number } }>;
      judges: Array<{ judge: { id: number } }>;
    };
    const defenderId = room.defenders[0]!.defender.id;
    const judgeIds = room.judges.map((item) => item.judge.id);
    const created = await postJson('/api/rooms', {
      title: 'Segunda sala',
      description: 'Reutiliza personas',
      defenders: [{ id: defenderId }],
      judges: judgeIds.map((id) => ({ id })),
    });
    expect(created.status).toBe(201);
    expect(created.data.code).not.toBe(roomCode);
  });

  test('lookup endpoints find registered people only', async () => {
    const found = await fetch(
      `${ctx.baseUrl}/api/lookup/defenders?email=ana%40uvm.edu.ve`,
    );
    expect(found.status).toBe(200);
    const defender = (await found.json()) as { firstName: string };
    expect(defender.firstName).toBe('Ana');

    const missing = await fetch(
      `${ctx.baseUrl}/api/lookup/defenders?email=nadie%40uvm.edu.ve`,
    );
    expect(missing.status).toBe(404);

    const judge = await fetch(`${ctx.baseUrl}/api/lookup/judges?email=luis%40uvm.edu.ve`);
    expect(judge.status).toBe(200);
  });

  test('joins as student, judge, guest and creates share sessions', async () => {
    const wrongEmail = await postJson(`/api/rooms/${roomCode}/join`, {
      role: 'student',
      email: 'otro@uvm.edu.ve',
    });
    expect(wrongEmail.status).toBe(403);

    const student = await postJson(`/api/rooms/${roomCode}/join`, {
      role: 'student',
      email: 'ana@uvm.edu.ve',
    });
    expect(student.status).toBe(200);
    expect((student.data.participant as { username: string }).username).toBe('Ana_Pérez');
    const studentToken = String(student.data.token);

    const judge = await postJson(`/api/rooms/${roomCode}/join`, {
      role: 'judge',
      email: 'luis@uvm.edu.ve',
    });
    expect(judge.status).toBe(200);
    expect((judge.data.participant as { role: string }).role).toBe('judge');

    const guest = await postJson(`/api/rooms/${roomCode}/join`, { role: 'guest' });
    expect(guest.status).toBe(200);
    expect((guest.data.participant as { username: string }).username).toMatch(/^Invitado-/);

    const share = await postJson(`/api/rooms/${roomCode}/share`, { token: studentToken });
    expect(share.status).toBe(200);
    expect((share.data.participant as { role: string }).role).toBe('share');

    const invalidShare = await postJson(`/api/rooms/${roomCode}/share`, { token: 'invalido' });
    expect(invalidShare.status).toBe(401);
  });
});
