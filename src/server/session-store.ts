import type { Participant, Role, RoomSummary, Session } from '../shared/types';

export class SessionStore {
  private readonly sessions = new Map<string, Session>();

  create(room: RoomSummary, role: Role, username: string): Session {
    const participant: Participant = { id: crypto.randomUUID(), username, role };
    const session: Session = { token: crypto.randomUUID(), participant, room };
    this.sessions.set(session.token, session);
    return session;
  }

  createShare(base: Session): Session {
    return this.create(base.room, 'share', `${base.participant.username} (pantalla)`);
  }

  get(token: string): Session | undefined {
    return this.sessions.get(token);
  }

  delete(token: string): void {
    this.sessions.delete(token);
  }

  clear(): void {
    this.sessions.clear();
  }
}
