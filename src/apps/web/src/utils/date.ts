import { formatInTimeZone } from 'date-fns-tz';
import { ru } from 'date-fns/locale';
import type { Booking } from '../types/api.types';

// Слоты хранятся как «настенное» время площадки в UTC-полях (10:00 в Минске = 10:00Z).
export const VENUE_TIMEZONE = import.meta.env.VITE_VENUE_TIMEZONE || 'Europe/Minsk';

function formatUtc(date: string | Date, pattern: string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) {
    return '—';
  }
  return formatInTimeZone(value, 'UTC', pattern, { locale: ru });
}

/** Текущее «настенное» время площадки в том же представлении, что и слоты. */
export function getVenueNow(now: Date = new Date(), timeZone: string = VENUE_TIMEZONE): Date {
  const wallClock = formatInTimeZone(now, timeZone, "yyyy-MM-dd'T'HH:mm:ss.SSS");
  return new Date(`${wallClock}Z`);
}

export function formatDate(date: string | Date): string {
  return formatUtc(date, 'dd.MM.yyyy');
}

export function formatDateTime(date: string | Date): string {
  return formatUtc(date, 'dd.MM.yyyy HH:mm');
}

export function formatTime(date: string | Date): string {
  return formatUtc(date, 'HH:mm');
}

export function formatDateLong(date: string | Date): string {
  return formatUtc(date, 'd MMMM yyyy');
}

export function formatDateInput(date: string | Date): string {
  return formatUtc(date, 'yyyy-MM-dd');
}

export function formatTimeInput(date: string | Date): string {
  return formatUtc(date, 'HH:mm');
}

export function getTodayVenue(): Date {
  const now = getVenueNow();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function getNextDays(count: number, startDate: Date = getTodayVenue()): Date[] {
  return Array.from({ length: count }, (_, index) => addUtcDays(startDate, index));
}

export function combineDateAndTimeToIso(date: string, time: string): string {
  return `${date}T${time}:00.000Z`;
}

export function isSlotPast(startTime: string | Date, now: Date = getVenueNow()): boolean {
  const start = typeof startTime === 'string' ? new Date(startTime) : startTime;
  return start.getTime() <= now.getTime();
}

export function getDurationHours(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 0;
  }
  return (end - start) / (60 * 60 * 1000);
}

export function formatPrice(value: number): string {
  return `${Number(value).toFixed(2).replace(/\.00$/, '')} BYN`;
}

export interface CancellationInfo {
  refundPercent: number;
  refundAmount: number;
  label: string;
}

export function getCancellationInfo(
  booking: Booking,
  now: Date = getVenueNow(),
  isAdmin = false
): CancellationInfo {
  const msBeforeStart = new Date(booking.slot.startTime).getTime() - now.getTime();
  if (msBeforeStart <= 0) {
    return { refundPercent: 0, refundAmount: 0, label: 'Отмена после начала слота невозможна' };
  }

  const isPaid = booking.paymentStatus === 'PAID';
  const hours = msBeforeStart / (60 * 60 * 1000);
  let refundPercent = 0;
  let label = 'Возврат не предусмотрен';

  if (isAdmin) {
    refundPercent = 100;
    label = 'Отмена администратором — возврат 100 %';
  } else if (hours > 24) {
    refundPercent = 100;
    label = 'Более 24 часов до начала — возврат 100 %';
  } else if (hours >= 12) {
    refundPercent = 50;
    label = 'От 12 до 24 часов до начала — возврат 50 %';
  } else {
    label = 'Менее 12 часов до начала — возврат 0 %';
  }

  if (!isPaid) {
    label = isAdmin
      ? 'Отмена администратором — бронирование не оплачено'
      : 'Бронирование не оплачено — возврат не требуется';
  }

  const refundAmount = isPaid
    ? Math.round(booking.totalPrice * (refundPercent / 100) * 100) / 100
    : 0;

  return { refundPercent, refundAmount, label };
}
