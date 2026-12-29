import { useEffect, useState } from 'react';
import type { RoomInfo } from '../../shared/types';
import { buildOpeningSpeech, buildVerdictSpeech, capitalizeWords } from '../lib/speeches';
import { Modal } from './Modal';

interface RoomInfoModalProps {
  room: RoomInfo;
  onClose: () => void;
}

export function RoomInfoModal({ room, onClose }: RoomInfoModalProps) {
  return (
    <Modal
      title={
        <>
          Información de la sala{' '}
          <span className="badge" style={{ backgroundColor: '#1d555b' }}>
            {room.code}
          </span>
        </>
      }
      onClose={onClose}
    >
      <h2>{room.title}</h2>
      <p>{room.description}</p>
      <div className="container-fluid px-4">
        <div className="row row-cols-1 row-cols-md-2 g-3">
          {room.defenders.map(({ defender }) => (
            <div className="col" key={defender.id}>
              <div className="cardd p-2">
                <h4>
                  {capitalizeWords(defender.firstName)} {capitalizeWords(defender.lastName)}
                </h4>
                <p className="title">{defender.careerName}</p>
                <p>C.I: {defender.idCard}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

interface SpeechModalProps {
  title: string;
  value: string;
  onClose: () => void;
}

export function SpeechModal({ title, value, onClose }: SpeechModalProps) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  return (
    <Modal title={title} onClose={onClose}>
      <div className="input-group">
        <span className="input-group-text">
          <i className="fas fa-sticky-note me-2"></i>Anotaciones
        </span>
        <textarea
          className="form-control"
          aria-label="Anotaciones"
          style={{ minHeight: 245 }}
          value={text}
          onChange={(event) => setText(event.target.value)}
        ></textarea>
      </div>
    </Modal>
  );
}

export { buildOpeningSpeech, buildVerdictSpeech };
