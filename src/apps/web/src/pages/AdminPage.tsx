import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookingsAdmin } from './admin/BookingsAdmin';
import { ReviewsAdmin } from './admin/ReviewsAdmin';
import { SlotsAdmin } from './admin/SlotsAdmin';
import { SubscriptionsAdmin } from './admin/SubscriptionsAdmin';
import { VenuesAdmin } from './admin/VenuesAdmin';

type AdminTab = 'venues' | 'slots' | 'bookings' | 'reviews' | 'subscriptions';

const TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'venues', label: 'Площадки' },
  { id: 'slots', label: 'Слоты' },
  { id: 'bookings', label: 'Бронирования' },
  { id: 'reviews', label: 'Отзывы' },
  { id: 'subscriptions', label: 'Абонементы' },
];

export function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('venues');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const state = location.state as { adminMessage?: string } | null;
    if (state?.adminMessage) {
      setMessage(state.adminMessage);
      setError('');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  const notify = (text: string) => {
    setMessage(text);
    setError('');
  };
  const fail = (text: string) => {
    setError(text);
    setMessage('');
  };

  return (
    <div className="container page-section">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Панель управления</span>
          <h1>Администрирование</h1>
          <p>Управляйте площадками, расписанием, бронированиями и отзывами.</p>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Разделы администрирования">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab ${tab === item.id ? 'tab--active' : ''}`}
            onClick={() => {
              setTab(item.id);
              setMessage('');
              setError('');
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {message && (
        <div className="alert alert--success">
          {message}
          <button type="button" className="icon-button icon-button--dark" onClick={() => setMessage('')}>
            ×
          </button>
        </div>
      )}
      {error && (
        <div className="alert alert--error">
          {error}
          <button type="button" className="icon-button icon-button--dark" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      {tab === 'venues' && <VenuesAdmin onNotify={notify} onError={fail} />}
      {tab === 'slots' && <SlotsAdmin onNotify={notify} onError={fail} />}
      {tab === 'bookings' && <BookingsAdmin onNotify={notify} onError={fail} />}
      {tab === 'reviews' && <ReviewsAdmin onNotify={notify} onError={fail} />}
      {tab === 'subscriptions' && <SubscriptionsAdmin onError={fail} />}
    </div>
  );
}
