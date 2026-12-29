import { useEffect, useRef } from 'react';

interface VideoTileProps {
  stream: MediaStream;
  muted?: boolean;
  hidden?: boolean;
}

export function VideoTile({ stream, muted = false, hidden = false }: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    element.srcObject = stream;
    void element.play().catch(() => undefined);
    return () => {
      element.srcObject = null;
    };
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      style={
        hidden
          ? { display: 'none' }
          : { width: '100%', height: 'auto', border: '1px solid #999' }
      }
    />
  );
}
