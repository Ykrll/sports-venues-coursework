import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { closeCache, initCache } from './lib/cache';
import { closeWebSocket, initWebSocket } from './lib/ws';
import { prisma } from './lib/prisma';

async function bootstrap(): Promise<void> {
  await initCache();

  const app = createApp();
  const server = http.createServer(app);
  initWebSocket(server);

  server.listen(env.port, env.host, () => {
    logger.info(
      { port: env.port, host: env.host, environment: env.nodeEnv },
      'Сервер «Спортплощадки „Играем?“» запущен'
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'Завершение работы сервера');

    await closeWebSocket();
    server.close(async () => {
      await closeCache();
      await prisma.$disconnect();
      process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

bootstrap().catch((error) => {
  logger.fatal({ error }, 'Не удалось запустить сервер');
  process.exit(1);
});
