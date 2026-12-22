import { describe, expect, it } from 'vitest';
import {
  combineDateAndTimeUtc,
  formatDateOnlyUtc,
  parseDateOnlyEndExclusive,
  parseDateOnlyStart,
  startOfUtcDay,
} from '../../src/utils/dates';

describe('dates: работа с UTC-датами как «настенным» временем', () => {
  it('собирает дату и время в UTC без пересчёта часового пояса', () => {
    expect(combineDateAndTimeUtc('2026-12-25', '10:30').toISOString()).toBe(
      '2026-12-25T10:30:00.000Z'
    );
    expect(combineDateAndTimeUtc('2026-01-01', '00:00').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z'
    );
  });

  it('обрезает время до начала UTC-суток', () => {
    const date = new Date('2026-12-25T18:45:12.345Z');
    expect(startOfUtcDay(date).toISOString()).toBe('2026-12-25T00:00:00.000Z');
  });

  it('преобразует строку даты в границы суток', () => {
    expect(parseDateOnlyStart('2026-12-25').toISOString()).toBe('2026-12-25T00:00:00.000Z');
    expect(parseDateOnlyEndExclusive('2026-12-25').toISOString()).toBe(
      '2026-12-26T00:00:00.000Z'
    );
  });

  it('форматирует дату в ГГГГ-ММ-ДД', () => {
    expect(formatDateOnlyUtc(new Date('2026-12-25T23:59:59.999Z'))).toBe('2026-12-25');
  });
});
