import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { venuesApi } from '../api/services';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { StarRating } from '../components/StarRating';
import { VenueCover } from '../components/VenueCover';
import { useRealtime } from '../hooks/useWebSocket';
import type { Paginated, Venue, VenueListParams, VenueType } from '../types/api.types';
import { formatPrice } from '../utils/date';
import { getErrorMessage } from '../utils/errors';
import { VENUE_TYPE_LABELS, VENUE_TYPE_OPTIONS } from '../utils/labels';

const PAGE_SIZE = 6;

const SORT_OPTIONS: Array<{ value: NonNullable<VenueListParams['sort']>; label: string }> = [
  { value: 'rating_desc', label: 'По рейтингу' },
  { value: 'price_asc', label: 'Сначала дешевле' },
  { value: 'price_desc', label: 'Сначала дороже' },
  { value: 'name_asc', label: 'По названию' },
  { value: 'newest', label: 'Сначала новые' },
];

interface FiltersState {
  search: string;
  type: VenueType | '';
  minPrice: string;
  maxPrice: string;
  sort: NonNullable<VenueListParams['sort']>;
}

const DEFAULT_FILTERS: FiltersState = {
  search: '',
  type: '',
  minPrice: '',
  maxPrice: '',
  sort: 'rating_desc',
};

