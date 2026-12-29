import type { Role } from './types';

export interface PublicParticipant {
  id: string;
  username: string;
  role: Role;
  peerId: string;
}

export interface ChatMessage {
  username: string;
  text: string;
  time: string;
}

export type ClientMessage =
  | { type: 'join'; token: string; peerId: string }
  | { type: 'chat'; text: string }
  | { type: 'audio-request'; requesting: boolean }
  | { type: 'audio-control'; targetParticipantId: string; allowed: boolean }
  | { type: 'mute-all' };

export type ServerMessage =
  | { type: 'joined'; participant: PublicParticipant; participants: PublicParticipant[] }
  | { type: 'participant-joined'; participant: PublicParticipant }
  | { type: 'participant-left'; participantId: string; peerId: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'audio-request'; participantId: string; username: string; requesting: boolean }
  | { type: 'audio-control'; allowed: boolean }
  | { type: 'mute-all' }
  | { type: 'error'; message: string };
