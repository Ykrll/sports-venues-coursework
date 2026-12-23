import { describe, expect, it } from 'vitest';
import {
  applyDiscount,
  calculateBasePrice,
  calculateRefundAmount,
  calculateRefundPercent,
  roundMoney,
} from '../../src/utils/pricing';

const HOUR = 60 * 60 * 1000;

describe('pricing: расчёт стоимости и возврата', () => {
  it('округляет денежные значения до копеек', () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(22.5)).toBe(22.5);
    expect(roundMoney(0)).toBe(0);
  });

  it('считает базовую стоимость по длительности слота', () => {
    const start = new Date('2026-12-25T10:00:00.000Z');
    expect(calculateBasePrice(40, start, new Date(start.getTime() + HOUR))).toBe(40);
    expect(calculateBasePrice(40, start, new Date(start.getTime() + 1.5 * HOUR))).toBe(60);
    expect(calculateBasePrice(33.33, start, new Date(start.getTime() + 1.5 * HOUR))).toBe(50);
  });

  it('бросает ошибку при некорректной длительности', () => {
    const start = new Date('2026-12-25T10:00:00.000Z');
    expect(() => calculateBasePrice(40, start, start)).toThrow();
    expect(() => calculateBasePrice(40, start, new Date(start.getTime() - HOUR))).toThrow();
  });

  it('применяет скидку абонемента и ограничивает её диапазоном 0–100 %', () => {
    expect(applyDiscount(100, 10)).toBe(90);
    expect(applyDiscount(100, 20)).toBe(80);
    expect(applyDiscount(25, 10)).toBe(22.5);
    expect(applyDiscount(100, -5)).toBe(100);
    expect(applyDiscount(100, 150)).toBe(0);
  });

  it('возвращает 100 % при отмене более чем за 24 часа', () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    const start = new Date(now.getTime() + 25 * HOUR);
    expect(calculateRefundPercent(start, now)).toBe(100);
  });

  it('возвращает 50 % при отмене от 12 до 24 часов включительно', () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    expect(calculateRefundPercent(new Date(now.getTime() + 24 * HOUR), now)).toBe(50);
    expect(calculateRefundPercent(new Date(now.getTime() + 18 * HOUR), now)).toBe(50);
    expect(calculateRefundPercent(new Date(now.getTime() + 12 * HOUR), now)).toBe(50);
  });

  it('возвращает 0 % при отмене менее чем за 12 часов и после начала', () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    expect(calculateRefundPercent(new Date(now.getTime() + 11.99 * HOUR), now)).toBe(0);
    expect(calculateRefundPercent(new Date(now.getTime() + HOUR), now)).toBe(0);
    expect(calculateRefundPercent(new Date(now.getTime() - HOUR), now)).toBe(0);
    expect(calculateRefundPercent(now, now)).toBe(0);
  });

  it('возвращает 100 % при отмене администратором независимо от срока', () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    expect(calculateRefundPercent(new Date(now.getTime() + HOUR), now, true)).toBe(100);
    expect(calculateRefundPercent(new Date(now.getTime() - HOUR), now, true)).toBe(100);
  });

  it('рассчитывает сумму возврата с округлением', () => {
    expect(calculateRefundAmount(90, 100)).toBe(90);
    expect(calculateRefundAmount(90, 50)).toBe(45);
    expect(calculateRefundAmount(22.5, 50)).toBe(11.25);
    expect(calculateRefundAmount(90, 0)).toBe(0);
  });
});
