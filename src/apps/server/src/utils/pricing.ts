import { getVenueNow } from './dates';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateBasePrice(pricePerHour: number, startTime: Date, endTime: Date): number {
  const durationHours = (endTime.getTime() - startTime.getTime()) / (60 * 60 * 1000);
  if (!Number.isFinite(durationHours) || durationHours <= 0) {
    throw new Error('Некорректная длительность слота');
  }
  return roundMoney(pricePerHour * durationHours);
}

export function applyDiscount(basePrice: number, discountPercent: number): number {
  const safeDiscount = Math.min(100, Math.max(0, discountPercent));
  return roundMoney(basePrice * (1 - safeDiscount / 100));
}

/**
 * Правила возврата:
 *  - более 24 часов до начала слота — 100 %;
 *  - от 12 до 24 часов включительно — 50 %;
 *  - менее 12 часов — 0 %;
 *  - отмена администратором — всегда 100 %.
 */
export function calculateRefundPercent(
  startTime: Date,
  now: Date = getVenueNow(),
  forceFullRefund = false
): number {
  if (forceFullRefund) {
    return 100;
  }
  const msBeforeStart = startTime.getTime() - now.getTime();
  if (msBeforeStart <= 0) {
    return 0;
  }
  const hoursBeforeStart = msBeforeStart / (60 * 60 * 1000);
  if (hoursBeforeStart > 24) {
    return 100;
  }
  if (hoursBeforeStart >= 12) {
    return 50;
  }
  return 0;
}

export function calculateRefundAmount(totalPrice: number, refundPercent: number): number {
  return roundMoney(totalPrice * (refundPercent / 100));
}
