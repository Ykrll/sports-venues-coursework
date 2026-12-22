import { describe, expect, it } from 'vitest';
import {
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  ROLE_LABELS,
  SLOT_STATUS_LABELS,
  SUBSCRIPTION_TYPE_LABELS,
  VENUE_TYPE_LABELS,
  VENUE_TYPE_OPTIONS,
} from './labels';
import { getErrorMessage, getValidationDetails } from './errors';

describe('labels: словари подписей', () => {
  it('содержат подписи для всех типов площадок', () => {
    expect(VENUE_TYPE_OPTIONS).toHaveLength(Object.keys(VENUE_TYPE_LABELS).length);
    for (const type of VENUE_TYPE_OPTIONS) {
      expect(VENUE_TYPE_LABELS[type]).toBeTruthy();
    }
    expect(VENUE_TYPE_LABELS.FOOTBALL).toBe('Футбол');
    expect(VENUE_TYPE_LABELS.TABLE_TENNIS).toBe('Настольный теннис');
  });

  it('содержат подписи для статусов, ролей и абонементов', () => {
    expect(Object.keys(BOOKING_STATUS_LABELS)).toEqual([
      'PENDING',
      'CONFIRMED',
      'CANCELLED',
      'COMPLETED',
    ]);
    expect(Object.keys(PAYMENT_STATUS_LABELS)).toEqual([
      'PENDING',
      'PAID',
      'REFUNDED',
      'FAILED',
    ]);
    expect(Object.keys(SLOT_STATUS_LABELS)).toEqual(['AVAILABLE', 'BOOKED', 'BLOCKED']);
    expect(ROLE_LABELS.ADMIN).toBe('Администратор');
    expect(SUBSCRIPTION_TYPE_LABELS.MONTHLY).toBe('Месячный');
    expect(SUBSCRIPTION_TYPE_LABELS.YEARLY).toBe('Годовой');
  });
});

describe('errors: извлечение сообщений об ошибках API', () => {
  it('возвращает сообщение из структуры error.message', () => {
    const error = {
      isAxiosError: true,
      response: { data: { error: { message: 'Слот уже забронирован' } } },
    };
    expect(getErrorMessage(error, 'Ошибка')).toBe('Слот уже забронирован');
  });

  it('возвращает message верхнего уровня, если error.message отсутствует', () => {
    const error = {
      isAxiosError: true,
      response: { data: { message: 'Сервис недоступен' } },
    };
    expect(getErrorMessage(error, 'Ошибка')).toBe('Сервис недоступен');
  });

  it('обрабатывает таймаут и отсутствие соединения', () => {
    const timeout = { isAxiosError: true, code: 'ECONNABORTED' };
    expect(getErrorMessage(timeout, 'Ошибка')).toContain('время ожидания');

    const network = { isAxiosError: true };
    expect(getErrorMessage(network, 'Ошибка')).toContain('Не удалось подключиться');
  });

  it('обрабатывает обычные ошибки и неизвестные значения', () => {
    expect(getErrorMessage(new Error('Что-то пошло не так'), 'Ошибка')).toBe('Что-то пошло не так');
    expect(getErrorMessage(null, 'Запасное сообщение')).toBe('Запасное сообщение');
    expect(getErrorMessage('строка', 'Запасное сообщение')).toBe('Запасное сообщение');
  });

  it('извлекает детали валидации только из ответа Axios', () => {
    const details = [{ field: 'email', message: 'Некорректный email' }];
    const error = {
      isAxiosError: true,
      response: { data: { error: { details } } },
    };
    expect(getValidationDetails(error)).toEqual(details);
    expect(getValidationDetails(new Error('обычная ошибка'))).toEqual([]);
    expect(getValidationDetails(null)).toEqual([]);
  });
});
