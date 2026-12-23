import { useCallback, useEffect, useState } from 'react';
import { bookingsApi } from '../../api/services';
import { Pagination } from '../../components/Pagination';
import { Spinner } from '../../components/Spinner';
import type { Booking, BookingStatus, Paginated } from '../../types/api.types';
import { formatDate, formatPrice, formatTime, getVenueNow } from '../../utils/date';
import { getErrorMessage } from '../../utils/errors';
import { BOOKING_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '../../utils/labels';
import type { AdminSectionProps } from './types';

export function BookingsAdmin({ onNotify, onError }: AdminSectionProps) {
  const [statusFilter, setStatusFilter] = useState<BookingStatus | ''>('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Booking> | null>(null);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await bookingsApi.list({
        page,
        limit: 10,
        scope: 'all',
        status: statusFilter || undefined,
        sort: 'created_desc',
      });
      setData(result);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить бронирования'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeStatus = async (booking: Booking, status: 'COMPLETED' | 'CANCELLED') => {
    setProcessingId(booking.id);
    try {
      await bookingsApi.updateStatus(booking.id, {
        status,
        reason: status === 'CANCELLED' ? 'Отменено администратором' : undefined,
      });
      onNotify(
        status === 'COMPLETED'
          ? `Бронирование ${booking.id.slice(0, 8)} завершено`
          : `Бронирование ${booking.id.slice(0, 8)} отменено`
      );
      await load();
    } catch (updateError) {
      onError(getErrorMessage(updateError, 'Не удалось изменить статус бронирования'));
    } finally {
      setProcessingId(null);
    }
  };

  const venueNow = getVenueNow();

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Все бронирования</h2>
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
            <option value="">Все статусы</option>
            <option value="PENDING">Ожидает оплаты</option>
            <option value="CONFIRMED">Подтверждено</option>
            <option value="COMPLETED">Завершено</option>
            <option value="CANCELLED">Отменено</option>
          </select>
        </label>
      </div>

      {loading && !data ? (
        <Spinner label="Загружаем бронирования…" />
      ) : data && data.items.length === 0 ? (
        <div className="empty-state">
          <h3>Бронирований нет</h3>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Клиент</th>
                  <th>Площадка</th>
                  <th>Дата и время</th>
                  <th>Сумма</th>
                  <th>Статус</th>
                  <th>Оплата</th>
                  <th>
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((booking) => {
                  const canComplete =
                    booking.status === 'CONFIRMED' &&
                    new Date(booking.slot.endTime).getTime() <= venueNow.getTime();
                  const canCancel =
                    (booking.status === 'PENDING' || booking.status === 'CONFIRMED') &&
                    new Date(booking.slot.startTime).getTime() > venueNow.getTime();
                  return (
                    <tr key={booking.id}>
                      <td>
                        <strong>{booking.user.name}</strong>
                        <br />
                        <span className="muted small">{booking.user.email}</span>
                      </td>
                      <td>{booking.slot.venue.name}</td>
                      <td>
                        {formatDate(booking.slot.startTime)}
                        <br />
                        <span className="muted small">
                          {formatTime(booking.slot.startTime)} — {formatTime(booking.slot.endTime)}
                        </span>
                      </td>
                      <td>
                        {formatPrice(booking.totalPrice)}
                        {booking.discountPercent > 0 && (
                          <span className="text-success small"> (−{booking.discountPercent} %)</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge badge--booking-${booking.status.toLowerCase()}`}>
                          {BOOKING_STATUS_LABELS[booking.status]}
                        </span>
                      </td>
                      <td>
                        <span className={`badge badge--payment-${booking.paymentStatus.toLowerCase()}`}>
                          {PAYMENT_STATUS_LABELS[booking.paymentStatus]}
                        </span>
                      </td>
                      <td className="table__actions">
                        {canComplete && (
                          <button
                            type="button"
                            className="button button--soft button--sm"
                            disabled={processingId === booking.id}
                            onClick={() => void changeStatus(booking, 'COMPLETED')}
                          >
                            Завершить
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            className="button button--danger-outline button--sm"
                            disabled={processingId === booking.id}
                            onClick={() => void changeStatus(booking, 'CANCELLED')}
                          >
                            Отменить
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
    </section>
  );
}
