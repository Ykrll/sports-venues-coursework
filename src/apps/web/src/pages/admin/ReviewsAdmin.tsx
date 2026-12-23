import { useCallback, useEffect, useState } from 'react';
import { reviewsApi } from '../../api/services';
import { Pagination } from '../../components/Pagination';
import { Spinner } from '../../components/Spinner';
import type { ReviewListData } from '../../types/api.types';
import { formatDateTime } from '../../utils/date';
import { getErrorMessage } from '../../utils/errors';
import type { AdminSectionProps } from './types';

const PAGE_SIZE = 10;

export function ReviewsAdmin({ onNotify, onError }: AdminSectionProps) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReviewListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await reviewsApi.list({ page, limit: PAGE_SIZE, sort: 'newest' });
      setData(result);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить отзывы'));
    } finally {
      setLoading(false);
    }
  }, [page, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (reviewId: string) => {
    setDeletingId(reviewId);
    try {
      await reviewsApi.remove(reviewId);
      onNotify('Отзыв удалён');
      if ((data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await load();
      }
    } catch (deleteError) {
      onError(getErrorMessage(deleteError, 'Не удалось удалить отзыв'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Отзывы ({data?.pagination.total ?? 0})</h2>
      </div>
      {loading && !data ? (
        <Spinner label="Загружаем отзывы…" />
      ) : !data || data.items.length === 0 ? (
        <div className="empty-state">
          <h3>Отзывов пока нет</h3>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Автор</th>
                  <th>Площадка</th>
                  <th>Оценка</th>
                  <th>Комментарий</th>
                  <th>Дата</th>
                  <th>
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((review) => (
                  <tr key={review.id}>
                    <td>{review.user.name}</td>
                    <td>{review.venue.name}</td>
                    <td>{review.rating} / 5</td>
                    <td className="table__text">{review.comment || '—'}</td>
                    <td>{formatDateTime(review.createdAt)}</td>
                    <td className="table__actions">
                      <button
                        type="button"
                        className="button button--danger-outline button--sm"
                        disabled={deletingId === review.id}
                        onClick={() => void remove(review.id)}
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
            page={page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            limit={PAGE_SIZE}
            onChange={setPage}
          />
        </>
      )}
    </section>
  );
}
