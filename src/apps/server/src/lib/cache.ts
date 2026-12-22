import Redis from 'ioredis';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { cacheOperationsTotal } from './metrics';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();
let redisClient: Redis | null = null;
let redisReady = false;
let redisErrorLogged = false;

export async function initCache(): Promise<void> {
  if (!env.redisUrl || env.isTest) {
    return;
  }

  redisClient = new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times) => Math.min(times * 500, 5000),
  });

  redisClient.on('ready', () => {
    redisReady = true;
    redisErrorLogged = false;
    logger.info('Redis подключён — используется распределённый кэш');
  });

  redisClient.on('error', (error) => {
    redisReady = false;
    if (!redisErrorLogged) {
      redisErrorLogged = true;
      logger.warn({ error: error.message }, 'Redis недоступен — используется кэш в памяти');
    }
  });

  try {
    await redisClient.connect();
    redisReady = true;
  } catch {
    redisReady = false;
  }
}

function getFromMemory(key: string): string | null {
  const entry = memoryCache.get(key);
  if (!entry) {
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    let raw: string | null = null;
    if (redisReady && redisClient) {
      raw = await redisClient.get(key);
    } else {
      raw = getFromMemory(key);
    }

    if (raw === null) {
      cacheOperationsTotal.inc({ result: 'miss' });
      return null;
    }

    cacheOperationsTotal.inc({ result: 'hit' });
    return JSON.parse(raw) as T;
  } catch {
    cacheOperationsTotal.inc({ result: 'miss' });
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const serialized = JSON.stringify(value);
  try {
    if (redisReady && redisClient) {
      await redisClient.set(key, serialized, 'EX', ttlSeconds);
    } else {
      memoryCache.set(key, {
        value: serialized,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    }
    cacheOperationsTotal.inc({ result: 'set' });
  } catch {
    memoryCache.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }
}

export async function cacheDeleteByPrefix(prefix: string): Promise<void> {
  cacheOperationsTotal.inc({ result: 'invalidate' });

  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }

  if (!redisReady || !redisClient) {
    return;
  }

  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redisClient.scan(
        cursor,
        'MATCH',
        `${prefix}*`,
        'COUNT',
        100
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Кэш не является критичным хранилищем — ошибку инвалидации игнорируем.
  }
}

export async function closeCache(): Promise<void> {
  memoryCache.clear();
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisReady = false;
  }
}
