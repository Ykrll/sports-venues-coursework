import type {
  BookingStatus,
  PaymentStatus,
  SlotStatus,
  SubscriptionType,
  UserRole,
  VenueType,
} from '../types/api.types';

export const VENUE_TYPE_LABELS: Record<VenueType, string> = {
  FOOTBALL: 'Футбол',
  BASKETBALL: 'Баскетбол',
  TENNIS: 'Теннис',
  VOLLEYBALL: 'Волейбол',
  BADMINTON: 'Бадминтон',
  TABLE_TENNIS: 'Настольный теннис',
  OTHER: 'Другое',
};

export const VENUE_TYPE_OPTIONS: VenueType[] = [
  'FOOTBALL',
  'BASKETBALL',
  'TENNIS',
  'VOLLEYBALL',
  'BADMINTON',
  'TABLE_TENNIS',
  'OTHER',
];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Ожидает оплаты',
  CONFIRMED: 'Подтверждено',
  CANCELLED: 'Отменено',
  COMPLETED: 'Завершено',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'Не оплачено',
  PAID: 'Оплачено',
  REFUNDED: 'Возврат оформлен',
  FAILED: 'Ошибка оплаты',
};

export const SLOT_STATUS_LABELS: Record<SlotStatus, string> = {
  AVAILABLE: 'Свободен',
  BOOKED: 'Забронирован',
  BLOCKED: 'Заблокирован',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  USER: 'Пользователь',
  ADMIN: 'Администратор',
};

export const SUBSCRIPTION_TYPE_LABELS: Record<SubscriptionType, string> = {
  MONTHLY: 'Месячный',
  YEARLY: 'Годовой',
};
