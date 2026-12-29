import { useEffect, useRef, useState } from 'react';
import Peer, { type MediaConnection } from 'peerjs';
import type { ChatMessage, PublicParticipant, ServerMessage } from '../../shared/protocol';
import type { Role, Session } from '../../shared/types';
import { RoomSocket } from '../lib/ws';

export interface RemoteStream {
  peerId: string;
  role: Role;
  stream: MediaStream;
}

export interface ShareStream {
  peerId: string;
  stream: MediaStream;
}

export interface AudioRequest {
  participantId: string;
  username: string;
  allowed: boolean;
}

function upsertBy<T>(items: T[], item: T, key: (value: T) => string): T[] {
  const index = items.findIndex((existing) => key(existing) === key(item));
  if (index === -1) return [...items, item];
  const next = [...items];
  next[index] = item;
  return next;
}

function mediaConstraintsFor(role: Role): MediaStreamConstraints {
  if (role === 'student') {
    return {
      video: {
        width: { min: 426, ideal: 640, max: 1280 },
        height: { min: 240, ideal: 480, max: 720 },
      },
      audio: true,
    };
  }
  if (role === 'judge') {
    return {
      video: {
        width: { min: 426, ideal: 854, max: 1280 },
        height: { min: 240, ideal: 480, max: 720 },
      },
      audio: true,
    };
  }
  return { video: true, audio: true };
}

export interface MediaRoom {
  localStream: MediaStream | null;
  participants: PublicParticipant[];
  remoteStreams: RemoteStream[];
  shareStreams: ShareStream[];
  chatMessages: ChatMessage[];
  audioRequests: AudioRequest[];
  micEnabled: boolean;
  mediaError: string | null;
  connected: boolean;
  toggleMic: () => void;
  controlGuest: (participantId: string, allowed: boolean) => void;
  removeGuest: (participantId: string) => void;
  muteAllGuests: () => void;
  sendChat: (text: string) => void;
}

