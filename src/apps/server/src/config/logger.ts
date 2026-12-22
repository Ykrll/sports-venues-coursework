import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.logLevel,
  base: { service: 'sports-venues-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: ['req.headers.authorization', 'password', '*.password', 'body.password'],
    censor: '[REDACTED]',
  },
});
