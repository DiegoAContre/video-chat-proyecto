import type { BunRequest } from 'bun';
import { ZodError } from 'zod';
import type { RoomSummary } from '../shared/types';
import {
  createRoomSchema,
  emailSchema,
  joinRoomSchema,
  shareSessionSchema,
} from '../shared/validation';
import { RepositoryError, type Repository } from './repository';
import type { SessionStore } from './session-store';

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function errorResponse(message: string, status: number, details?: unknown): Response {
  return Response.json(
    { error: message, ...(details === undefined ? {} : { details }) },
    { status },
  );
}

async function parseJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError('JSON inválido');
  }
}

function withErrors<T extends Request>(
  handler: (req: T) => Promise<Response> | Response,
): (req: T) => Promise<Response> {
  return async (req: T) => {
    try {
      return await handler(req);
    } catch (error) {
      if (error instanceof ApiError) return errorResponse(error.message, error.status);
      if (error instanceof RepositoryError) return errorResponse(error.message, error.status);
      if (error instanceof ZodError) {
        return errorResponse(
          'Datos inválidos',
          400,
          error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        );
      }
      console.error(error);
      return errorResponse('Error interno del servidor', 500);
    }
  };
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

export interface AppDeps {
  repo: Repository;
  sessions: SessionStore;
}

export function createRoutes({ repo, sessions }: AppDeps) {
  const health = () => Response.json({ ok: true });

  const listCareers = withErrors(async () => Response.json(await repo.listCareers()));

  const lookupDefender = withErrors(async (req: Request) => {
    const email = emailSchema.parse(new URL(req.url).searchParams.get('email') ?? '');
    const defender = await repo.findDefenderByEmail(email);
    if (!defender) return errorResponse('Defensor no registrado', 404);
    return Response.json(defender);
  });

  const lookupJudge = withErrors(async (req: Request) => {
    const email = emailSchema.parse(new URL(req.url).searchParams.get('email') ?? '');
    const judge = await repo.findJudgeByEmail(email);
    if (!judge) return errorResponse('Juez no registrado', 404);
    return Response.json(judge);
  });

  const createRoom = withErrors(async (req: Request) => {
    const payload = createRoomSchema.parse(await parseJson(req));
    const result = await repo.createThesis({
      title: payload.title,
      description: payload.description,
      defenders: payload.defenders,
      judges: payload.judges,
    });
    return Response.json(result, { status: 201 });
  });

  const getRoom = withErrors(async (req: BunRequest<'/api/rooms/:code'>) => {
    const room = await repo.getRoomByCode(normalizeCode(req.params.code));
    if (!room) return errorResponse('Sala no encontrada', 404);
    return Response.json(room);
  });

  const joinRoom = withErrors(async (req: BunRequest<'/api/rooms/:code/join'>) => {
    const code = normalizeCode(req.params.code);
    const input = joinRoomSchema.parse(await parseJson(req));
    const room = await repo.getRoomByCode(code);
    if (!room) return errorResponse('Sala no encontrada', 404);

    let username: string;
    if (input.role === 'student') {
      if (!input.email) return errorResponse('Correo requerido', 400);
      const found = await repo.findDefenderInRoom(code, input.email);
      if (!found) {
        return errorResponse('El correo no coincide con un defensor de la sala', 403);
      }
      username = `${found.defender.firstName}_${found.defender.lastName}`;
    } else if (input.role === 'judge') {
      if (!input.email) return errorResponse('Correo requerido', 400);
      const found = await repo.findJudgeInRoom(code, input.email);
      if (!found) {
        return errorResponse('El correo no coincide con un jurado de la sala', 403);
      }
      username = `${found.judge.firstName}_${found.judge.lastName}`;
    } else {
      username = input.username ?? `Invitado-${crypto.randomUUID().slice(0, 6)}`;
    }

    const summary: RoomSummary = {
      id: room.id,
      code: room.code,
      title: room.title,
      description: room.description,
    };
    const session = sessions.create(summary, input.role, username);
    return Response.json({
      token: session.token,
      participant: session.participant,
      room: session.room,
    });
  });

  const createShareSession = withErrors(async (req: BunRequest<'/api/rooms/:code/share'>) => {
    const code = normalizeCode(req.params.code);
    const input = shareSessionSchema.parse(await parseJson(req));
    const base = sessions.get(input.token);
    if (!base || base.room.code !== code) {
      return errorResponse('Sesión inválida', 401);
    }
    if (base.participant.role === 'share') {
      return errorResponse('Sesión inválida', 400);
    }
    const share = sessions.createShare(base);
    return Response.json({ token: share.token, participant: share.participant });
  });

  return {
    '/api/health': { GET: health },
    '/api/careers': { GET: listCareers },
    '/api/lookup/defenders': { GET: lookupDefender },
    '/api/lookup/judges': { GET: lookupJudge },
    '/api/rooms': { POST: createRoom },
    '/api/rooms/:code': { GET: getRoom },
    '/api/rooms/:code/join': { POST: joinRoom },
    '/api/rooms/:code/share': { POST: createShareSession },
  };
}
