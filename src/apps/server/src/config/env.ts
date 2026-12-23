import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

const envCandidates = [
  process.env.ENV_FILE,
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../../.env'),
  path.resolve(__dirname, '../../../../..', '.env'),
].filter((candidate): candidate is string => Boolean(candidate));

for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
    break;
  }
}

function parseOrigins(value: string | undefined): string[] {
  return (value || 'http://localhost:5173,http://localhost:4173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function resolveTimeZone(value: string | undefined): string {
  const candidate = value || 'Europe/Minsk';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Europe/Minsk';
  }
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  redisUrl: process.env.REDIS_URL || '',
  paymentProvider: process.env.PAYMENT_PROVIDER || 'mock',
  logLevel: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info'),
  venueTimezone: resolveTimeZone(process.env.VENUE_TIMEZONE),
  projectRoot: path.resolve(__dirname, '../../../../..'),
};
