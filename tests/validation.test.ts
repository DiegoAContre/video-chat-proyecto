import { describe, expect, test } from 'bun:test';
import { CHAT_BOT_NAME, formatMessage } from '../src/shared/chat';
import {
  clientMessageSchema,
  createRoomSchema,
  joinRoomSchema,
} from '../src/shared/validation';
import { generateRoomCode } from '../src/server/room-code';
import { SessionStore } from '../src/server/session-store';

const validRoom = {
  title: 'Tesis de prueba',
  description: 'Descripción de la tesis',
  defenders: [
    {
      firstName: 'Ana',
      lastName: 'Pérez',
      idCard: '12345678',
      email: 'ana@uvm.edu.ve',
      careerId: 1,
    },
  ],
  judges: [
    { firstName: 'Luis', lastName: 'Gómez', email: 'luis@uvm.edu.ve' },
    { firstName: 'María', lastName: 'Díaz', email: 'maria@uvm.edu.ve' },
    { firstName: 'Pedro', lastName: 'Ruiz', email: 'pedro@uvm.edu.ve' },
  ],
};

describe('validation', () => {
  test('accepts a valid room payload', () => {
    expect(createRoomSchema.safeParse(validRoom).success).toBe(true);
  });

  test('rejects rooms without three judges, empty title or bad email', () => {
    expect(
      createRoomSchema.safeParse({ ...validRoom, judges: validRoom.judges.slice(0, 2) }).success,
    ).toBe(false);
    expect(createRoomSchema.safeParse({ ...validRoom, title: '   ' }).success).toBe(false);
    expect(
      createRoomSchema.safeParse({
        ...validRoom,
        defenders: [{ ...validRoom.defenders[0], email: 'invalido' }],
      }).success,
    ).toBe(false);
  });

  test('accepts up to two defenders', () => {
    const secondDefender = {
      firstName: 'Beto',
      lastName: 'López',
      idCard: '87654321',
      email: 'beto@uvm.edu.ve',
      careerId: 2,
    };
    expect(
      createRoomSchema.safeParse({
        ...validRoom,
        defenders: [...validRoom.defenders, secondDefender],
      }).success,
    ).toBe(true);
    expect(
      createRoomSchema.safeParse({
        ...validRoom,
        defenders: [...validRoom.defenders, secondDefender, secondDefender],
      }).success,
    ).toBe(false);
  });

  test('requires email for student/judge joins but not for guests', () => {
    expect(joinRoomSchema.safeParse({ role: 'student' }).success).toBe(false);
    expect(
      joinRoomSchema.safeParse({ role: 'student', email: 'ana@uvm.edu.ve' }).success,
    ).toBe(true);
    expect(joinRoomSchema.safeParse({ role: 'guest' }).success).toBe(true);
  });

  test('validates websocket messages', () => {
    expect(clientMessageSchema.safeParse({ type: 'join', token: 't', peerId: 'p' }).success).toBe(
      true,
    );
    expect(clientMessageSchema.safeParse({ type: 'chat', text: '   ' }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ type: 'unknown' }).success).toBe(false);
  });
});

describe('shared helpers', () => {
  test('formatMessage includes username, text and time', () => {
    const message = formatMessage('Ana', 'Hola');
    expect(message.username).toBe('Ana');
    expect(message.text).toBe('Hola');
    expect(typeof message.time).toBe('string');
    expect(CHAT_BOT_NAME).toBe('ChatBot');
  });

  test('generateRoomCode returns 12 uppercase hex characters', () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[0-9A-F]{12}$/);
    expect(generateRoomCode()).not.toBe(code);
  });

  test('SessionStore creates, retrieves and deletes sessions', () => {
    const store = new SessionStore();
    const room = { id: 1, code: 'ABCDEF123456', title: 'T', description: 'D' };
    const session = store.create(room, 'student', 'Ana_Pérez');
    expect(store.get(session.token)).toEqual(session);
    const share = store.createShare(session);
    expect(share.participant.role).toBe('share');
    expect(share.room).toEqual(room);
    store.delete(session.token);
    expect(store.get(session.token)).toBeUndefined();
  });
});
