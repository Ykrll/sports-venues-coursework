import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  bookingsApi,
  reviewsApi,
  slotsApi,
  subscriptionsApi,
  venuesApi,
} from '../api/services';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import type {
  Booking,
  BookingStatus,
  BulkCreateSlotsRequest,
  Paginated,
  ReviewListData,
  Slot,
  SlotStatus,
  Subscription,
  Venue,
  VenueType,
} from '../types/api.types';
import {
  combineDateAndTimeToIso,
  formatDate,
  formatDateInput,
  formatDateTime,
  formatPrice,
  formatTime,
  getNextDays,
} from '../utils/date';
import { getErrorMessage } from '../utils/errors';
import {
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  SLOT_STATUS_LABELS,
  SUBSCRIPTION_TYPE_LABELS,
  VENUE_TYPE_LABELS,
  VENUE_TYPE_OPTIONS,
} from '../utils/labels';
import { venueFormSchema, zodToFieldErrors, type FieldErrors } from '../utils/validation';

type AdminTab = 'venues' | 'slots' | 'bookings' | 'reviews' | 'subscriptions';

const TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'venues', label: 'Площадки' },
  { id: 'slots', label: 'Слоты' },
  { id: 'bookings', label: 'Бронирования' },
  { id: 'reviews', label: 'Отзывы' },
  { id: 'subscriptions', label: 'Абонементы' },
];

const EMPTY_VENUE_FORM = {
  name: '',
  type: 'FOOTBALL' as VenueType,
  address: '',
  description: '',
  pricePerHour: '',
  imageUrl: '',
  amenities: '',
  isActive: true,
};

type VenueFormState = typeof EMPTY_VENUE_FORM;

const EMPTY_SLOT_FORM = {
  venueId: '',
  date: formatDateInput(getNextDays(1, new Date(Date.now() + 24 * 60 * 60 * 1000))[0]),
  startTime: '10:00',
  endTime: '11:00',
  status: 'AVAILABLE' as 'AVAILABLE' | 'BLOCKED',
};

const EMPTY_BULK_FORM: BulkCreateSlotsRequest = {
  venueId: '',
  dateFrom: formatDateInput(getNextDays(1, new Date(Date.now() + 24 * 60 * 60 * 1000))[0]),
  dateTo: formatDateInput(getNextDays(7, new Date(Date.now() + 24 * 60 * 60 * 1000))[6]),
  dailyStart: '08:00',
  dailyEnd: '22:00',
  durationMinutes: 60,
};

export function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('venues');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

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

interface AdminSectionProps {
  onNotify: (text: string) => void;
  onError: (text: string) => void;
}

