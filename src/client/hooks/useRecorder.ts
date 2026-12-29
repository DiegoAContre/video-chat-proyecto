import { useEffect, useRef, useState } from 'react';

export type RecorderState = 'idle' | 'recording' | 'paused';

export interface RecorderControls {
  state: RecorderState;
  pauseResume: () => void;
  start: () => void;
  stop: () => void;
}

export function useRecorder(
  getAudioTracks: () => MediaStreamTrack[],
  getVideoTrack: () => MediaStreamTrack | null,
): RecorderControls {
  const [state, setState] = useState<RecorderState>('idle');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const start = () => {
    const videoTrack = getVideoTrack();
    if (!videoTrack) {
      throw new Error('No hay pantalla compartida activada');
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') return;

    const audioContext = new AudioContext();
    const destination = audioContext.createMediaStreamDestination();
    for (const track of getAudioTracks()) {
      if (track.readyState !== 'live') continue;
      const source = audioContext.createMediaStreamSource(new MediaStream([track]));
      source.connect(destination);
    }
    destination.stream.addTrack(videoTrack);

    const mimeType = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((candidate) =>
      MediaRecorder.isTypeSupported(candidate),
    );
    const recorder = mimeType
      ? new MediaRecorder(destination.stream, { mimeType })
      : new MediaRecorder(destination.stream);

    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
      const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `recorded-call.${extension}`;
      anchor.click();
      URL.revokeObjectURL(url);
    };

    recorder.start();
    recorderRef.current = recorder;
    audioContextRef.current = audioContext;
    setState('recording');
  };

  const pauseResume = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    if (recorder.state === 'recording') {
      recorder.pause();
      setState('paused');
    } else if (recorder.state === 'paused') {
      recorder.resume();
      setState('recording');
    }
  };

  const stop = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    recorderRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setState('idle');
  };

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
      void audioContextRef.current?.close().catch(() => undefined);
    };
  }, []);

  return { state, start, pauseResume, stop };
}
