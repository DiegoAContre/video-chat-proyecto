import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage } from '../../shared/protocol';

interface ChatProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
}

export function Chat({ messages, onSend }: ChatProps) {
  const [text, setText] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    onSend(value);
    setText('');
  };

  return (
    <div className="bg-light rounded p-4 contenedor">
      <div className="chat-messages text-dark mb-2" ref={containerRef}>
        {messages.map((message, index) => (
          <div
            key={index}
            className="d-flex align-items-center border-bottom border-dark border-1 py-2"
          >
            <div className="w-100 ms-3">
              <div className="d-flex w-100 justify-content-between">
                <h6 className="mb-0">{message.username}</h6>
                <small>{message.time}</small>
              </div>
              <span>{message.text}</span>
            </div>
          </div>
        ))}
      </div>
      <form id="chat-form" onSubmit={handleSubmit}>
        <div className="text-dark p-4 input-group">
          <input
            className="form-control"
            type="text"
            placeholder="Envía un mensaje"
            required
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button className="input-group-text text-success" type="submit">
            <i className="fas fa-paper-plane me-2"></i> Enviar
          </button>
        </div>
      </form>
    </div>
  );
}
