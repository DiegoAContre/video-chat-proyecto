import type { ChatMessage } from './protocol';

export const CHAT_BOT_NAME = 'ChatBot';

const timeFormatter = new Intl.DateTimeFormat('es-VE', {
  hour: 'numeric',
  minute: '2-digit',
});

export function formatMessage(username: string, text: string): ChatMessage {
  return {
    username,
    text,
    time: timeFormatter.format(new Date()),
  };
}
