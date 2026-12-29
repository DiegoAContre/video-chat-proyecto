import type { ServerWebSocket, WebSocketHandler } from 'bun';
import { CHAT_BOT_NAME, formatMessage } from '../shared/chat';
import type { ClientMessage, PublicParticipant, ServerMessage } from '../shared/protocol';
import type { Session } from '../shared/types';
import { clientMessageSchema } from '../shared/validation';
import type { SessionStore } from './session-store';

export interface WsData {
  session: Session | null;
  participant: PublicParticipant | null;
}

interface Connection {
  session: Session;
  participant: PublicParticipant;
  socket: ServerWebSocket<WsData>;
}

function send(socket: ServerWebSocket<WsData>, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

export function createWebSocketHandler(deps: { sessions: SessionStore }): WebSocketHandler<WsData> {
  const connections = new Map<string, Connection>();

  const sendToRoom = (
    roomId: number,
    message: ServerMessage,
    exceptParticipantId?: string,
  ): void => {
    const payload = JSON.stringify(message);
    for (const connection of connections.values()) {
      if (
        connection.session.room.id === roomId &&
        connection.participant.id !== exceptParticipantId
      ) {
        connection.socket.send(payload);
      }
    }
  };

  const broadcastChat = (roomId: number, username: string, text: string): void => {
    sendToRoom(roomId, { type: 'chat', message: formatMessage(username, text) });
  };

  const leave = (socket: ServerWebSocket<WsData>, announce: boolean): void => {
    const participant = socket.data.participant;
    if (!participant) return;
    const current = connections.get(participant.id);
    if (!current || current.socket !== socket) return;
    connections.delete(participant.id);
    if (!announce) return;
    sendToRoom(current.session.room.id, {
      type: 'participant-left',
      participantId: participant.id,
      peerId: participant.peerId,
    });
    broadcastChat(current.session.room.id, CHAT_BOT_NAME, `${participant.username} salió de la sala`);
  };

  const handleJoin = (
    socket: ServerWebSocket<WsData>,
    message: Extract<ClientMessage, { type: 'join' }>,
  ): void => {
    const session = deps.sessions.get(message.token);
    if (!session) {
      send(socket, { type: 'error', message: 'Sesión inválida' });
      socket.close(4001, 'Sesión inválida');
      return;
    }

    const participant: PublicParticipant = {
      id: session.participant.id,
      username: session.participant.username,
      role: session.participant.role,
      peerId: message.peerId,
    };

    const existing = connections.get(participant.id);
    if (existing) {
      connections.delete(participant.id);
      sendToRoom(existing.session.room.id, {
        type: 'participant-left',
        participantId: participant.id,
        peerId: existing.participant.peerId,
      });
      existing.socket.close(4000, 'Reconectado');
    }

    const participants = Array.from(connections.values())
      .filter((connection) => connection.session.room.id === session.room.id)
      .map((connection) => connection.participant);

    socket.data.session = session;
    socket.data.participant = participant;
    connections.set(participant.id, { session, participant, socket });

    send(socket, { type: 'joined', participant, participants });
    sendToRoom(session.room.id, { type: 'participant-joined', participant }, participant.id);
    broadcastChat(
      session.room.id,
      CHAT_BOT_NAME,
      `${participant.username} ha entrado a la sala`,
    );
  };

  const handleMessage = (
    socket: ServerWebSocket<WsData>,
    message: Extract<ClientMessage, { type: 'chat' | 'audio-request' | 'audio-control' | 'mute-all' }>,
  ): void => {
    const session = socket.data.session;
    const participant = socket.data.participant;
    if (!session || !participant) {
      send(socket, { type: 'error', message: 'Debes unirte a la sala primero' });
      return;
    }

    switch (message.type) {
      case 'chat': {
        broadcastChat(session.room.id, participant.username, message.text);
        break;
      }
      case 'audio-request': {
        if (participant.role !== 'guest') {
          send(socket, { type: 'error', message: 'Solo los invitados pueden solicitar audio' });
          break;
        }
        sendToRoom(
          session.room.id,
          {
            type: 'audio-request',
            participantId: participant.id,
            username: participant.username,
            requesting: message.requesting,
          },
          participant.id,
        );
        break;
      }
      case 'audio-control': {
        if (participant.role !== 'judge') {
          send(socket, { type: 'error', message: 'Solo el jurado puede controlar el audio' });
          break;
        }
        const target = connections.get(message.targetParticipantId);
        if (
          !target ||
          target.session.room.id !== session.room.id ||
          target.participant.role !== 'guest'
        ) {
          send(socket, { type: 'error', message: 'Invitado no encontrado en la sala' });
          break;
        }
        send(target.socket, { type: 'audio-control', allowed: message.allowed });
        break;
      }
      case 'mute-all': {
        if (participant.role !== 'judge') {
          send(socket, { type: 'error', message: 'Solo el jurado puede silenciar a los invitados' });
          break;
        }
        sendToRoom(session.room.id, { type: 'mute-all' }, participant.id);
        break;
      }
    }
  };

  return {
    data: {} as WsData,
    maxPayloadLength: 64 * 1024,
    message(socket, raw) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(String(raw));
      } catch {
        send(socket, { type: 'error', message: 'Mensaje inválido' });
        return;
      }

      const parsed = clientMessageSchema.safeParse(parsedJson);
      if (!parsed.success) {
        send(socket, { type: 'error', message: 'Mensaje inválido' });
        return;
      }

      if (parsed.data.type === 'join') {
        handleJoin(socket, parsed.data);
        return;
      }
      handleMessage(socket, parsed.data);
    },
    close(socket) {
      leave(socket, true);
    },
  };
}
