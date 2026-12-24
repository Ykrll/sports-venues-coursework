import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../types/api.types';
import {
  addUtcDays,
  combineDateAndTimeToIso,
  formatDate,
  formatDateInput,
  formatDateLong,
  formatDateTime,
  formatPrice,
  formatTime,
  formatTimeInput,
  getCancellationInfo,
  getDurationHours,
  getNextDays,
  getTodayVenue,
  getVenueNow,
  isSlotPast,
} from './date';

function bookingAt(startTime: string, paymentStatus: Booking['paymentStatus'], totalPrice = 40): Booking {
  return {
    slot: { startTime },
    paymentStatus,
    totalPrice,
  } as unknown as Booking;
}

describe('date: форматирование «настенного» времени слотов', () => {
  it('форматирует дату и время без пересчёта в локальный часовой пояс', () => {
    const iso = '2026-12-25T10:30:00.000Z';
    expect(formatDate(iso)).toBe('25.12.2026');
    expect(formatTime(iso)).toBe('10:30');
    expect(formatDateTime(iso)).toBe('25.12.2026 10:30');
    expect(formatDateInput(iso)).toBe('2026-12-25');
    expect(formatTimeInput(iso)).toBe('10:30');
  });

  it('форматирует длинную дату на русском языке', () => {
    const iso = '2026-12-25T10:30:00.000Z';
    expect(formatDateLong(iso)).toBe('25 декабря 2026');
  });

  it('возвращает прочерк для некорректной даты', () => {
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDateTime(new Date('invalid'))).toBe('—');
  });
});

describe('date: время площадки', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('переводит реальное UTC-время в настенное время площадки', () => {
    const real = new Date('2026-12-25T07:00:00.000Z');
    expect(getVenueNow(real, 'Europe/Minsk').toISOString()).toBe('2026-12-25T10:00:00.000Z');
    expect(getVenueNow(real, 'UTC').toISOString()).toBe('2026-12-25T07:00:00.000Z');
  });

  it('начинает сегодняшний день по времени площадки', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T22:30:00.000Z'));
    expect(getTodayVenue().toISOString()).toBe('2026-12-26T00:00:00.000Z');
  });

  it('строит последовательность дней и прибавляет дни', () => {
    const start = new Date('2026-12-25T00:00:00.000Z');
    const next = addUtcDays(start, 3);
    expect(next.toISOString()).toBe('2026-12-28T00:00:00.000Z');

    const days = getNextDays(3, start);
    expect(days.map((day) => formatDateInput(day))).toEqual([
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
  });

  it('собирает ISO-строку из даты и времени, определяет прошедшие слоты и считает длительность', () => {
    const iso = combineDateAndTimeToIso('2026-12-25', '18:00');
    expect(iso).toBe('2026-12-25T18:00:00.000Z');
    expect(getDurationHours(iso, '2026-12-25T19:30:00.000Z')).toBe(1.5);
    expect(getDurationHours('invalid', iso)).toBe(0);

    const now = new Date('2026-12-25T18:00:00.000Z');
    expect(isSlotPast('2026-12-25T17:59:00.000Z', now)).toBe(true);
    expect(isSlotPast('2026-12-25T18:00:00.000Z', now)).toBe(true);
    expect(isSlotPast('2026-12-25T18:01:00.000Z', now)).toBe(false);
  });

  it('форматирует цену в BYN', () => {
    expect(formatPrice(40)).toBe('40 BYN');
    expect(formatPrice(22.5)).toBe('22.50 BYN');
    expect(formatPrice(0)).toBe('0 BYN');
  });
});

describe('date: расчёт возврата на клиенте', () => {
  const now = new Date('2026-12-25T10:00:00.000Z');
  const HOUR = 60 * 60 * 1000;

  it('возвращает 100 % при отмене более чем за 24 часа', () => {
    const start = new Date(now.getTime() + 30 * HOUR).toISOString();
    const info = getCancellationInfo(bookingAt(start, 'PAID', 36), now);
    expect(info).toMatchObject({ refundPercent: 100, refundAmount: 36 });
    expect(info.label).toContain('100 %');
  });

  it('возвращает 50 % при отмене за 12–24 часа', () => {
    const start = new Date(now.getTime() + 18 * HOUR).toISOString();
    const info = getCancellationInfo(bookingAt(start, 'PAID', 36), now);
    expect(info).toMatchObject({ refundPercent: 50, refundAmount: 18 });
    expect(info.label).toContain('50 %');
  });

  it('возвращает 0 % при отмене менее чем за 12 часов', () => {
    const start = new Date(now.getTime() + 6 * HOUR).toISOString();
    const info = getCancellationInfo(bookingAt(start, 'PAID', 36), now);
    expect(info).toMatchObject({ refundPercent: 0, refundAmount: 0 });
    expect(info.label).toContain('0 %');
  });

  it('не начисляет возврат по неоплаченной брони', () => {
    const start = new Date(now.getTime() + 48 * HOUR).toISOString();
    const info = getCancellationInfo(bookingAt(start, 'PENDING', 36), now);
    expect(info.refundAmount).toBe(0);
    expect(info.label).toContain('не оплачено');
  });

  it('возвращает 100 % при отмене администратором независимо от срока', () => {
    const start = new Date(now.getTime() + 2 * HOUR).toISOString();
    const info = getCancellationInfo(bookingAt(start, 'PAID', 36), now, true);
    expect(info).toMatchObject({ refundPercent: 100, refundAmount: 36 });
    expect(info.label).toContain('администратором');
  });

  it('сообщает о невозможности отмены после начала слота', () => {
    const start = new Date(now.getTime() - HOUR).toISOString();
    const info = getCancellationInfo(bookingAt(start, 'PAID', 36), now);
    expect(info).toMatchObject({ refundPercent: 0, refundAmount: 0 });
    expect(info.label).toContain('невозможна');
  });
});