export function HomePage() {
  const [filters, setFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Venue> | null>(null);
  const [totalVenues, setTotalVenues] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);

  const loadTotalVenues = useCallback(async () => {
    try {
      const result = await venuesApi.list({ limit: 1 });
      setTotalVenues(result.pagination.total);
    } catch {
      // Счётчик в hero не критичен для каталога.
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(filters.search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  const loadVenues = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError('');
    try {
      const params: VenueListParams = {
        page,
        limit: PAGE_SIZE,
        sort: filters.sort,
        search: appliedSearch || undefined,
        type: filters.type || undefined,
        minPrice: filters.minPrice !== '' ? Number(filters.minPrice) : undefined,
        maxPrice: filters.maxPrice !== '' ? Number(filters.maxPrice) : undefined,
      };
      const result = await venuesApi.list(params);
      if (requestIdRef.current === requestId) {
        setData(result);
      }
    } catch (loadError) {
      if (requestIdRef.current === requestId) {
        setError(getErrorMessage(loadError, 'Не удалось загрузить площадки'));
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [page, filters.sort, filters.type, filters.minPrice, filters.maxPrice, appliedSearch]);

  useEffect(() => {
    void loadVenues();
  }, [loadVenues]);

  useEffect(() => {
    void loadTotalVenues();
  }, [loadTotalVenues]);

  useRealtime((event) => {
    if (event.event === 'venue_updated' || event.event === 'review_updated') {
      void loadVenues();
      void loadTotalVenues();
    }
  });

  const updateFilter = <K extends keyof FiltersState>(key: K, value: FiltersState[K]) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    if (key !== 'search') {
      setPage(1);
    }
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setAppliedSearch('');
    setPage(1);
  };

  const hasActiveFilters = useMemo(
    () =>
      filters.search.trim() !== '' ||
      filters.type !== '' ||
      filters.minPrice !== '' ||
      filters.maxPrice !== '' ||
      filters.sort !== 'rating_desc',
    [filters]
  );

  return (
    <div className="home-page">
      <section className="hero">
        <div className="container hero__inner">
          <div className="hero__content">
            <span className="eyebrow eyebrow--light">Спорт рядом с вами</span>
            <h1>
              Найдите площадку <br />
              и <span className="hero__accent">играйте</span> уже сегодня
            </h1>
            <p>
              Футбольные поля, теннисные корты, баскетбольные и волейбольные площадки —
              выбирайте свободное время, бронируйте онлайн и получайте скидку по абонементу.
            </p>
            <div className="hero__actions">
              <a href="#venues" className="button button--light">
                Выбрать площадку
              </a>
              <Link to="/subscriptions" className="button button--outline-light">
                Абонементы со скидкой
              </Link>
            </div>
          </div>
          <div className="hero__stats">
            <div className="hero-stat">
              <strong>{totalVenues ?? '—'}</strong>
              <span>площадок в каталоге</span>
            </div>
            <div className="hero-stat">
              <strong>14</strong>
              <span>дней расписания вперёд</span>
            </div>
            <div className="hero-stat">
              <strong>−20 %</strong>
              <span>по годовому абонементу</span>
            </div>
          </div>
        </div>
      </section>

      <section className="container page-section" id="venues">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Каталог</span>
            <h2>Спортивные площадки</h2>
          </div>
          <p className="section-heading__hint">
            {data ? `Найдено площадок: ${data.pagination.total}` : 'Загружаем каталог…'}
          </p>
        </div>

        <div className="filters-card">
          <div className="filters-card__row">
            <label className="field field--grow">
              <span className="field__label">Поиск по названию или адресу</span>
              <input
                type="search"
                className="input"
                placeholder="Например, «Теннис» или «Спортивная»"
                value={filters.search}
                onChange={(event) => updateFilter('search', event.target.value)}
              />
            </label>

            <label className="field">
              <span className="field__label">Вид спорта</span>
              <select
                className="input"
                value={filters.type}
                onChange={(event) => updateFilter('type', event.target.value as VenueType | '')}
              >
                <option value="">Все виды</option>
                {VENUE_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {VENUE_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Цена от, BYN</span>
              <input
                type="number"
                min={0}
                className="input"
                placeholder="0"
                value={filters.minPrice}
                onChange={(event) => updateFilter('minPrice', event.target.value)}
              />
            </label>

            <label className="field">
              <span className="field__label">Цена до, BYN</span>
              <input
                type="number"
                min={0}
                className="input"
                placeholder="200"
                value={filters.maxPrice}
                onChange={(event) => updateFilter('maxPrice', event.target.value)}
              />
            </label>

            <label className="field">
              <span className="field__label">Сортировка</span>
              <select
                className="input"
                value={filters.sort}
                onChange={(event) =>
                  updateFilter('sort', event.target.value as FiltersState['sort'])
                }
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {hasActiveFilters && (
            <div className="filters-card__footer">
              <button type="button" className="button button--ghost button--sm" onClick={resetFilters}>
                Сбросить фильтры
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="alert alert--error">
            {error}
            <button type="button" className="button button--ghost button--sm" onClick={() => void loadVenues()}>
              Повторить
            </button>
          </div>
        )}

        {loading && !data ? (
          <Spinner label="Загружаем площадки…" />
        ) : data && data.items.length === 0 ? (
          <div className="empty-state">
            <h3>Ничего не найдено</h3>
            <p>Попробуйте изменить условия поиска или сбросить фильтры.</p>
            <button type="button" className="button button--primary" onClick={resetFilters}>
              Сбросить фильтры
            </button>
          </div>
        ) : (
          <>
            <div className={`venue-grid ${loading ? 'venue-grid--loading' : ''}`}>
              {data?.items.map((venue) => (
                <article key={venue.id} className="venue-card">
                  <Link to={`/venues/${venue.id}`} className="venue-card__cover-link">
                    <VenueCover type={venue.type} imageUrl={venue.imageUrl} name={venue.name} />
                    <span className="venue-card__type">{VENUE_TYPE_LABELS[venue.type]}</span>
                  </Link>
                  <div className="venue-card__body">
                    <div className="venue-card__title-row">
                      <h3>
                        <Link to={`/venues/${venue.id}`}>{venue.name}</Link>
                      </h3>
                    </div>
                    <p className="venue-card__address">
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path
                          d="M10 2a5.5 5.5 0 00-5.5 5.5c0 4 5.5 10.5 5.5 10.5s5.5-6.5 5.5-10.5A5.5 5.5 0 0010 2zm0 7.5a2 2 0 110-4 2 2 0 010 4z"
                          fill="currentColor"
                        />
                      </svg>
                      {venue.address}
                    </p>
                    {venue.description && <p className="venue-card__description">{venue.description}</p>}

                    {venue.amenities.length > 0 && (
                      <div className="chips">
                        {venue.amenities.slice(0, 4).map((amenity) => (
                          <span key={amenity} className="chip">
                            {amenity}
                          </span>
                        ))}
                        {venue.amenities.length > 4 && (
                          <span className="chip chip--muted">+{venue.amenities.length - 4}</span>
                        )}
                      </div>
                    )}

                    <div className="venue-card__footer">
                      <div>
                        <StarRating value={venue.averageRating} count={venue.reviewCount} size="sm" />
                        <span className="venue-card__price">
                          {formatPrice(venue.pricePerHour)} <small>/ час</small>
                        </span>
                      </div>
                      <Link to={`/venues/${venue.id}`} className="button button--primary button--sm">
                        Расписание
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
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
    </div>
  );
}
