import { describe, expect, it } from 'vitest';
import {
  getVenueNow,
  parseDateOnlyEndExclusive,
  parseDateOnlyStart,
} from '../../src/utils/dates';

describe('dates: «настенное» время площадки и границы суток', () => {
  it('переводит реальное время в настенное время площадки (Europe/Minsk, UTC+3)', () => {
    const real = new Date('2026-12-25T07:15:30.000Z');
    expect(getVenueNow('Europe/Minsk', real).toISOString()).toBe('2026-12-25T10:15:30.000Z');
  });

  it('поддерживает произвольный часовой пояс и UTC', () => {
    const real = new Date('2026-12-25T07:15:30.000Z');
    expect(getVenueNow('UTC', real).toISOString()).toBe('2026-12-25T07:15:30.000Z');
    expect(getVenueNow('America/New_York', real).toISOString()).toBe('2026-12-25T02:15:30.000Z');
  });

  it('преобразует строку даты в границы суток', () => {
    expect(parseDateOnlyStart('2026-12-25').toISOString()).toBe('2026-12-25T00:00:00.000Z');
    expect(parseDateOnlyEndExclusive('2026-12-25').toISOString()).toBe(
      '2026-12-26T00:00:00.000Z'
    );
  });
});
