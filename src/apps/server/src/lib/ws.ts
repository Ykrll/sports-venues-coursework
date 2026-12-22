import type { Server } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { logger } from '../config/logger';
import { wsConnectionsGauge } from './metrics';

let wss: WebSocketServer | null = null;

export function initWebSocket(server: Server): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    wsConnectionsGauge.inc();
    socket.send(
      JSON.stringify({
        event: 'connected',
        payload: { message: 'WebSocket-соединение установлено' },
        timestamp: new Date().toISOString(),
      })
    );

    socket.on('close', () => {
      wsConnectionsGauge.dec();
    });

    socket.on('error', () => {
      // Ошибки отдельного клиента не должны влиять на сервер.
    });
  });

  logger.info('WebSocket-сервер запущен на /ws');
}

export function broadcastEvent(event: string, payload: unknown): void {
  if (!wss) {
    return;
  }

  const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

export function closeWebSocket(): Promise<void> {
  return new Promise((resolve) => {
    if (!wss) {
      resolve();
      return;
    }
    const server = wss;
    wss = null;
    server.clients.forEach((client) => client.terminate());
    server.close(() => resolve());
  });
}
