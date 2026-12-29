import type { ClientMessage, ServerMessage } from '../src/shared/protocol';
import type {
  Career,
  Defender,
  DefenderRole,
  Judge,
  JudgeRole,
  RoomInfo,
  ThesisDefender,
  ThesisJudge,
} from '../src/shared/types';
import { RepositoryError, type Repository } from '../src/server/repository';
import { createRoutes } from '../src/server/routes';
import { SessionStore } from '../src/server/session-store';
import { createWebSocketHandler, type WsData } from '../src/server/ws';

export function createFakeRepository(seed?: { careers?: Career[] }): Repository {
  const careers: Career[] = seed?.careers ?? [
    { id: 1, name: 'Ing. Industrial' },
    { id: 2, name: 'Ing. Computación' },
  ];
  const defenders = new Map<number, Defender>();
  const judges = new Map<number, Judge>();
  const rooms = new Map<string, RoomInfo>();
  let nextDefenderId = 1;
  let nextJudgeId = 1;
  let nextRoomId = 1;

  return {
    async listCareers() {
      return [...careers];
    },

    async findDefenderByEmail(email) {
      return [...defenders.values()].find((defender) => defender.email === email) ?? null;
    },

    async findJudgeByEmail(email) {
      return [...judges.values()].find((judge) => judge.email === email) ?? null;
    },

    async createThesis(data) {
      const defenderRoles: DefenderRole[] = ['primary', 'secondary'];
      const resolvedDefenders: ThesisDefender[] = [];
      for (let i = 0; i < data.defenders.length; i += 1) {
        const input = data.defenders[i]!;
        if ('id' in input) {
          const existing = defenders.get(input.id);
          if (!existing) throw new RepositoryError(`Defensor no encontrado (id ${input.id})`);
          resolvedDefenders.push({ role: defenderRoles[i]!, defender: existing });
        } else {
          if ([...defenders.values()].some((defender) => defender.email === input.email)) {
            throw new RepositoryError('Ya existe un defensor con ese correo', 409);
          }
          const career = careers.find((item) => item.id === input.careerId);
          if (!career) throw new RepositoryError('Carrera no encontrada');
          const defender: Defender = {
            id: nextDefenderId++,
            firstName: input.firstName,
            lastName: input.lastName,
            idCard: input.idCard,
            email: input.email,
            careerId: input.careerId,
            careerName: career.name,
          };
          defenders.set(defender.id, defender);
          resolvedDefenders.push({ role: defenderRoles[i]!, defender });
        }
      }

      const judgeRoles: JudgeRole[] = ['tutor', 'president', 'member'];
      const resolvedJudges: ThesisJudge[] = [];
      for (let i = 0; i < data.judges.length; i += 1) {
        const input = data.judges[i]!;
        if ('id' in input) {
          const existing = judges.get(input.id);
          if (!existing) throw new RepositoryError(`Juez no encontrado (id ${input.id})`);
          resolvedJudges.push({ role: judgeRoles[i]!, judge: existing });
        } else {
          if ([...judges.values()].some((judge) => judge.email === input.email)) {
            throw new RepositoryError('Ya existe un juez con ese correo', 409);
          }
          const judge: Judge = {
            id: nextJudgeId++,
            firstName: input.firstName,
            lastName: input.lastName,
            email: input.email,
          };
          judges.set(judge.id, judge);
          resolvedJudges.push({ role: judgeRoles[i]!, judge });
        }
      }

      const code = `TEST${String(nextRoomId).padStart(8, '0')}`;
      const room: RoomInfo = {
        id: nextRoomId++,
        code,
        title: data.title,
        description: data.description,
        defenders: resolvedDefenders,
        judges: resolvedJudges,
      };
      rooms.set(code, room);
      return { id: room.id, code };
    },

    async getRoomByCode(code) {
      return rooms.get(code) ?? null;
    },

    async findDefenderInRoom(code, email) {
      const room = rooms.get(code);
      const found = room?.defenders.find(({ defender }) => defender.email === email);
      return found ? { defender: found.defender } : null;
    },

    async findJudgeInRoom(code, email) {
      const room = rooms.get(code);
      const found = room?.judges.find(({ judge }) => judge.email === email);
      return found ? { judge: found.judge } : null;
    },
  };
}

export function startTestServer(repo: Repository = createFakeRepository()) {
  const sessions = new SessionStore();
  const websocket = createWebSocketHandler({ sessions });
  const server = Bun.serve({
    port: 0,
    routes: createRoutes({ repo, sessions }),
    fetch(req, server) {
      const url = new URL(req.url);
      if (url.pathname === '/ws') {
        const upgraded = server.upgrade(req, {
          data: { session: null, participant: null } satisfies WsData,
        });
        if (upgraded) return undefined;
        return new Response('WebSocket upgrade failed', { status: 400 });
      }
      return new Response('Not Found', { status: 404 });
    },
    websocket,
  });
  const url = new URL(server.url);
  const wsUrl = `${url.protocol === 'https:' ? 'wss' : 'ws'}://${url.host}/ws`;
  return { server, sessions, repo, baseUrl: url.origin, wsUrl };
}

export class TestWsClient {
  private readonly queue: ServerMessage[] = [];
  private readonly waiters: Array<{
    match: (message: ServerMessage) => boolean;
    resolve: (message: ServerMessage) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];
  private readonly socket: WebSocket;

  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.socket.onmessage = (event) => {
      this.queue.push(JSON.parse(String(event.data)) as ServerMessage);
      this.flush();
    };
  }

  async open(): Promise<void> {
    if (this.socket.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.socket.addEventListener('open', () => resolve(), { once: true });
      this.socket.addEventListener('error', () => reject(new Error('WebSocket error')), {
        once: true,
      });
    });
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  waitFor<T extends ServerMessage['type']>(
    type: T,
    predicate?: (message: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 2000,
  ): Promise<Extract<ServerMessage, { type: T }>> {
    type Match = Extract<ServerMessage, { type: T }>;
    const match = (message: ServerMessage): boolean =>
      message.type === type && (predicate ? predicate(message as Match) : true);
    const existingIndex = this.queue.findIndex(match);
    if (existingIndex !== -1) {
      const [message] = this.queue.splice(existingIndex, 1);
      return Promise.resolve(message as Match);
    }
    return new Promise<Match>((resolve, reject) => {
      const waiter = {
        match,
        resolve: (message: ServerMessage) => resolve(message as Match),
        reject,
        timer: setTimeout(() => {
          const index = this.waiters.indexOf(waiter);
          if (index !== -1) this.waiters.splice(index, 1);
          reject(new Error(`Timeout esperando mensaje "${type}"`));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  private flush(): void {
    for (let i = 0; i < this.waiters.length; i += 1) {
      const waiter = this.waiters[i]!;
      const index = this.queue.findIndex(waiter.match);
      if (index !== -1) {
        const [message] = this.queue.splice(index, 1);
        clearTimeout(waiter.timer);
        this.waiters.splice(i, 1);
        i -= 1;
        waiter.resolve(message!);
      }
    }
  }

  close(): void {
    this.socket.close();
  }
}
