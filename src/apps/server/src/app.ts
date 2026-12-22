import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './lib/prisma';
import {
  httpRequestDurationSeconds,
  httpRequestsTotal,
  metricsRegistry,
} from './lib/metrics';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware/error';

function loadOpenApiSpec(): Record<string, unknown> {
  const specPath = path.join(env.projectRoot, 'docs', 'openapi.yaml');
  const raw = fs.readFileSync(specPath, 'utf8');
  return YAML.parse(raw) as Record<string, unknown>;
}

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(compression());

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const headerId = req.headers['x-request-id'];
        const requestId =
          typeof headerId === 'string' && headerId.length > 0 && headerId.length <= 100
            ? headerId
            : randomUUID();
        res.setHeader('x-request-id', requestId);
        return requestId;
      },
      autoLogging: {
        ignore: (req) => req.url === '/health' || req.url === '/metrics',
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
      const labels = {
        method: req.method,
        route,
        status: String(res.statusCode),
      };
      httpRequestsTotal.inc(labels);
      httpRequestDurationSeconds.observe(labels, durationSeconds);
    });
    next();
  });

  app.get('/', (_req, res) => {
    res.json({
      name: 'Спортплощадки «Играем?» API',
      version: '1.0.0',
      docs: '/api-docs',
      openapi: '/openapi.json',
      health: '/health',
    });
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready', database: 'ok' });
    } catch {
      res.status(503).json({ status: 'not_ready', database: 'unavailable' });
    }
  });

  app.get('/metrics', async (_req, res) => {
    try {
      res.setHeader('Content-Type', metricsRegistry.contentType);
      res.end(await metricsRegistry.metrics());
    } catch {
      res.status(500).end('Не удалось собрать метрики');
    }
  });

  const openApiSpec = loadOpenApiSpec();
  app.get('/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: 'Спортплощадки «Играем?» — API',
    })
  );

  app.use('/api', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