export function useMediaRoom(session: Session): MediaRoom {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [participants, setParticipants] = useState<PublicParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<RemoteStream[]>([]);
  const [shareStreams, setShareStreams] = useState<ShareStream[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [audioRequests, setAudioRequests] = useState<AudioRequest[]>([]);
  const [micEnabled, setMicEnabled] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  const socketRef = useRef<RoomSocket | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callsRef = useRef(new Map<string, MediaConnection>());
  const rolesRef = useRef(new Map<string, Role>());

  useEffect(() => {
    let cancelled = false;
    const calls = callsRef.current;
    const roles = rolesRef.current;

    const removePeer = (peerId: string) => {
      const call = calls.get(peerId);
      if (call) {
        call.close();
        calls.delete(peerId);
      }
      roles.delete(peerId);
      setRemoteStreams((previous) => previous.filter((item) => item.peerId !== peerId));
      setShareStreams((previous) => previous.filter((item) => item.peerId !== peerId));
    };

    const callPeer = (participant: PublicParticipant) => {
      const peer = peerRef.current;
      const stream = localStreamRef.current;
      if (!peer || !stream || calls.has(participant.peerId)) return;

      roles.set(participant.peerId, participant.role);
      const call = peer.call(participant.peerId, stream, {
        metadata: { type: participant.role },
      });
      if (!call) return;
      calls.set(participant.peerId, call);

      call.on('stream', (remoteStream) => {
        if (participant.role === 'share') {
          setShareStreams((previous) =>
            upsertBy(previous, { peerId: participant.peerId, stream: remoteStream }, (item) => item.peerId),
          );
        } else {
          setRemoteStreams((previous) =>
            upsertBy(
              previous,
              { peerId: participant.peerId, role: participant.role, stream: remoteStream },
              (item) => item.peerId,
            ),
          );
        }
      });
      call.on('close', () => removePeer(participant.peerId));
      call.on('error', () => removePeer(participant.peerId));
    };

    const handleMessage = (message: ServerMessage) => {
      switch (message.type) {
        case 'joined':
          setConnected(true);
          setParticipants(message.participants);
          break;
        case 'participant-joined':
          setParticipants((previous) =>
            previous.some((participant) => participant.id === message.participant.id)
              ? previous
              : [...previous, message.participant],
          );
          callPeer(message.participant);
          break;
        case 'participant-left':
          setParticipants((previous) =>
            previous.filter((participant) => participant.id !== message.participantId),
          );
          setAudioRequests((previous) =>
            previous.filter((request) => request.participantId !== message.participantId),
          );
          removePeer(message.peerId);
          break;
        case 'chat':
          setChatMessages((previous) => [...previous.slice(-199), message.message]);
          break;
        case 'audio-request':
          setAudioRequests((previous) => {
            if (!message.requesting) {
              return previous.filter((item) => item.participantId !== message.participantId);
            }
            const existing = previous.find((item) => item.participantId === message.participantId);
            return upsertBy(
              previous,
              {
                participantId: message.participantId,
                username: message.username,
                allowed: existing?.allowed ?? false,
              },
              (item) => item.participantId,
            );
          });
          break;
        case 'audio-control': {
          const stream = localStreamRef.current;
          stream?.getAudioTracks().forEach((track) => {
            track.enabled = message.allowed;
          });
          setMicEnabled(message.allowed);
          break;
        }
        case 'mute-all': {
          if (session.participant.role === 'guest') {
            localStreamRef.current?.getAudioTracks().forEach((track) => {
              track.enabled = false;
            });
            setMicEnabled(false);
          }
          if (session.participant.role === 'judge') {
            setAudioRequests((previous) => previous.map((item) => ({ ...item, allowed: false })));
          }
          break;
        }
        case 'error':
          console.warn('WebSocket:', message.message);
          break;
      }
    };

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(
          mediaConstraintsFor(session.participant.role),
        );
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
        if (session.participant.role !== 'student') {
          stream.getVideoTracks().forEach((track) => {
            track.enabled = false;
          });
        }
        localStreamRef.current = stream;
        setLocalStream(stream);

        const peer = new Peer();
        peerRef.current = peer;

        peer.on('call', (call) => {
          call.answer(localStreamRef.current ?? undefined);
          const metadata = call.metadata as { type?: Role } | undefined;
          const role = metadata?.type ?? 'guest';
          roles.set(call.peer, role);
          calls.set(call.peer, call);
          call.on('stream', (remoteStream) => {
            if (role === 'share') {
              setShareStreams((previous) =>
                upsertBy(previous, { peerId: call.peer, stream: remoteStream }, (item) => item.peerId),
              );
            } else {
              setRemoteStreams((previous) =>
                upsertBy(
                  previous,
                  { peerId: call.peer, role, stream: remoteStream },
                  (item) => item.peerId,
                ),
              );
            }
          });
          call.on('close', () => removePeer(call.peer));
          call.on('error', () => removePeer(call.peer));
        });

        peer.on('open', (id) => {
          if (cancelled) return;
          const socket = new RoomSocket(session.token, () => id, handleMessage);
          socketRef.current = socket;
          socket.connect();
        });

        peer.on('error', (error) => {
          console.warn('PeerJS:', error);
        });
      } catch (error) {
        if (!cancelled) {
          setMediaError(
            error instanceof Error
              ? error.message
              : 'No se pudo acceder a la cámara o micrófono',
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      socketRef.current?.close();
      socketRef.current = null;
      for (const call of calls.values()) call.close();
      calls.clear();
      roles.clear();
      peerRef.current?.destroy();
      peerRef.current = null;
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setConnected(false);
    };
  }, [session.token, session.participant.role]);

  const sendMessage = (message: Parameters<RoomSocket['send']>[0]) => {
    socketRef.current?.send(message);
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    if (session.participant.role === 'guest') {
      if (micEnabled) {
        stream.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
        setMicEnabled(false);
        sendMessage({ type: 'audio-request', requesting: false });
      } else {
        sendMessage({ type: 'audio-request', requesting: true });
      }
      return;
    }
    const next = !micEnabled;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicEnabled(next);
  };

  const controlGuest = (participantId: string, allowed: boolean) => {
    sendMessage({ type: 'audio-control', targetParticipantId: participantId, allowed });
    setAudioRequests((previous) =>
      previous.map((item) =>
        item.participantId === participantId ? { ...item, allowed } : item,
      ),
    );
  };

  const removeGuest = (participantId: string) => {
    sendMessage({ type: 'audio-control', targetParticipantId: participantId, allowed: false });
    setAudioRequests((previous) => previous.filter((item) => item.participantId !== participantId));
  };

  const muteAllGuests = () => {
    sendMessage({ type: 'mute-all' });
    setAudioRequests((previous) => previous.map((item) => ({ ...item, allowed: false })));
  };

  const sendChat = (text: string) => {
    const trimmed = text.trim();
    if (trimmed) sendMessage({ type: 'chat', text: trimmed });
  };

  return {
    localStream,
    participants,
    remoteStreams,
    shareStreams,
    chatMessages,
    audioRequests,
    micEnabled,
    mediaError,
    connected,
    toggleMic,
    controlGuest,
    removeGuest,
    muteAllGuests,
    sendChat,
  };
}
