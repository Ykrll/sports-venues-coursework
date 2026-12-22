import { formatInTimeZone } from 'date-fns-tz';
import { ru } from 'date-fns/locale';
import type { Booking, PaymentStatus } from '../types/api.types';

const UTC = 'UTC';

export function formatUtc(date: string | Date, pattern: string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) {
    return '—';
  }
  return formatInTimeZone(value, UTC, pattern, { locale: ru });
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

export function formatWeekdayShort(date: string | Date): string {
  return formatUtc(date, 'EEE');
}

export function formatMonthShort(date: string | Date): string {
  return formatUtc(date, 'MMM');
}

export function formatDayNumber(date: string | Date): string {
  return formatUtc(date, 'd');
}

export function formatDateInput(date: string | Date): string {
  return formatUtc(date, 'yyyy-MM-dd');
}

export function formatTimeInput(date: string | Date): string {
  return formatUtc(date, 'HH:mm');
}

export function getTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function getNextDays(count: number, startDate: Date = getTodayUtc()): Date[] {
  return Array.from({ length: count }, (_, index) => addUtcDays(startDate, index));
}

export function combineDateAndTimeToIso(date: string, time: string): string {
  return `${date}T${time}:00.000Z`;
}

export function getDurationHours(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 0;
  }
  return (end - start) / (60 * 60 * 1000);
}

export function isPastSlot(startIso: string): boolean {
  return new Date(startIso).getTime() <= Date.now();
}

export function formatPrice(value: number): string {
  return `${Number(value).toFixed(2).replace(/\.00$/, '')} BYN`;
}

export interface CancellationInfo {
  refundPercent: number;
  refundAmount: number;
  label: string;
}

export function getCancellationInfo(booking: Booking, now: Date = new Date()): CancellationInfo {
  const msBeforeStart = new Date(booking.slot.startTime).getTime() - now.getTime();
  if (msBeforeStart <= 0) {
    return { refundPercent: 0, refundAmount: 0, label: 'Отмена после начала слота невозможна' };
  }

  const hours = msBeforeStart / (60 * 60 * 1000);
  let refundPercent = 0;
  if (hours > 24) {
    refundPercent = 100;
  } else if (hours >= 12) {
    refundPercent = 50;
  }

  const isPaid = booking.paymentStatus === 'PAID';
  const refundAmount = isPaid
    ? Math.round(booking.totalPrice * (refundPercent / 100) * 100) / 100
    : 0;

  let label = 'Возврат не предусмотрен';
  if (!isPaid) {
    label = 'Бронирование не оплачено — возврат не требуется';
  } else if (refundPercent === 100) {
    label = 'Более 24 часов до начала — возврат 100 %';
  } else if (refundPercent === 50) {
    label = 'От 12 до 24 часов до начала — возврат 50 %';
  } else {
    label = 'Менее 12 часов до начала — возврат 0 %';
  }

  return { refundPercent, refundAmount, label };
}

export function isPaymentPaid(status: PaymentStatus): boolean {
  return status === 'PAID' || status === 'REFUNDED';
}
