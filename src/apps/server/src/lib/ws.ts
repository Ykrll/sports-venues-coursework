import { randomUUID } from 'crypto';
import type { Server } from 'http';
import Redis from 'ioredis';
import { WebSocketServer, WebSocket } from 'ws';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { wsConnectionsGauge } from './metrics';

const WS_CHANNEL = 'sports-venues:ws';
const INSTANCE_ID = randomUUID();

let wss: WebSocketServer | null = null;
let pubClient: Redis | null = null;
let subClient: Redis | null = null;
let redisErrorLogged = false;

function broadcastLocal(event: string, payload: unknown): void {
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

function warnRedis(error: unknown): void {
  if (!redisErrorLogged) {
    redisErrorLogged = true;
    logger.warn({ error }, 'Redis pub/sub недоступен — события WebSocket доставляются только локально');
  }
}

async function initRedisPubSub(): Promise<void> {
  if (!env.redisUrl || env.isTest) {
    return;
  }

  const options = {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times: number) => Math.min(times * 500, 5000),
  };

  pubClient = new Redis(env.redisUrl, options);
  subClient = new Redis(env.redisUrl, options);

  pubClient.on('error', warnRedis);
  subClient.on('error', warnRedis);
  pubClient.on('ready', () => {
    redisErrorLogged = false;
  });

  subClient.on('message', (channel, raw) => {
    if (channel !== WS_CHANNEL) {
      return;
    }
    try {
      const message = JSON.parse(raw) as { origin?: string; event: string; payload: unknown };
      if (message.origin !== INSTANCE_ID) {
        broadcastLocal(message.event, message.payload);
      }
    } catch {
      // Некорректное сообщение из канала игнорируется.
    }
  });

  try {
    await Promise.all([pubClient.connect(), subClient.connect()]);
    await subClient.subscribe(WS_CHANNEL);
    logger.info('Redis pub/sub подключён — события WebSocket рассылаются между репликами');
  } catch (error) {
    warnRedis(error);
    pubClient.disconnect();
    subClient.disconnect();
    pubClient = null;
    subClient = null;
  }
}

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

  void initRedisPubSub();
  logger.info('WebSocket-сервер запущен на /ws');
}

export function broadcastEvent(event: string, payload: unknown): void {
  broadcastLocal(event, payload);

  if (pubClient && pubClient.status === 'ready') {
    const message = JSON.stringify({ origin: INSTANCE_ID, event, payload });
    pubClient.publish(WS_CHANNEL, message).catch(warnRedis);
  }
}

export async function closeWebSocket(): Promise<void> {
  const clients = [pubClient, subClient].filter((client): client is Redis => Boolean(client));
  pubClient = null;
  subClient = null;
  await Promise.all(
    clients.map(async (client) => {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    })
  );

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
