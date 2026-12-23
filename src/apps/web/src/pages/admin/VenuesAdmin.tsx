import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { venuesApi } from '../../api/services';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { Spinner } from '../../components/Spinner';
import type { Paginated, Venue } from '../../types/api.types';
import { formatPrice } from '../../utils/date';
import { getErrorMessage } from '../../utils/errors';
import { VENUE_TYPE_LABELS } from '../../utils/labels';
import type { AdminSectionProps } from './types';

const PAGE_SIZE = 10;

export function VenuesAdmin({ onNotify, onError }: AdminSectionProps) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Venue> | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<Venue | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await venuesApi.list({
        page,
        limit: PAGE_SIZE,
        includeInactive: true,
        sort: 'name_asc',
      });
      setData(result);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить площадки'));
    } finally {
      setLoading(false);
    }
  }, [page, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async () => {
    if (!deleting) {
      return;
    }
    try {
      await venuesApi.remove(deleting.id);
      onNotify(`Площадка «${deleting.name}» удалена`);
      setDeleting(null);
      if ((data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await load();
      }
    } catch (deleteError) {
      onError(getErrorMessage(deleteError, 'Не удалось удалить площадку'));
      setDeleting(null);
    }
  };

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Площадки ({data?.pagination.total ?? 0})</h2>
        <button
          type="button"
          className="button button--primary"
          onClick={() => navigate('/admin/venues/new')}
        >
          + Добавить площадку
        </button>
      </div>

      {loading && !data ? (
        <Spinner label="Загружаем площадки…" />
      ) : !data || data.items.length === 0 ? (
        <div className="empty-state">
          <h3>Площадок пока нет</h3>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Вид</th>
                  <th>Адрес</th>
                  <th>Цена/час</th>
                  <th>Рейтинг</th>
                  <th>Статус</th>
                  <th>
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((venue) => (
                  <tr key={venue.id}>
                    <td>
                      <strong>{venue.name}</strong>
                    </td>
                    <td>{VENUE_TYPE_LABELS[venue.type]}</td>
                    <td>{venue.address}</td>
                    <td>{formatPrice(venue.pricePerHour)}</td>
                    <td>
                      {venue.averageRating.toFixed(1)} ({venue.reviewCount})
                    </td>
                    <td>
                      <span className={`badge ${venue.isActive ? 'badge--success' : 'badge--muted'}`}>
                        {venue.isActive ? 'Активна' : 'Скрыта'}
                      </span>
                    </td>
                    <td className="table__actions">
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        onClick={() => navigate(`/admin/venues/${venue.id}/edit`)}
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        className="button button--danger-outline button--sm"
                        onClick={() => setDeleting(venue)}
                      >
                        Удалить
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            limit={data.pagination.limit}
            onChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(deleting)}
        title="Удаление площадки"
        size="sm"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setDeleting(null)}>
              Отмена
            </button>
            <button type="button" className="button button--danger" onClick={() => void handleDelete()}>
              Удалить
            </button>
          </>
        }
      >
        <p>
          Удалить площадку <strong>«{deleting?.name}»</strong>? Если по ней есть бронирования,
          удаление будет недоступно — сделайте площадку неактивной.
        </p>
      </Modal>
    </section>
  );
}
