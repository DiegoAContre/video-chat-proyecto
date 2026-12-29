import { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import type { RoomInfo, Session } from '../../shared/types';
import { Chat } from '../components/Chat';
import { RoomInfoModal, SpeechModal } from '../components/RoomModals';
import { VideoTile } from '../components/VideoTile';
import { useMediaRoom } from '../hooks/useMediaRoom';
import { useRecorder } from '../hooks/useRecorder';
import { clearSession, createShareSession, getRoom, loadSession } from '../lib/api';
import { buildOpeningSpeech, buildVerdictSpeech } from '../lib/speeches';

type RoomModal = 'info' | 'opening' | 'verdict' | null;

function MissingSession() {
  return (
    <div className="container pt-5 text-center text-dark">
      <h2>No hay una sesión activa en esta sala</h2>
      <p>Ingresa nuevamente desde la página principal.</p>
      <a className="btn btn-primary" href="#/">
        Volver al inicio
      </a>
    </div>
  );
}

export function RoomPage() {
  const session = useMemo(() => loadSession(), []);
  if (!session || session.participant.role === 'share') {
    return <MissingSession />;
  }
  return <RoomView session={session} />;
}

function RoomView({ session }: { session: Session }) {
  const role = session.participant.role;
  const media = useMediaRoom(session);
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [modal, setModal] = useState<RoomModal>(null);

  const recorder = useRecorder(
    () => {
      const tracks: MediaStreamTrack[] = [];
      if (media.localStream) tracks.push(...media.localStream.getAudioTracks());
      for (const remote of media.remoteStreams) {
        tracks.push(...remote.stream.getAudioTracks());
      }
      return tracks;
    },
    () => media.shareStreams[0]?.stream.getVideoTracks()[0] ?? null,
  );

  useEffect(() => {
    let cancelled = false;
    getRoom(session.room.code)
      .then((info) => {
        if (!cancelled) setRoomInfo(info);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [session.room.code]);

  const exit = () => {
    clearSession();
    window.location.hash = '#/';
  };

  const openShare = async () => {
    try {
      const share = await createShareSession(session.room.code, session.token);
      const baseUrl = `${window.location.origin}${window.location.pathname}`;
      window.open(`${baseUrl}#/share?token=${encodeURIComponent(share.token)}`, '_blank');
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error instanceof Error ? error.message : 'No se pudo abrir el compartir pantalla',
      });
    }
  };

  const handleMicClick = () => {
    if (role === 'guest' && !media.micEnabled) {
      media.toggleMic();
      void Swal.fire({
        position: 'top-end',
        icon: 'info',
        title: 'Has solicitado activar tu micrófono',
        showConfirmButton: false,
        timer: 1500,
      });
      return;
    }
    media.toggleMic();
  };

  const openModal = async (kind: Exclude<RoomModal, null>) => {
    if (!roomInfo) {
      try {
        const info = await getRoom(session.room.code);
        setRoomInfo(info);
      } catch (error) {
        await Swal.fire({
          icon: 'error',
          title: 'Error',
          text: error instanceof Error ? error.message : 'No se pudo cargar la información',
        });
        return;
      }
    }
    setModal(kind);
  };

  const startRecording = () => {
    try {
      recorder.start();
    } catch (error) {
      void Swal.fire({
        position: 'top-end',
        icon: 'error',
        title: error instanceof Error ? error.message : 'No hay pantalla compartida activada',
        showConfirmButton: false,
        timer: 1500,
      });
    }
  };

  if (media.mediaError) {
    return (
      <div className="container pt-5 text-center text-dark">
        <h2>No se pudo iniciar la cámara o el micrófono</h2>
        <p>{media.mediaError}</p>
        <p>Verifica los permisos del navegador y que estés usando HTTPS o localhost.</p>
        <button type="button" className="btn btn-primary" onClick={exit}>
          Volver al inicio
        </button>
      </div>
    );
  }

  const micButtonClass = media.micEnabled
    ? 'btn btn-success w-50 text-dark'
    : 'btn btn-warning w-50';
  const micTitle = media.micEnabled ? 'Desactivar el micrófono' : 'Activar el micrófono';

  return (
    <div className="container-fluid pt-4 px-4">
      <div className="row g-4">
        <div className={role === 'judge' ? 'col-sm-12 col-xl-9 mb-4' : 'col-sm-12 col-xl-9'}>
          <div
            className="bg-light text-center rounded p-2 contenedor"
            style={{ minHeight: 500 }}
          >
            <div id="video-share" style={{ display: 'block', boxSizing: 'border-box', width: '100%' }}>
              {media.shareStreams.map((item) => (
                <VideoTile key={item.peerId} stream={item.stream} />
              ))}
            </div>
          </div>
          {role === 'judge' ? (
            <div className="mt-4">
              <Chat messages={media.chatMessages} onSend={media.sendChat} />
            </div>
          ) : null}
        </div>

        <div className="col-sm-12 col-xl-3">
          <div className="bg-light text-center rounded p-2 mb-4 contenedor">
            <div className="row">
              <div className="btn-group mb-1" role="group">
                {role === 'judge' || role === 'guest' ? (
                  <button
                    title="Abrir panel informativo de la defensa"
                    type="button"
                    className="btn btn-info text-dark w-20"
                    onClick={() => void openModal('info')}
                  >
                    <i className="far fa-address-card me-2"></i>
                  </button>
                ) : null}
                <button
                  title={micTitle}
                  className={micButtonClass}
                  id="btn-sound"
                  onClick={handleMicClick}
                  type="button"
                >
                  <i
                    id="icon-sound"
                    className={`fas ${media.micEnabled ? 'fa-volume-up' : 'fa-volume-mute'} me-2`}
                  ></i>
                  Sonido
                </button>
                {role === 'student' ? (
                  <button
                    title="Abrir una pestaña de vista previa para el compartir pantalla"
                    type="button"
                    className="btn btn-info w-40"
                    onClick={() => void openShare()}
                  >
                    <i className="fas fa-desktop me-2"></i>Compartir
                  </button>
                ) : null}
                <button
                  className="btn btn-danger w-20"
                  type="button"
                  onClick={exit}
                  title="Salir de la sala"
                >
                  <i className="fas fa-ban me-2"></i>Salir
                </button>
              </div>
            </div>
          </div>

          {role === 'judge' ? (
            <div className="btn-group mb-4 w-100" role="group">
              <button
                title="Abrir panel de modelo de discurso de apertura"
                type="button"
                className="btn btn-primary text-dark w-50"
                onClick={() => void openModal('opening')}
              >
                <i className="fas fa-book-reader me-2"></i> Apertura
              </button>
              <button
                title="Abrir panel de modelo del veredicto final"
                type="button"
                className="btn btn-outline-dark w-50"
                onClick={() => void openModal('verdict')}
              >
                <i className="fas fa-graduation-cap me-2"></i> Veredicto
              </button>
            </div>
          ) : null}

          <div
            className="bg-light text-center rounded p-2 mb-4 contenedor"
            style={{ minHeight: 250 }}
          >
            <div id="video-grid" style={{ display: 'block', boxSizing: 'border-box', width: '100%' }}>
              {media.localStream ? (
                <VideoTile stream={media.localStream} muted hidden={role !== 'student'} />
              ) : null}
              {media.remoteStreams.map((item) => (
                <VideoTile key={item.peerId} stream={item.stream} />
              ))}
            </div>
          </div>

          {role === 'judge' ? (
            <>
              <div className="bg-light text-dark rounded p-2 mb-4 contenedor">
                <div className="row">
                  <h5
                    className="text-center"
                    title="Primero los visitantes deben solicitar usar el audio"
                  >
                    Control de sonido invitados
                  </h5>
                  <div className="container">
                    <ul className="list-group">
                      {media.audioRequests.map((request) => (
                        <li
                          key={request.participantId}
                          className="list-group-item d-flex justify-content-between align-items-center"
                        >
                          <small>{request.username}</small>
                          <div className="btn-group">
                            <button
                              type="button"
                              className={`btn ${request.allowed ? 'btn-success' : 'btn-warning'}`}
                              onClick={() =>
                                media.controlGuest(request.participantId, !request.allowed)
                              }
                            >
                              <i className="fas fa-microphone-alt"></i>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              title="Quitar invitado del control de audio"
                              onClick={() => media.removeGuest(request.participantId)}
                            >
                              <i className="fas fa-ban"></i>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="d-grid mt-2">
                    <button
                      title="Silencia a todos los invitados"
                      type="button"
                      className="text-dark btn btn-danger btn-block"
                      onClick={media.muteAllGuests}
                    >
                      Silenciar Todos
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-light text-dark rounded p-2 mb-4 contenedor">
                <div className="row">
                  <h5
                    className="text-center"
                    title="Para poder grabar la defensa es necesario que el defensor active el compartir material"
                  >
                    Grabar material
                  </h5>
                  <div className="btn-group" role="group">
                    {recorder.state === 'idle' ? (
                      <button
                        title="Empezar a grabar la defensa"
                        type="button"
                        className="btn btn-primary text-dark"
                        onClick={startRecording}
                      >
                        Empezar
                      </button>
                    ) : (
                      <>
                        <button
                          title={recorder.state === 'paused' ? 'Reanudar la grabación' : 'Pausar la grabación'}
                          type="button"
                          className="btn btn-outline-warning w-50"
                          onClick={recorder.pauseResume}
                        >
                          {recorder.state === 'paused' ? 'Reanudar' : 'Pausar'}
                        </button>
                        <button
                          title="Finalizar y descargar la grabación"
                          type="button"
                          className="btn btn-outline-danger w-50"
                          onClick={recorder.stop}
                        >
                          Detener
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {modal === 'info' && roomInfo ? (
        <RoomInfoModal room={roomInfo} onClose={() => setModal(null)} />
      ) : null}
      {modal === 'opening' && roomInfo ? (
        <SpeechModal
          title="Discurso de Apertura"
          value={buildOpeningSpeech(roomInfo)}
          onClose={() => setModal(null)}
        />
      ) : null}
      {modal === 'verdict' && roomInfo ? (
        <SpeechModal
          title="Veredicto final"
          value={buildVerdictSpeech(roomInfo)}
          onClose={() => setModal(null)}
        />
      ) : null}
    </div>
  );
}
