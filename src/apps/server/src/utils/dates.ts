/**
 * Слоты хранятся в UTC и трактуются как «настенное» время:
 * дата 2026-12-25 и время 10:00 превращаются в 2026-12-25T10:00:00.000Z.
 * Клиент отображает это же время без пересчёта в локальный часовой пояс.
 */
export function combineDateAndTimeUtc(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function parseDateOnlyStart(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export function parseDateOnlyEndExclusive(date: string): Date {
  const start = parseDateOnlyStart(date);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export function formatDateOnlyUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}
