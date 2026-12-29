import { useEffect, useRef, useState } from 'react';
import Peer, { type MediaConnection } from 'peerjs';
import Swal from 'sweetalert2';
import type { ServerMessage } from '../../shared/protocol';
import { VideoTile } from '../components/VideoTile';
import { RoomSocket } from '../lib/ws';

interface SharePageProps {
  token: string | null;
}

export function SharePage({ token }: SharePageProps) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [sharing, setSharing] = useState(false);
  const peerRef = useRef<Peer | null>(null);
  const socketRef = useRef<RoomSocket | null>(null);
  const callsRef = useRef(new Map<string, MediaConnection>());
  const streamRef = useRef<MediaStream | null>(null);

  const cleanup = () => {
    socketRef.current?.close();
    socketRef.current = null;
    for (const call of callsRef.current.values()) call.close();
    callsRef.current.clear();
    peerRef.current?.destroy();
    peerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => cleanup, []);

  const stopSharing = () => {
    cleanup();
    setStream(null);
    setSharing(false);
  };

  const startSharing = async () => {
    if (!token) return;
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'window',
          width: { min: 426, ideal: 854, max: 1280 },
          height: { min: 240, ideal: 480, max: 720 },
        } as MediaTrackConstraints,
        audio: false,
      });
      streamRef.current = displayStream;
      setStream(displayStream);

      const peer = new Peer();
      peerRef.current = peer;

      peer.on('call', (call) => {
        call.answer(displayStream);
        callsRef.current.set(call.peer, call);
        call.on('close', () => callsRef.current.delete(call.peer));
      });

      peer.on('open', (id) => {
        const socket = new RoomSocket(token, () => id, (message: ServerMessage) => {
          if (message.type === 'participant-joined') {
            if (callsRef.current.has(message.participant.peerId)) return;
            const call = peer.call(message.participant.peerId, displayStream, {
              metadata: { type: 'share' },
            });
            if (call) {
              callsRef.current.set(message.participant.peerId, call);
              call.on('close', () => callsRef.current.delete(message.participant.peerId));
            }
          } else if (message.type === 'participant-left') {
            const call = callsRef.current.get(message.peerId);
            if (call) {
              call.close();
              callsRef.current.delete(message.peerId);
            }
          }
        });
        socketRef.current = socket;
        socket.connect();
        setSharing(true);
      });

      peer.on('error', (error) => {
        console.warn('PeerJS:', error);
      });

      const videoTrack = displayStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => stopSharing();
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') return;
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error instanceof Error ? error.message : 'No se pudo compartir la pantalla',
      });
    }
  };

  if (!token) {
    return (
      <div className="container pt-5 text-center text-dark">
        <h2>Enlace de compartir inválido</h2>
        <a className="btn btn-primary" href="#/">
          Volver al inicio
        </a>
      </div>
    );
  }

  return (
    <div className="container-fluid pt-4 px-4">
      <div className="row g-4">
        <div className="col-sm-12 col-xl-9">
          <div
            className="bg-light text-center rounded p-2 contenedor"
            style={{ minHeight: 500 }}
          >
            <div id="share-container" style={{ display: 'flex', justifyContent: 'center' }}>
              {stream ? <VideoTile stream={stream} muted /> : null}
            </div>
          </div>
        </div>
        <div className="col-sm-12 col-xl-3">
          <div className="bg-light text-center rounded p-2 contenedor">
            <div className="row mb-2">
              <h4 className="text-dark">Controles del compartir pantalla</h4>
              <div className="btn-group" role="group">
                <button
                  id="start"
                  title="Empezar a transmitir"
                  className="btn btn-info text-dark w-50"
                  type="button"
                  disabled={sharing}
                  onClick={() => void startSharing()}
                >
                  <i className="fas fa-play me-2"></i>Empezar
                </button>
                <button
                  id="stop"
                  title="Finalizar transmisión"
                  className="btn btn-danger text-dark w-50"
                  type="button"
                  disabled={!sharing}
                  onClick={stopSharing}
                >
                  <i className="fas fa-pause me-2"></i>Detener
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