function VenuesAdmin({ onNotify, onError }: AdminSectionProps) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Venue | null>(null);
  const [form, setForm] = useState<VenueFormState>(EMPTY_VENUE_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Venue | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await venuesApi.list({ limit: 100, includeInactive: true, sort: 'name_asc' });
      setVenues(result.items);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить площадки'));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_VENUE_FORM);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (venue: Venue) => {
    setEditing(venue);
    setForm({
      name: venue.name,
      type: venue.type,
      address: venue.address,
      description: venue.description ?? '',
      pricePerHour: String(venue.pricePerHour),
      imageUrl: venue.imageUrl ?? '',
      amenities: venue.amenities.join(', '),
      isActive: venue.isActive,
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = venueFormSchema.safeParse({
      ...form,
      pricePerHour: form.pricePerHour === '' ? Number.NaN : Number(form.pricePerHour),
    });
    if (!parsed.success) {
      setFieldErrors(zodToFieldErrors(parsed.error));
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        name: parsed.data.name,
        type: parsed.data.type,
        address: parsed.data.address,
        description: parsed.data.description || undefined,
        pricePerHour: parsed.data.pricePerHour,
        imageUrl: parsed.data.imageUrl || undefined,
        amenities: parsed.data.amenities
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        isActive: parsed.data.isActive,
      };
      if (editing) {
        await venuesApi.update(editing.id, {
          ...payload,
          description: payload.description ?? null,
          imageUrl: payload.imageUrl ?? null,
        });
        onNotify(`Площадка «${payload.name}» обновлена`);
      } else {
        await venuesApi.create(payload);
        onNotify(`Площадка «${payload.name}» создана`);
      }
      setModalOpen(false);
      await load();
    } catch (saveError) {
      onError(getErrorMessage(saveError, 'Не удалось сохранить площадку'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) {
      return;
    }
    try {
      await venuesApi.remove(deleting.id);
      onNotify(`Площадка «${deleting.name}» удалена`);
      setDeleting(null);
      await load();
    } catch (deleteError) {
      onError(getErrorMessage(deleteError, 'Не удалось удалить площадку'));
      setDeleting(null);
    }
  };

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Площадки ({venues.length})</h2>
        <button type="button" className="button button--primary" onClick={openCreate}>
          + Добавить площадку
        </button>
      </div>

      {loading ? (
        <Spinner label="Загружаем площадки…" />
      ) : (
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
                <th />
              </tr>
            </thead>
            <tbody>
              {venues.map((venue) => (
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
                      onClick={() => openEdit(venue)}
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
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Редактирование площадки' : 'Новая площадка'}
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setModalOpen(false)}>
              Отмена
            </button>
            <button type="submit" form="venue-form" className="button button--primary" disabled={saving}>
              {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
          </>
        }
      >
        <form id="venue-form" className="form" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Название *</span>
              <input
                className={`input ${fieldErrors.name ? 'input--error' : ''}`}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
              {fieldErrors.name && <span className="field__error">{fieldErrors.name}</span>}
            </label>
            <label className="field">
              <span className="field__label">Вид спорта *</span>
              <select
                className="input"
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value as VenueType })}
              >
                {VENUE_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {VENUE_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Адрес *</span>
              <input
                className={`input ${fieldErrors.address ? 'input--error' : ''}`}
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
              {fieldErrors.address && <span className="field__error">{fieldErrors.address}</span>}
            </label>
            <label className="field">
              <span className="field__label">Цена за час, BYN *</span>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`input ${fieldErrors.pricePerHour ? 'input--error' : ''}`}
                value={form.pricePerHour}
                onChange={(event) => setForm({ ...form, pricePerHour: event.target.value })}
              />
              {fieldErrors.pricePerHour && (
                <span className="field__error">{fieldErrors.pricePerHour}</span>
              )}
            </label>
          </div>
          <label className="field">
            <span className="field__label">Описание</span>
            <textarea
              className={`input textarea ${fieldErrors.description ? 'input--error' : ''}`}
              rows={3}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
            {fieldErrors.description && <span className="field__error">{fieldErrors.description}</span>}
          </label>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Ссылка на изображение</span>
              <input
                className={`input ${fieldErrors.imageUrl ? 'input--error' : ''}`}
                placeholder="/images/... или https://..."
                value={form.imageUrl}
                onChange={(event) => setForm({ ...form, imageUrl: event.target.value })}
              />
              {fieldErrors.imageUrl && <span className="field__error">{fieldErrors.imageUrl}</span>}
            </label>
            <label className="field">
              <span className="field__label">Удобства (через запятую)</span>
              <input
                className="input"
                placeholder="Раздевалки, Душ, Освещение"
                value={form.amenities}
                onChange={(event) => setForm({ ...form, amenities: event.target.value })}
              />
            </label>
          </div>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
            />
            <span>Площадка активна и отображается в каталоге</span>
          </label>
        </form>
      </Modal>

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

function SlotsAdmin({ onNotify, onError }: AdminSectionProps) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueFilter, setVenueFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<SlotStatus | ''>('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [singleOpen, setSingleOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [slotForm, setSlotForm] = useState(EMPTY_SLOT_FORM);
  const [bulkForm, setBulkForm] = useState<BulkCreateSlotsRequest>(EMPTY_BULK_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadVenues = useCallback(async () => {
    try {
      const result = await venuesApi.list({ limit: 100, includeInactive: true, sort: 'name_asc' });
      setVenues(result.items);
      if (result.items.length > 0) {
        setSlotForm((previous) => ({ ...previous, venueId: previous.venueId || result.items[0].id }));
        setBulkForm((previous) => ({ ...previous, venueId: previous.venueId || result.items[0].id }));
      }
    } catch {
      // Список площадок нужен только для выпадающих списков.
    }
  }, []);

  const loadSlots = useCallback(async () => {
    setLoading(true);
    try {
      const result = await slotsApi.list({
        limit: 100,
        venueId: venueFilter || undefined,
        date: dateFilter || undefined,
        status: statusFilter || undefined,
        sort: 'start_asc',
      });
      setSlots(result.items);
      setTotal(result.pagination.total);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить слоты'));
    } finally {
      setLoading(false);
    }
  }, [venueFilter, dateFilter, statusFilter, onError]);

  useEffect(() => {
    void loadVenues();
  }, [loadVenues]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  const openSingle = () => {
    setFormError('');
    setSlotForm((previous) => ({
      ...previous,
      venueId: previous.venueId || venues[0]?.id || '',
    }));
    setSingleOpen(true);
  };

  const openBulk = () => {
    setFormError('');
    setBulkForm((previous) => ({
      ...previous,
      venueId: previous.venueId || venues[0]?.id || '',
    }));
    setBulkOpen(true);
  };

  const submitSingle = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!slotForm.venueId) {
      setFormError('Выберите площадку');
      return;
    }
    if (slotForm.startTime >= slotForm.endTime) {
      setFormError('Время окончания должно быть позже времени начала');
      return;
    }
    setSaving(true);
    try {
      await slotsApi.create({
        venueId: slotForm.venueId,
        startTime: combineDateAndTimeToIso(slotForm.date, slotForm.startTime),
        endTime: combineDateAndTimeToIso(slotForm.date, slotForm.endTime),
        status: slotForm.status,
      });
      onNotify('Слот создан');
      setSingleOpen(false);
      await loadSlots();
    } catch (createError) {
      setFormError(getErrorMessage(createError, 'Не удалось создать слот'));
    } finally {
      setSaving(false);
    }
  };

  const submitBulk = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!bulkForm.venueId) {
      setFormError('Выберите площадку');
      return;
    }
    if (bulkForm.dateFrom > bulkForm.dateTo) {
      setFormError('Дата начала периода не может быть позже даты окончания');
      return;
    }
    if (bulkForm.dailyStart >= bulkForm.dailyEnd) {
      setFormError('Время окончания дня должно быть позже времени начала');
      return;
    }
    setSaving(true);
    try {
      const result = await slotsApi.bulkCreate(bulkForm);
      onNotify(`Создано слотов: ${result.created}, пропущено: ${result.skipped}`);
      setBulkOpen(false);
      await loadSlots();
    } catch (bulkError) {
      setFormError(getErrorMessage(bulkError, 'Не удалось создать слоты'));
    } finally {
      setSaving(false);
    }
  };

  const toggleBlock = async (slot: Slot) => {
    try {
      await slotsApi.update(slot.id, {
        status: slot.status === 'BLOCKED' ? 'AVAILABLE' : 'BLOCKED',
      });
      onNotify(slot.status === 'BLOCKED' ? 'Слот разблокирован' : 'Слот заблокирован');
      await loadSlots();
    } catch (updateError) {
      onError(getErrorMessage(updateError, 'Не удалось изменить слот'));
    }
  };

  const removeSlot = async (slot: Slot) => {
    try {
      await slotsApi.remove(slot.id);
      onNotify('Слот удалён');
      await loadSlots();
    } catch (deleteError) {
      onError(getErrorMessage(deleteError, 'Не удалось удалить слот'));
    }
  };

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Расписание ({total})</h2>
        <div className="admin-section__buttons">
          <button type="button" className="button button--soft" onClick={openBulk}>
            Массовое создание
          </button>
          <button type="button" className="button button--primary" onClick={openSingle}>
            + Добавить слот
          </button>
        </div>
      </div>

      <div className="toolbar toolbar--wrap">
        <label className="field field--inline">
          <span className="field__label">Площадка</span>
          <select
            className="input"
            value={venueFilter}
            onChange={(event) => setVenueFilter(event.target.value)}
          >
            <option value="">Все площадки</option>
            {venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--inline">
          <span className="field__label">Дата</span>
          <input
            type="date"
            className="input"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
          />
        </label>
        <label className="field field--inline">
          <span className="field__label">Статус</span>
          <select
            className="input"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as SlotStatus | '')}
          >
            <option value="">Все</option>
            <option value="AVAILABLE">Свободен</option>
            <option value="BOOKED">Забронирован</option>
            <option value="BLOCKED">Заблокирован</option>
          </select>
        </label>
      </div>

      {loading ? (
        <Spinner label="Загружаем слоты…" />
      ) : slots.length === 0 ? (
        <div className="empty-state">
          <h3>Слоты не найдены</h3>
          <p>Измените фильтры или добавьте новые слоты.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Время</th>
                <th>Площадка</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.id}>
                  <td>{formatDate(slot.startTime)}</td>
                  <td>
                    {formatTime(slot.startTime)} — {formatTime(slot.endTime)}
                  </td>
                  <td>{slot.venue.name}</td>
                  <td>
                    <span className={`badge badge--slot-${slot.status.toLowerCase()}`}>
                      {SLOT_STATUS_LABELS[slot.status]}
                    </span>
                  </td>
                  <td className="table__actions">
                    {slot.status !== 'BOOKED' && (
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        onClick={() => void toggleBlock(slot)}
                      >
                        {slot.status === 'BLOCKED' ? 'Разблокировать' : 'Заблокировать'}
                      </button>
                    )}
                    {slot.status !== 'BOOKED' && (
                      <button
                        type="button"
                        className="button button--danger-outline button--sm"
                        onClick={() => void removeSlot(slot)}
                      >
                        Удалить
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={singleOpen}
        title="Новый слот"
        onClose={() => setSingleOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setSingleOpen(false)}>
              Отмена
            </button>
            <button type="submit" form="slot-form" className="button button--primary" disabled={saving}>
              {saving ? 'Создание…' : 'Создать'}
            </button>
          </>
        }
      >
        <form id="slot-form" className="form" onSubmit={submitSingle} noValidate>
          {formError && <div className="alert alert--error">{formError}</div>}
          <label className="field">
            <span className="field__label">Площадка</span>
            <select
              className="input"
              value={slotForm.venueId}
              onChange={(event) => setSlotForm({ ...slotForm, venueId: event.target.value })}
            >
              <option value="">Выберите площадку</option>
              {venues.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name}
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid form-grid--3">
            <label className="field">
              <span className="field__label">Дата</span>
              <input
                type="date"
                className="input"
                value={slotForm.date}
                onChange={(event) => setSlotForm({ ...slotForm, date: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Начало</span>
              <input
                type="time"
                className="input"
                value={slotForm.startTime}
                onChange={(event) => setSlotForm({ ...slotForm, startTime: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Окончание</span>
              <input
                type="time"
                className="input"
                value={slotForm.endTime}
                onChange={(event) => setSlotForm({ ...slotForm, endTime: event.target.value })}
              />
            </label>
          </div>
          <label className="field">
            <span className="field__label">Статус</span>
            <select
              className="input"
              value={slotForm.status}
              onChange={(event) =>
                setSlotForm({ ...slotForm, status: event.target.value as 'AVAILABLE' | 'BLOCKED' })
              }
            >
              <option value="AVAILABLE">Свободен</option>
              <option value="BLOCKED">Заблокирован</option>
            </select>
          </label>
        </form>
      </Modal>

      <Modal
        open={bulkOpen}
        title="Массовое создание слотов"
        onClose={() => setBulkOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setBulkOpen(false)}>
              Отмена
            </button>
            <button type="submit" form="bulk-form" className="button button--primary" disabled={saving}>
              {saving ? 'Создание…' : 'Создать слоты'}
            </button>
          </>
        }
      >
        <form id="bulk-form" className="form" onSubmit={submitBulk} noValidate>
          {formError && <div className="alert alert--error">{formError}</div>}
          <label className="field">
            <span className="field__label">Площадка</span>
            <select
              className="input"
              value={bulkForm.venueId}
              onChange={(event) => setBulkForm({ ...bulkForm, venueId: event.target.value })}
            >
              <option value="">Выберите площадку</option>
              {venues.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name}
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Дата с</span>
              <input
                type="date"
                className="input"
                value={bulkForm.dateFrom}
                onChange={(event) => setBulkForm({ ...bulkForm, dateFrom: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Дата по</span>
              <input
                type="date"
                className="input"
                value={bulkForm.dateTo}
                onChange={(event) => setBulkForm({ ...bulkForm, dateTo: event.target.value })}
              />
            </label>
          </div>
          <div className="form-grid form-grid--3">
            <label className="field">
              <span className="field__label">Начало дня</span>
              <input
                type="time"
                className="input"
                value={bulkForm.dailyStart}
                onChange={(event) => setBulkForm({ ...bulkForm, dailyStart: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Конец дня</span>
              <input
                type="time"
                className="input"
                value={bulkForm.dailyEnd}
                onChange={(event) => setBulkForm({ ...bulkForm, dailyEnd: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Длительность, мин</span>
              <input
                type="number"
                min={15}
                step={15}
                className="input"
                value={bulkForm.durationMinutes}
                onChange={(event) =>
                  setBulkForm({ ...bulkForm, durationMinutes: Number(event.target.value) })
                }
              />
            </label>
          </div>
          <p className="muted small">
            Слоты, пересекающиеся с существующими, а также слоты в прошлом будут пропущены.
            Максимальный период — 31 день.
          </p>
        </form>
      </Modal>
    </section>
  );
}

function BookingsAdmin({ onNotify, onError }: AdminSectionProps) {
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
                  <th />
                </tr>
              </thead>
              <tbody>
                {data?.items.map((booking) => (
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
                      {booking.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          className="button button--soft button--sm"
                          disabled={processingId === booking.id}
                          onClick={() => void changeStatus(booking, 'COMPLETED')}
                        >
                          Завершить
                        </button>
                      )}
                      {(booking.status === 'PENDING' || booking.status === 'CONFIRMED') &&
                        new Date(booking.slot.startTime).getTime() > Date.now() && (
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

function ReviewsAdmin({ onNotify, onError }: AdminSectionProps) {
  const [data, setData] = useState<ReviewListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await reviewsApi.list({ limit: 50, sort: 'newest' });
      setData(result);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить отзывы'));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (reviewId: string) => {
    setDeletingId(reviewId);
    try {
      await reviewsApi.remove(reviewId);
      onNotify('Отзыв удалён');
      await load();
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
      {loading ? (
        <Spinner label="Загружаем отзывы…" />
      ) : !data || data.items.length === 0 ? (
        <div className="empty-state">
          <h3>Отзывов пока нет</h3>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Автор</th>
                <th>Площадка</th>
                <th>Оценка</th>
                <th>Комментарий</th>
                <th>Дата</th>
                <th />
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
      )}
    </section>
  );
}

function SubscriptionsAdmin({ onError }: { onError: (text: string) => void }) {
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

  const totalDiscount = useMemo(
    () => data?.items.reduce((sum, item) => sum + (item.isActive ? item.discount : 0), 0) ?? 0,
    [data]
  );

  return (
    <section className="admin-section">
      <div className="admin-section__header">
        <h2>Абонементы пользователей</h2>
        {data && <span className="muted">Суммарная скидка активных на странице: {totalDiscount} %</span>}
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
