import indexHtml from '../client/index.html';
import { config } from './config';
import { createMysqlRepository } from './repository';
import { createRoutes } from './routes';
import { SessionStore } from './session-store';
import { createWebSocketHandler, type WsData } from './ws';

const sessions = new SessionStore();
const repo = createMysqlRepository();
const wsHandler = createWebSocketHandler({ sessions });

function originAllowed(req: Request, url: URL): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  if (config.allowedOrigins.length > 0) {
    return config.allowedOrigins.includes(origin);
  }
  try {
    return new URL(origin).host === url.host;
  } catch {
    return false;
  }
}

const server = Bun.serve({
  port: config.port,
  development: Bun.env.NODE_ENV !== 'production',
  routes: {
    ...createRoutes({ repo, sessions }),
    '/': indexHtml,
    '/assets/*': { dir: './public' },
  },
  fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (!originAllowed(req, url)) {
        return new Response('Forbidden', { status: 403 });
      }
      const upgraded = server.upgrade(req, {
        data: { session: null, participant: null } satisfies WsData,
      });
      if (upgraded) return undefined;
      return new Response('WebSocket upgrade failed', { status: 400 });
    }
    return new Response('Not Found', { status: 404 });
  },
  websocket: wsHandler,
});

console.log(`Servidor en ${server.url}`);
