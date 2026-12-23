import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bookingsApi } from '../api/services';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { useRealtime } from '../hooks/useWebSocket';
import type { Booking, BookingStatus, Paginated } from '../types/api.types';
import {
  formatDateLong,
  formatDateTime,
  formatPrice,
  formatTime,
  getCancellationInfo,
  getVenueNow,
} from '../utils/date';
import { getErrorMessage } from '../utils/errors';
import { BOOKING_STATUS_LABELS, PAYMENT_STATUS_LABELS, VENUE_TYPE_LABELS } from '../utils/labels';

const PAGE_SIZE = 5;

const STATUS_FILTERS: Array<{ value: BookingStatus | ''; label: string }> = [
  { value: '', label: 'Все статусы' },
  { value: 'PENDING', label: 'Ожидает оплаты' },
  { value: 'CONFIRMED', label: 'Подтверждено' },
  { value: 'COMPLETED', label: 'Завершено' },
  { value: 'CANCELLED', label: 'Отменено' },
];

export function MyBookingsPage() {
  const [statusFilter, setStatusFilter] = useState<BookingStatus | ''>('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Booking> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [actionBooking, setActionBooking] = useState<Booking | null>(null);
  const [actionType, setActionType] = useState<'pay' | 'cancel' | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await bookingsApi.list({
        page,
        limit: PAGE_SIZE,
        status: statusFilter || undefined,
        sort: 'start_desc',
      });
      setData(result);
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Не удалось загрузить бронирования'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  useRealtime((event) => {
    if (event.event === 'booking_updated' || event.event === 'slot_updated') {
      void loadBookings();
    }
  });

  const openPayModal = (booking: Booking) => {
    setActionBooking(booking);
    setActionType('pay');
    setActionError('');
  };

  const openCancelModal = (booking: Booking) => {
    setActionBooking(booking);
    setActionType('cancel');
    setCancelReason('');
    setActionError('');
  };

  const closeModal = () => {
    setActionBooking(null);
    setActionType(null);
    setActionError('');
  };

  const handleConfirmAction = async () => {
    if (!actionBooking || !actionType) {
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      if (actionType === 'pay') {
        await bookingsApi.pay(actionBooking.id);
        setSuccess(`Бронирование ${actionBooking.id.slice(0, 8)} оплачено`);
      } else {
        await bookingsApi.cancel(actionBooking.id, {
          reason: cancelReason.trim() || undefined,
        });
        setSuccess(`Бронирование ${actionBooking.id.slice(0, 8)} отменено`);
      }
      closeModal();
      await loadBookings();
    } catch (actionFailure) {
      setActionError(
        getErrorMessage(
          actionFailure,
          actionType === 'pay' ? 'Не удалось оплатить бронирование' : 'Не удалось отменить бронирование'
        )
      );
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="container page-section">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Личный кабинет</span>
          <h1>Мои бронирования</h1>
          <p>Оплачивайте, отменяйте и отслеживайте статусы своих броней.</p>
        </div>
        <Link to="/" className="button button--primary">
          Забронировать ещё
        </Link>
      </div>

      <div className="toolbar">
        <label className="field field--inline">
          <span className="field__label">Статус</span>
          <select
            className="input"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as BookingStatus | '');
              setPage(1);
            }}
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="button button--ghost" onClick={() => void loadBookings()}>
          Обновить
        </button>
      </div>

      {success && (
        <div className="alert alert--success">
          {success}
          <button type="button" className="icon-button icon-button--dark" onClick={() => setSuccess('')}>
            ×
          </button>
        </div>
      )}
      {error && <div className="alert alert--error">{error}</div>}

      {loading && !data ? (
        <Spinner label="Загружаем бронирования…" />
      ) : data && data.items.length === 0 ? (
        <div className="empty-state">
          <h3>Бронирований пока нет</h3>
          <p>Выберите площадку в каталоге и забронируйте удобный слот.</p>
          <Link to="/" className="button button--primary">
            Перейти к площадкам
          </Link>
        </div>
      ) : (
        <>
          <div className={`bookings-list ${loading ? 'is-loading' : ''}`}>
            {data?.items.map((booking) => {
              const cancellation = getCancellationInfo(booking);
              const canPay = booking.status === 'PENDING';
              const canCancel =
                (booking.status === 'PENDING' || booking.status === 'CONFIRMED') &&
                new Date(booking.slot.startTime).getTime() > getVenueNow().getTime();
              const canReview = booking.status === 'COMPLETED';

              return (
                <article key={booking.id} className="booking-card">
                  <div className="booking-card__main">
                    <div className="booking-card__head">
                      <div>
                        <span className="muted small">
                          Бронь № {booking.id.slice(0, 8)} · {formatDateTime(booking.createdAt)}
                        </span>
                        <h3>
                          <Link to={`/venues/${booking.slot.venue.id}`}>
                            {booking.slot.venue.name}
                          </Link>
                        </h3>
                        <span className="muted">
                          {VENUE_TYPE_LABELS[booking.slot.venue.type]} · {booking.slot.venue.address}
                        </span>
                      </div>
                      <div className="badges">
                        <span className={`badge badge--booking-${booking.status.toLowerCase()}`}>
                          {BOOKING_STATUS_LABELS[booking.status]}
                        </span>
                        <span className={`badge badge--payment-${booking.paymentStatus.toLowerCase()}`}>
                          {PAYMENT_STATUS_LABELS[booking.paymentStatus]}
                        </span>
                      </div>
                    </div>

                    <div className="booking-card__details">
                      <div>
                        <span className="muted small">Дата и время</span>
                        <strong>
                          {formatDateLong(booking.slot.startTime)} · {formatTime(booking.slot.startTime)} —{' '}
                          {formatTime(booking.slot.endTime)}
                        </strong>
                      </div>
                      <div>
                        <span className="muted small">Стоимость</span>
                        <strong>
                          {formatPrice(booking.totalPrice)}
                          {booking.discountPercent > 0 && (
                            <span className="text-success small"> (−{booking.discountPercent} %)</span>
                          )}
                        </strong>
                      </div>
                      {booking.notes && (
                        <div>
                          <span className="muted small">Комментарий</span>
                          <strong>{booking.notes}</strong>
                        </div>
                      )}
                      {booking.refundAmount !== null && booking.status === 'CANCELLED' && (
                        <div>
                          <span className="muted small">Возврат</span>
                          <strong>{formatPrice(booking.refundAmount)}</strong>
                        </div>
                      )}
                    </div>

                    {booking.cancellationReason && booking.status === 'CANCELLED' && (
                      <p className="booking-card__reason">Причина отмены: {booking.cancellationReason}</p>
                    )}
                  </div>

                  <div className="booking-card__actions">
                    {canPay && (
                      <button
                        type="button"
                        className="button button--primary button--sm"
                        onClick={() => openPayModal(booking)}
                      >
                        Оплатить {formatPrice(booking.totalPrice)}
                      </button>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        className="button button--danger-outline button--sm"
                        onClick={() => openCancelModal(booking)}
                      >
                        Отменить
                      </button>
                    )}
                    {canCancel && (
                      <span className="booking-card__hint">{cancellation.label}</span>
                    )}
                    {canReview && (
                      <Link
                        to={`/venues/${booking.slot.venue.id}#reviews`}
                        className="button button--soft button--sm"
                      >
                        Оставить отзыв
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {data && (
            <Pagination
              page={data.pagination.page}
              totalPages={data.pagination.totalPages}
              total={data.pagination.total}
              limit={data.pagination.limit}
              onChange={setPage}
            />
          )}
        </>
      )}

      <Modal
        open={Boolean(actionBooking && actionType)}
        title={actionType === 'pay' ? 'Оплата бронирования' : 'Отмена бронирования'}
        onClose={closeModal}
        size="sm"
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeModal}>
              Назад
            </button>
            <button
              type="button"
              className={`button ${actionType === 'cancel' ? 'button--danger' : 'button--primary'}`}
              disabled={actionLoading}
              onClick={() => void handleConfirmAction()}
            >
              {actionLoading
                ? 'Выполняется…'
                : actionType === 'pay'
                  ? `Оплатить ${actionBooking ? formatPrice(actionBooking.totalPrice) : ''}`
                  : 'Подтвердить отмену'}
            </button>
          </>
        }
      >
        {actionBooking && actionType === 'pay' && (
          <div className="booking-modal">
            {actionError && <div className="alert alert--error">{actionError}</div>}
            <p>
              Оплата выполняется через тестовый платёжный шлюз (заглушка). После подтверждения
              бронирование перейдёт в статус «Подтверждено».
            </p>
            <div className="booking-summary">
              <div>
                <span className="muted">Площадка</span>
                <strong>{actionBooking.slot.venue.name}</strong>
              </div>
              <div>
                <span className="muted">Дата и время</span>
                <strong>
                  {formatDateLong(actionBooking.slot.startTime)}, {formatTime(actionBooking.slot.startTime)} —{' '}
                  {formatTime(actionBooking.slot.endTime)}
                </strong>
              </div>
              <div className="booking-summary__total">
                К оплате: <strong>{formatPrice(actionBooking.totalPrice)}</strong>
              </div>
            </div>
          </div>
        )}

        {actionBooking && actionType === 'cancel' && (
          <div className="booking-modal">
            {actionError && <div className="alert alert--error">{actionError}</div>}
            <p>
              {actionBooking.slot.venue.name} · {formatDateLong(actionBooking.slot.startTime)},{' '}
              {formatTime(actionBooking.slot.startTime)} — {formatTime(actionBooking.slot.endTime)}
            </p>
            <div className="alert alert--info">
              {getCancellationInfo(actionBooking).label}.
              {actionBooking.paymentStatus === 'PAID' && (
                <>
                  {' '}
                  Сумма возврата: <strong>{formatPrice(getCancellationInfo(actionBooking).refundAmount)}</strong>.
                </>
              )}
            </div>
            <label className="field">
              <span className="field__label">Причина отмены (необязательно)</span>
              <textarea
                className="input textarea"
                rows={2}
                maxLength={500}
                placeholder="Например, изменились планы"
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}
