import { useCallback, useEffect, useState } from 'react';
import { subscriptionsApi } from '../../api/services';
import { Pagination } from '../../components/Pagination';
import { Spinner } from '../../components/Spinner';
import type { Paginated, Subscription } from '../../types/api.types';
import { formatDate, formatPrice } from '../../utils/date';
import { getErrorMessage } from '../../utils/errors';
import { SUBSCRIPTION_TYPE_LABELS } from '../../utils/labels';

export function SubscriptionsAdmin({ onError }: { onError: (text: string) => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Subscription> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await subscriptionsApi.listAll({ page, limit: 10 });
      setData(result);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить абонементы'));
    } finally {
      setLoading(false);
    }
  }, [page, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Абонементы пользователей</h2>
      </div>
      {loading && !data ? (
        <Spinner label="Загружаем абонементы…" />
      ) : data && data.items.length === 0 ? (
        <div className="empty-state">
          <h3>Абонементов пока нет</h3>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Пользователь</th>
                  <th>Тип</th>
                  <th>Цена</th>
                  <th>Скидка</th>
                  <th>Период действия</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((subscription) => (
                  <tr key={subscription.id}>
                    <td>
                      <strong>{subscription.user?.name}</strong>
                      <br />
                      <span className="muted small">{subscription.user?.email}</span>
                    </td>
                    <td>{SUBSCRIPTION_TYPE_LABELS[subscription.type]}</td>
                    <td>{formatPrice(subscription.price)}</td>
                    <td>{subscription.discount} %</td>
                    <td>
                      {formatDate(subscription.validFrom)} — {formatDate(subscription.validUntil)}
                    </td>
                    <td>
                      <span className={`badge ${subscription.isActive ? 'badge--success' : 'badge--muted'}`}>
                        {subscription.isActive ? 'Активен' : 'Неактивен'}
                      </span>
                    </td>
                  </tr>
                ))}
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
