import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { subscriptionsApi } from '../api/services';
import { Spinner } from '../components/Spinner';
import { useRealtime } from '../hooks/useWebSocket';
import type { Subscription, SubscriptionMyData, SubscriptionType } from '../types/api.types';
import { formatDate } from '../utils/date';
import { getErrorMessage } from '../utils/errors';
import { SUBSCRIPTION_TYPE_LABELS } from '../utils/labels';

const PLANS: Array<{
  type: SubscriptionType;
  title: string;
  discount: number;
  price: number;
  period: string;
  description: string;
  features: string[];
}> = [
  {
    type: 'MONTHLY',
    title: 'Месячный абонемент',
    discount: 10,
    price: 29,
    period: '30 дней',
    description: 'Для тех, кто играет регулярно и хочет экономить на каждой брони.',
    features: ['Скидка 10 % на все бронирования', 'Срок действия 30 дней', 'Действует на все площадки'],
  },
  {
    type: 'YEARLY',
    title: 'Годовой абонемент',
    discount: 20,
    price: 199,
    period: '365 дней',
    description: 'Максимальная выгода для постоянных игроков и команд.',
    features: ['Скидка 20 % на все бронирования', 'Срок действия 365 дней', 'Действует на все площадки'],
  },
];

export function SubscriptionsPage() {
  const [data, setData] = useState<SubscriptionMyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [purchasing, setPurchasing] = useState<SubscriptionType | null>(null);

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await subscriptionsApi.my();
      setData(result);
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Не удалось загрузить абонементы'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions]);

  useRealtime((event) => {
    if (event.event === 'subscription_updated') {
      void loadSubscriptions();
    }
  });

  const handlePurchase = async (type: SubscriptionType) => {
    setPurchasing(type);
    setError('');
    setSuccess('');
    try {
      const subscription = await subscriptionsApi.create({ type });
      setSuccess(
        `Абонемент «${SUBSCRIPTION_TYPE_LABELS[subscription.type]}» оформлен. Скидка ${subscription.discount} % действует до ${formatDate(subscription.validUntil)}.`
      );
      await loadSubscriptions();
    } catch (purchaseError) {
      setError(getErrorMessage(purchaseError, 'Не удалось оформить абонемент'));
    } finally {
      setPurchasing(null);
    }
  };

  const active: Subscription | null = data?.active ?? null;

  return (
    <div className="container page-section">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Экономия на игре</span>
          <h1>Абонементы</h1>
          <p>Оформите абонемент и получайте скидку на каждое бронирование площадки.</p>
        </div>
      </div>

      {success && <div className="alert alert--success">{success}</div>}
      {error && <div className="alert alert--error">{error}</div>}

      {loading && !data ? (
        <Spinner label="Загружаем абонементы…" />
      ) : (
        <>
          <div className="active-subscription-card">
            {active ? (
              <>
                <div>
                  <span className="eyebrow eyebrow--light">Ваш активный абонемент</span>
                  <h2>
                    {SUBSCRIPTION_TYPE_LABELS[active.type]} · скидка {active.discount} %
                  </h2>
                  <p>
                    Действует с {formatDate(active.validFrom)} по {formatDate(active.validUntil)}.
                    Скидка применяется автоматически при бронировании.
                  </p>
                </div>
                <Link to="/" className="button button--light">
                  Выбрать площадку
                </Link>
              </>
            ) : (
              <>
                <div>
                  <span className="eyebrow eyebrow--light">Абонемент не оформлен</span>
                  <h2>Получите скидку до 20 % на все бронирования</h2>
                  <p>Выберите подходящий тариф ниже. Оплата в демо-режиме — заглушка.</p>
                </div>
              </>
            )}
          </div>

          <div className="plans-grid">
            {PLANS.map((plan) => {
              const isCurrent = active?.type === plan.type;
              return (
                <article
                  key={plan.type}
                  className={`plan-card ${plan.type === 'YEARLY' ? 'plan-card--featured' : ''}`}
                >
                  {plan.type === 'YEARLY' && <span className="plan-card__ribbon">Выгоднее</span>}
                  <h3>{plan.title}</h3>
                  <div className="plan-card__price">
                    <strong>{plan.price} BYN</strong>
                    <span>/ {plan.period}</span>
                  </div>
                  <p className="plan-card__discount">Скидка {plan.discount} % на бронирования</p>
                  <p className="muted">{plan.description}</p>
                  <ul className="plan-card__features">
                    {plan.features.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className={`button button--block ${plan.type === 'YEARLY' ? 'button--primary' : 'button--soft'}`}
                    disabled={purchasing !== null || isCurrent}
                    onClick={() => void handlePurchase(plan.type)}
                  >
                    {isCurrent
                      ? 'Активен'
                      : purchasing === plan.type
                        ? 'Оформление…'
                        : active
                          ? 'Переоформить'
                          : 'Оформить абонемент'}
                  </button>
                </article>
              );
            })}
          </div>

          {data && data.items.length > 0 && (
            <section className="subscriptions-history">
              <h2>История абонементов</h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Тип</th>
                      <th>Скидка</th>
                      <th>Начало</th>
                      <th>Окончание</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((subscription) => (
                      <tr key={subscription.id}>
                        <td>{SUBSCRIPTION_TYPE_LABELS[subscription.type]}</td>
                        <td>{subscription.discount} %</td>
                        <td>{formatDate(subscription.validFrom)}</td>
                        <td>{formatDate(subscription.validUntil)}</td>
                        <td>
                          <span
                            className={`badge ${subscription.isActive ? 'badge--success' : 'badge--muted'}`}
                          >
                            {subscription.isActive ? 'Активен' : 'Неактивен'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
