import type {
  Career,
  Defender,
  Judge,
  Participant,
  RoomInfo,
  RoomSummary,
  Session,
} from '../../shared/types';

export const EMAIL_DOMAIN = '@uvm.edu.ve';
const SESSION_KEY = 'videochat.session';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined;
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Error ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

export function listCareers(): Promise<Career[]> {
  return request('/api/careers');
}

export function lookupDefender(email: string): Promise<Defender> {
  return request(`/api/lookup/defenders?email=${encodeURIComponent(email)}`);
}

export function lookupJudge(email: string): Promise<Judge> {
  return request(`/api/lookup/judges?email=${encodeURIComponent(email)}`);
}

export type DefenderPayload =
  | { id: number }
  | {
      firstName: string;
      lastName: string;
      idCard: string;
      email: string;
      careerId: number;
    };

export type JudgePayload =
  | { id: number }
  | {
      firstName: string;
      lastName: string;
      email: string;
    };

export interface CreateRoomPayload {
  title: string;
  description: string;
  defenders: DefenderPayload[];
  judges: JudgePayload[];
}

export function createRoom(payload: CreateRoomPayload): Promise<{ id: number; code: string }> {
  return request('/api/rooms', { method: 'POST', body: JSON.stringify(payload) });
}

export function getRoom(code: string): Promise<RoomInfo> {
  return request(`/api/rooms/${encodeURIComponent(code)}`);
}

export interface JoinRoomPayload {
  role: 'student' | 'judge' | 'guest';
  email?: string;
  username?: string;
}

export interface JoinRoomResponse {
  token: string;
  participant: Participant;
  room: RoomSummary;
}

export function joinRoom(code: string, payload: JoinRoomPayload): Promise<JoinRoomResponse> {
  return request(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createShareSession(
  code: string,
  token: string,
): Promise<{ token: string; participant: Participant }> {
  return request(`/api/rooms/${encodeURIComponent(code)}/share`, {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function saveSession(session: Session): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function loadSession(): Session | null {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY);
}
