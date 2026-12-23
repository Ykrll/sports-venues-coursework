import { env } from '../config/env';

/**
 * Слоты хранятся как «настенное» время площадки в UTC-полях (10:00 в Минске = 10:00Z).
 * Функция возвращает текущее «настенное» время площадки в таком же представлении.
 */
export function getVenueNow(timeZone: string = env.venueTimezone, now: Date = new Date()): Date {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const values: Record<string, number> = {};
  for (const part of formatter.formatToParts(now)) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }
  return new Date(
    Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second)
  );
}

export function parseDateOnlyStart(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export function parseDateOnlyEndExclusive(date: string): Date {
  const start = parseDateOnlyStart(date);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}
