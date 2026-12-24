import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { bookingsApi, reviewsApi, slotsApi, subscriptionsApi, venuesApi } from '../api/services';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { StarRating } from '../components/StarRating';
import { VenueCover } from '../components/VenueCover';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../hooks/useWebSocket';
import type {
  Booking,
  Review,
  ReviewListData,
  Slot,
  Subscription,
  Venue,
} from '../types/api.types';
import {
  combineDateAndTimeToIso,
  formatDateLong,
  formatDateInput,
  formatDateTime,
  formatPrice,
  formatTime,
  getDurationHours,
  getNextDays,
  isSlotPast,
} from '../utils/date';
import { getErrorMessage } from '../utils/errors';
import { SLOT_STATUS_LABELS, VENUE_TYPE_LABELS } from '../utils/labels';

const DAYS_COUNT = 14;
const REVIEWS_PAGE_SIZE = 5;

export function VenueDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin, user } = useAuth();

  const days = useMemo(() => getNextDays(DAYS_COUNT), []);
  const [selectedDate, setSelectedDate] = useState(() => formatDateInput(days[0]));
  const initialAutoSwitchDoneRef = useRef(false);
  const slotsRequestRef = useRef(0);

  const [venue, setVenue] = useState<Venue | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState('');
  const [venueLoading, setVenueLoading] = useState(true);
  const [error, setError] = useState('');

  const [reviewsData, setReviewsData] = useState<ReviewListData | null>(null);
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState('');
  const [editingReview, setEditingReview] = useState(false);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [myCompletedBooking, setMyCompletedBooking] = useState<Booking | null>(null);
  const [myExistingReview, setMyExistingReview] = useState<Review | null>(null);
  const [mySubscription, setMySubscription] = useState<Subscription | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);

  const loadVenue = useCallback(async () => {
    if (!id) {
      return;
    }
    setVenueLoading(true);
    try {
      const result = await venuesApi.getById(id);
      setVenue(result);
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Не удалось загрузить площадку'));
    } finally {
      setVenueLoading(false);
    }
  }, [id]);

  const loadSlots = useCallback(async () => {
    if (!id) {
      return;
    }
    const requestId = ++slotsRequestRef.current;
    setSlotsLoading(true);
    setSlotsError('');
    try {
      const result = await slotsApi.list({
        venueId: id,
        date: selectedDate,
        limit: 100,
        sort: 'start_asc',
      });
      if (requestId !== slotsRequestRef.current) {
        return;
      }
      // Прошедшие слоты (видны администратору) не показываем как доступные для брони.
      const upcomingSlots = result.items.filter((slot) => !isSlotPast(slot.startTime));
      if (!initialAutoSwitchDoneRef.current) {
        initialAutoSwitchDoneRef.current = true;
        if (selectedDate === formatDateInput(days[0]) && upcomingSlots.length === 0) {
          // Только при первом открытии: если на сегодня слотов не осталось, открываем завтра.
          setSelectedDate(formatDateInput(days[1]));
          return;
        }
      }
      setSlots(upcomingSlots);
    } catch (loadError) {
      if (requestId === slotsRequestRef.current) {
        setSlots([]);
        setSlotsError(getErrorMessage(loadError, 'Не удалось загрузить расписание'));
      }
    } finally {
      if (requestId === slotsRequestRef.current) {
        setSlotsLoading(false);
      }
    }
  }, [id, selectedDate, days]);

  const loadReviews = useCallback(async () => {
    if (!id) {
      return;
    }
    setReviewsLoading(true);
    setReviewsError('');
    try {
      const result = await reviewsApi.list({
        venueId: id,
        page: reviewsPage,
        limit: REVIEWS_PAGE_SIZE,
        sort: 'newest',
      });
      setReviewsData(result);
    } catch (loadError) {
      setReviewsData(null);
      setReviewsError(getErrorMessage(loadError, 'Не удалось загрузить отзывы'));
    } finally {
      setReviewsLoading(false);
    }
  }, [id, reviewsPage]);

  const loadUserContext = useCallback(async () => {
    if (!id || !isAuthenticated) {
      setMyCompletedBooking(null);
      setMyExistingReview(null);
      setMySubscription(null);
      return;
    }
    try {
      const [bookingsResult, reviewsResult, subscriptionResult] = await Promise.all([
        bookingsApi.list({ limit: 100, sort: 'created_desc' }),
        reviewsApi.list({ venueId: id, userId: user?.id, limit: 1 }),
        subscriptionsApi.my(),
      ]);

      const completed = bookingsResult.items.find(
        (booking) => booking.slot.venue.id === id && booking.status === 'COMPLETED'
      );
      setMyCompletedBooking(completed ?? null);
      setMyExistingReview(reviewsResult.items.find((review) => review.venueId === id) ?? null);
      setMySubscription(subscriptionResult.active);
    } catch {
      // Контекст пользователя не критичен для просмотра страницы.
    }
  }, [id, isAuthenticated, user?.id]);

  useEffect(() => {
    void loadVenue();
  }, [loadVenue]);

  useEffect(() => {
    initialAutoSwitchDoneRef.current = false;
    setSelectedDate(formatDateInput(days[0]));
  }, [id, days]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    void loadUserContext();
  }, [loadUserContext]);

  useEffect(() => {
    setReviewsPage(1);
    setEditingReview(false);
  }, [id]);

  useRealtime((event) => {
    if (event.event === 'slot_updated' || event.event === 'booking_updated') {
      void loadSlots();
    }
    if (event.event === 'review_updated') {
      void loadReviews();
      void loadVenue();
    }
  });

  const availableCount = slots.filter((slot) => slot.status === 'AVAILABLE').length;

  const openBookingModal = (slot: Slot) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: `/venues/${id}` } } });
      return;
    }
    setSelectedSlot(slot);
    setBookingNotes('');
    setBookingError('');
    setCreatedBooking(null);
  };

  const closeBookingModal = () => {
    setSelectedSlot(null);
    setCreatedBooking(null);
    setBookingError('');
  };

  const handleCreateBooking = async () => {
    if (!selectedSlot) {
      return;
    }
    setBookingSubmitting(true);
    setBookingError('');
    try {
      const booking = await bookingsApi.create({
        slotId: selectedSlot.id,
        notes: bookingNotes.trim() || undefined,
      });
      setCreatedBooking(booking);
      await Promise.all([loadSlots(), loadVenue()]);
    } catch (createError) {
      setBookingError(getErrorMessage(createError, 'Не удалось создать бронирование'));
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handlePayCreated = async () => {
    if (!createdBooking) {
      return;
    }
    setBookingSubmitting(true);
    setBookingError('');
    try {
      const paid = await bookingsApi.pay(createdBooking.id);
      setCreatedBooking(paid);
    } catch (payError) {
      setBookingError(getErrorMessage(payError, 'Не удалось оплатить бронирование'));
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleReviewSubmit = async () => {
    if (!id) {
      return;
    }
    setReviewSubmitting(true);
    setReviewError('');
    setReviewSuccess('');
    try {
      await reviewsApi.create({
        venueId: id,
        rating: reviewRating,
        comment: reviewComment.trim() || undefined,
      });
      setReviewComment('');
      setReviewRating(5);
      setReviewSuccess('Спасибо! Ваш отзыв опубликован.');
      setReviewsPage(1);
      await Promise.all([loadReviews(), loadVenue(), loadUserContext()]);
    } catch (submitError) {
      setReviewError(getErrorMessage(submitError, 'Не удалось отправить отзыв'));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const startEditReview = () => {
    if (!myExistingReview) {
      return;
    }
    setEditingReview(true);
    setEditRating(myExistingReview.rating);
    setEditComment(myExistingReview.comment ?? '');
    setReviewError('');
    setReviewSuccess('');
  };

  const handleEditReviewSubmit = async () => {
    if (!myExistingReview) {
      return;
    }
    setReviewSubmitting(true);
    setReviewError('');
    setReviewSuccess('');
    try {
      await reviewsApi.update(myExistingReview.id, {
        rating: editRating,
        comment: editComment.trim() || null,
      });
      setEditingReview(false);
      setReviewSuccess('Отзыв обновлён.');
      await Promise.all([loadReviews(), loadVenue(), loadUserContext()]);
    } catch (updateError) {
      setReviewError(getErrorMessage(updateError, 'Не удалось обновить отзыв'));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await reviewsApi.remove(reviewId);
      setReviewsPage(1);
      await Promise.all([loadReviews(), loadVenue(), loadUserContext()]);
    } catch (deleteError) {
      setReviewError(getErrorMessage(deleteError, 'Не удалось удалить отзыв'));
    }
  };

  const handleDeleteMyReview = async () => {
    if (!myExistingReview) {
      return;
    }
    setReviewError('');
    setReviewSuccess('');
    try {
      await reviewsApi.remove(myExistingReview.id);
      setEditingReview(false);
      setReviewSuccess('Отзыв удалён.');
      setReviewsPage(1);
      await Promise.all([loadReviews(), loadVenue(), loadUserContext()]);
    } catch (deleteError) {
      setReviewError(getErrorMessage(deleteError, 'Не удалось удалить отзыв'));
    }
  };

  if (venueLoading) {
    return (
      <div className="container page-section">
        <Spinner label="Загружаем площадку…" />
      </div>
    );
  }

  if (!venue) {
    return (
      <div className="container page-section">
        <div className="empty-state">
          <h2>Площадка не найдена</h2>
          <p>{error || 'Возможно, она была удалена или ссылка неверна.'}</p>
          <Link to="/" className="button button--primary">
            К каталогу площадок
          </Link>
        </div>
      </div>
    );
  }

  const basePrice = selectedSlot
    ? Math.round(getDurationHours(selectedSlot.startTime, selectedSlot.endTime) * venue.pricePerHour * 100) / 100
    : 0;
  const discountPercent = mySubscription?.discount ?? 0;
  const totalPrice = Math.round(basePrice * (1 - discountPercent / 100) * 100) / 100;

  const distribution = reviewsData?.stats.distribution ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const canReview = Boolean(myCompletedBooking) && !myExistingReview;

  return (
    <div className="venue-page">
      <div className="container">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link to="/">Площадки</Link>
          <span>/</span>
          <span>{venue.name}</span>
        </nav>
      </div>

      <section className="container venue-hero">
        <VenueCover type={venue.type} imageUrl={venue.imageUrl} name={venue.name} className="venue-hero__cover" />
        <div className="venue-hero__info">
          <div className="venue-hero__badges">
            <span className="badge badge--teal">{VENUE_TYPE_LABELS[venue.type]}</span>
            {!venue.isActive && <span className="badge badge--muted">Неактивна</span>}
            {mySubscription && (
              <span className="badge badge--amber">
                Ваша скидка по абонементу: {mySubscription.discount} %
              </span>
            )}
          </div>
          <h1>{venue.name}</h1>
          <p className="venue-hero__address">{venue.address}</p>
          {venue.description && <p className="venue-hero__description">{venue.description}</p>}

          <div className="venue-hero__meta">
            <StarRating value={venue.averageRating} count={venue.reviewCount} size="lg" />
            <span className="venue-hero__price">
              {formatPrice(venue.pricePerHour)} <small>/ час</small>
            </span>
          </div>

          {venue.amenities.length > 0 && (
            <div className="chips">
              {venue.amenities.map((amenity) => (
                <span key={amenity} className="chip">
                  {amenity}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="container page-section schedule-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Расписание</span>
            <h2>Выберите дату и время</h2>
          </div>
          <p className="section-heading__hint">
            Свободных слотов на {formatDateLong(combineDateAndTimeToIso(selectedDate, '00:00'))}:{' '}
            <strong>{availableCount}</strong>
          </p>
        </div>

        <div className="date-strip" role="tablist" aria-label="Даты">
          {days.map((day) => {
            const isoDate = formatDateInput(day);
            const isActive = isoDate === selectedDate;
            return (
              <button
                key={isoDate}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`date-chip ${isActive ? 'date-chip--active' : ''}`}
                onClick={() => setSelectedDate(isoDate)}
              >
                <span className="date-chip__weekday">
                  {day.toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' })}
                </span>
                <span className="date-chip__day">{day.getUTCDate()}</span>
                <span className="date-chip__month">
                  {day.toLocaleDateString('ru-RU', { month: 'short', timeZone: 'UTC' })}
                </span>
              </button>
            );
          })}
        </div>

        {slotsLoading ? (
          <Spinner label="Загружаем слоты…" />
        ) : slotsError ? (
          <div className="alert alert--error">
            {slotsError}
            <button type="button" className="button button--ghost button--sm" onClick={() => void loadSlots()}>
              Повторить
            </button>
          </div>
        ) : slots.length === 0 ? (
          <div className="empty-state">
            <h3>На этот день расписания пока нет</h3>
            <p>Выберите другую дату или загляните позже — администратор регулярно добавляет слоты.</p>
          </div>
        ) : (
          <div className="slots-grid">
            {slots.map((slot) => {
              const isAvailable = slot.status === 'AVAILABLE';
              return (
                <button
                  key={slot.id}
                  type="button"
                  className={`slot-card slot-card--${slot.status.toLowerCase()}`}
                  disabled={!isAvailable}
                  onClick={() => openBookingModal(slot)}
                >
                  <span className="slot-card__time">
                    {formatTime(slot.startTime)} — {formatTime(slot.endTime)}
                  </span>
                  <span className="slot-card__status">{SLOT_STATUS_LABELS[slot.status]}</span>
                  {isAvailable && <span className="slot-card__action">Забронировать</span>}
                </button>
              );
            })}
          </div>
        )}
        {!isAuthenticated && (
          <p className="schedule-note">
            Чтобы забронировать слот, <Link to="/login">войдите</Link> или{' '}
            <Link to="/register">зарегистрируйтесь</Link>.
          </p>
        )}
      </section>

      <section className="container page-section reviews-section" id="reviews">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Отзывы</span>
            <h2>Что говорят игроки</h2>
          </div>
        </div>

        <div className="reviews-layout">
          <div className="reviews-summary">
            <div className="reviews-summary__score">
              <strong>{reviewsData?.stats.averageRating ? reviewsData.stats.averageRating.toFixed(1) : '—'}</strong>
              <StarRating value={reviewsData?.stats.averageRating ?? 0} showValue={false} size="md" />
              <span>на основе {reviewsData?.stats.totalReviews ?? 0} отзывов</span>
            </div>
            <div className="rating-bars">
              {[5, 4, 3, 2, 1].map((rating) => {
                const count = distribution[rating as 1 | 2 | 3 | 4 | 5] ?? 0;
                const total = reviewsData?.stats.totalReviews ?? 0;
                const width = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div key={rating} className="rating-bar">
                    <span>{rating} ★</span>
                    <div className="rating-bar__track">
                      <div className="rating-bar__fill" style={{ width: `${width}%` }} />
                    </div>
                    <span className="rating-bar__count">{count}</span>
                  </div>
                );
              })}
            </div>

            {isAuthenticated && (
              <div className="review-form-card">
                <h3>Оставить отзыв</h3>
                {reviewSuccess && <div className="alert alert--success">{reviewSuccess}</div>}
                {reviewError && <div className="alert alert--error">{reviewError}</div>}
                {myExistingReview ? (
                  editingReview ? (
                    <>
                      <div className="rating-input" role="radiogroup" aria-label="Оценка">
                        {[1, 2, 3, 4, 5].map((value) => (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={editRating === value}
                            className={`rating-input__star ${value <= editRating ? 'rating-input__star--active' : ''}`}
                            onClick={() => setEditRating(value)}
                          >
                            ★
                          </button>
                        ))}
                        <span className="rating-input__value">{editRating} / 5</span>
                      </div>
                      <label className="field">
                        <span className="field__label">Комментарий</span>
                        <textarea
                          className="input textarea"
                          rows={3}
                          maxLength={2000}
                          placeholder="Расскажите о покрытии, освещении, раздевалках…"
                          value={editComment}
                          onChange={(event) => setEditComment(event.target.value)}
                        />
                      </label>
                      <div className="form-actions">
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={reviewSubmitting}
                          onClick={() => void handleEditReviewSubmit()}
                        >
                          {reviewSubmitting ? 'Сохранение…' : 'Сохранить отзыв'}
                        </button>
                        <button
                          type="button"
                          className="button button--ghost"
                          disabled={reviewSubmitting}
                          onClick={() => setEditingReview(false)}
                        >
                          Отмена
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="muted">
                        Вы уже оставили отзыв об этой площадке (оценка {myExistingReview.rating} / 5).
                        Изменить или удалить его можно ниже.
                      </p>
                      <div className="form-actions">
                        <button
                          type="button"
                          className="button button--soft button--sm"
                          onClick={startEditReview}
                        >
                          Изменить
                        </button>
                        <button
                          type="button"
                          className="button button--danger-outline button--sm"
                          onClick={() => void handleDeleteMyReview()}
                        >
                          Удалить
                        </button>
                      </div>
                    </>
                  )
                ) : canReview ? (
                  <>
                    <div className="rating-input" role="radiogroup" aria-label="Оценка">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={reviewRating === value}
                          className={`rating-input__star ${value <= reviewRating ? 'rating-input__star--active' : ''}`}
                          onClick={() => setReviewRating(value)}
                        >
                          ★
                        </button>
                      ))}
                      <span className="rating-input__value">{reviewRating} / 5</span>
                    </div>
                    <label className="field">
                      <span className="field__label">Комментарий</span>
                      <textarea
                        className="input textarea"
                        rows={3}
                        maxLength={2000}
                        placeholder="Расскажите о покрытии, освещении, раздевалках…"
                        value={reviewComment}
                        onChange={(event) => setReviewComment(event.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="button button--primary button--block"
                      disabled={reviewSubmitting}
                      onClick={() => void handleReviewSubmit()}
                    >
                      {reviewSubmitting ? 'Отправка…' : 'Опубликовать отзыв'}
                    </button>
                  </>
                ) : (
                  <p className="muted">
                    Отзыв можно оставить после завершённой брони этой площадки. Забронируйте слот,
                    оплатите его — и после завершения брони форма появится здесь.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="reviews-list">
            {reviewsLoading ? (
              <Spinner label="Загружаем отзывы…" />
            ) : reviewsError ? (
              <div className="alert alert--error">
                {reviewsError}
                <button type="button" className="button button--ghost button--sm" onClick={() => void loadReviews()}>
                  Повторить
                </button>
              </div>
            ) : !reviewsData || reviewsData.items.length === 0 ? (
              <div className="empty-state">
                <h3>Отзывов пока нет</h3>
                <p>Станьте первым, кто поделится впечатлением об этой площадке.</p>
              </div>
            ) : (
              <>
                {reviewsData.items.map((review) => (
                  <article key={review.id} className="review-card">
                    <div className="review-card__header">
                      <div className="review-card__author">
                        <span className="avatar avatar--sm">{review.user.name.slice(0, 1).toUpperCase()}</span>
                        <div>
                          <strong>{review.user.name}</strong>
                          <span>{formatDateTime(review.createdAt)}</span>
                        </div>
                      </div>
                      <StarRating value={review.rating} size="sm" showValue={false} />
                    </div>
                    {review.comment && <p className="review-card__comment">{review.comment}</p>}
                    {isAdmin && (
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        onClick={() => void handleDeleteReview(review.id)}
                      >
                        Удалить отзыв
                      </button>
                    )}
                  </article>
                ))}
                {reviewsData.pagination.totalPages > 1 && (
                  <Pagination
                    page={reviewsData.pagination.page}
                    totalPages={reviewsData.pagination.totalPages}
                    total={reviewsData.pagination.total}
                    limit={reviewsData.pagination.limit}
                    onChange={setReviewsPage}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <Modal
        open={Boolean(selectedSlot)}
        title={createdBooking ? 'Бронирование создано' : 'Подтверждение бронирования'}
        onClose={closeBookingModal}
        footer={
          createdBooking ? (
            <>
              <button type="button" className="button button--ghost" onClick={closeBookingModal}>
                Закрыть
              </button>
              {createdBooking.status === 'PENDING' && (
                <button
                  type="button"
                  className="button button--primary"
                  disabled={bookingSubmitting}
                  onClick={() => void handlePayCreated()}
                >
                  {bookingSubmitting ? 'Оплата…' : `Оплатить ${formatPrice(createdBooking.totalPrice)}`}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="button button--ghost" onClick={closeBookingModal}>
                Отмена
              </button>
              <button
                type="button"
                className="button button--primary"
                disabled={bookingSubmitting}
                onClick={() => void handleCreateBooking()}
              >
                {bookingSubmitting ? 'Бронирование…' : 'Забронировать'}
              </button>
            </>
          )
        }
      >
        {selectedSlot && !createdBooking && (
          <div className="booking-modal">
            {bookingError && <div className="alert alert--error">{bookingError}</div>}
            <div className="booking-summary">
              <div>
                <span className="muted">Площадка</span>
                <strong>{venue.name}</strong>
              </div>
              <div>
                <span className="muted">Дата и время</span>
                <strong>
                  {formatDateLong(selectedSlot.startTime)}, {formatTime(selectedSlot.startTime)} —{' '}
                  {formatTime(selectedSlot.endTime)}
                </strong>
              </div>
              <div className="booking-summary__prices">
                <span>
                  Стоимость: <strong>{formatPrice(basePrice)}</strong>
                </span>
                {discountPercent > 0 && (
                  <span className="text-success">
                    Скидка по абонементу: −{discountPercent} %
                  </span>
                )}
                <span className="booking-summary__total">
                  Итого: <strong>{formatPrice(totalPrice)}</strong>
                </span>
              </div>
            </div>
            <label className="field">
              <span className="field__label">Комментарий (необязательно)</span>
              <textarea
                className="input textarea"
                rows={2}
                maxLength={500}
                placeholder="Например, нужны ракетки или мяч"
                value={bookingNotes}
                onChange={(event) => setBookingNotes(event.target.value)}
              />
            </label>
            <p className="muted small">
              После создания бронь ожидает оплаты. Отмена более чем за 24 часа — возврат 100 %,
              от 12 до 24 часов — 50 %, менее чем за 12 часов — без возврата.
            </p>
          </div>
        )}

        {createdBooking && (
          <div className="booking-modal">
            {bookingError && <div className="alert alert--error">{bookingError}</div>}
            <div className="alert alert--success">
              Слот забронирован. Номер брони: <strong>{createdBooking.id.slice(0, 8)}</strong>
            </div>
            <div className="booking-summary">
              <div>
                <span className="muted">Статус</span>
                <strong>{createdBooking.status === 'CONFIRMED' ? 'Подтверждено и оплачено' : 'Ожидает оплаты'}</strong>
              </div>
              <div>
                <span className="muted">Дата и время</span>
                <strong>
                  {formatDateTime(createdBooking.slot.startTime)} — {formatTime(createdBooking.slot.endTime)}
                </strong>
              </div>
              <div className="booking-summary__prices">
                <span>
                  Стоимость: <strong>{formatPrice(createdBooking.basePrice)}</strong>
                </span>
                {createdBooking.discountPercent > 0 && (
                  <span className="text-success">
                    Скидка по абонементу: −{createdBooking.discountPercent} %
                  </span>
                )}
                <span className="booking-summary__total">
                  Итого: <strong>{formatPrice(createdBooking.totalPrice)}</strong>
                </span>
                {createdBooking.paymentId && (
                  <span className="muted small">Платёж: {createdBooking.paymentId}</span>
                )}
              </div>
            </div>
            <Link to="/bookings" className="button button--soft button--block">
              Перейти к моим бронированиям
            </Link>
          </div>
        )}
      </Modal>
    </div>
  );
}
