export function generateRoomCode(): string {
  return crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
}
