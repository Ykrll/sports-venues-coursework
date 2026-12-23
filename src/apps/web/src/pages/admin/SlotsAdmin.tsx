import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { slotsApi, venuesApi } from '../../api/services';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { Spinner } from '../../components/Spinner';
import type { BulkCreateSlotsRequest, Slot, SlotStatus, Venue } from '../../types/api.types';
import {
  addUtcDays,
  combineDateAndTimeToIso,
  formatDate,
  formatDateInput,
  formatTime,
  formatTimeInput,
  getTodayVenue,
} from '../../utils/date';
import { getErrorMessage } from '../../utils/errors';
import { SLOT_STATUS_LABELS } from '../../utils/labels';
import type { AdminSectionProps } from './types';

const PAGE_SIZE = 10;

function createEmptySlotForm() {
  return {
    venueId: '',
    date: formatDateInput(addUtcDays(getTodayVenue(), 1)),
    startTime: '10:00',
    endTime: '11:00',
    status: 'AVAILABLE' as 'AVAILABLE' | 'BLOCKED',
  };
}

function createEmptyBulkForm(): BulkCreateSlotsRequest {
  const today = getTodayVenue();
  return {
    venueId: '',
    dateFrom: formatDateInput(addUtcDays(today, 1)),
    dateTo: formatDateInput(addUtcDays(today, 7)),
    dailyStart: '08:00',
    dailyEnd: '22:00',
    durationMinutes: 60,
  };
}

interface EditSlotFormState {
  date: string;
  startTime: string;
  endTime: string;
  status: 'AVAILABLE' | 'BLOCKED';
}

export function SlotsAdmin({ onNotify, onError }: AdminSectionProps) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueFilter, setVenueFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<SlotStatus | ''>('');
  const [page, setPage] = useState(1);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [singleOpen, setSingleOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editing, setEditing] = useState<Slot | null>(null);
  const [slotForm, setSlotForm] = useState(createEmptySlotForm);
  const [bulkForm, setBulkForm] = useState<BulkCreateSlotsRequest>(createEmptyBulkForm);
  const [editForm, setEditForm] = useState<EditSlotFormState>({
    date: '',
    startTime: '',
    endTime: '',
    status: 'AVAILABLE',
  });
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
        page,
        limit: PAGE_SIZE,
        venueId: venueFilter || undefined,
        date: dateFilter || undefined,
        // По умолчанию показываем расписание с сегодняшнего дня площадки.
        dateFrom: dateFilter ? undefined : formatDateInput(getTodayVenue()),
        status: statusFilter || undefined,
        sort: 'start_asc',
      });
      setSlots(result.items);
      setTotal(result.pagination.total);
      setTotalPages(result.pagination.totalPages);
    } catch (loadError) {
      onError(getErrorMessage(loadError, 'Не удалось загрузить слоты'));
    } finally {
      setLoading(false);
    }
  }, [page, venueFilter, dateFilter, statusFilter, onError]);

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

  const openEdit = (slot: Slot) => {
    setFormError('');
    setEditForm({
      date: formatDateInput(slot.startTime),
      startTime: formatTimeInput(slot.startTime),
      endTime: formatTimeInput(slot.endTime),
      status: slot.status === 'BLOCKED' ? 'BLOCKED' : 'AVAILABLE',
    });
    setEditing(slot);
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

  const submitEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) {
      return;
    }
    setFormError('');
    if (editForm.startTime >= editForm.endTime) {
      setFormError('Время окончания должно быть позже времени начала');
      return;
    }
    setSaving(true);
    try {
      await slotsApi.update(editing.id, {
        startTime: combineDateAndTimeToIso(editForm.date, editForm.startTime),
        endTime: combineDateAndTimeToIso(editForm.date, editForm.endTime),
        status: editForm.status,
      });
      onNotify('Слот обновлён');
      setEditing(null);
      await loadSlots();
    } catch (updateError) {
      setFormError(getErrorMessage(updateError, 'Не удалось изменить слот'));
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
      if (slots.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await loadSlots();
      }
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
            onChange={(event) => {
              setVenueFilter(event.target.value);
              setPage(1);
            }}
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
            onChange={(event) => {
              setDateFilter(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="field field--inline">
          <span className="field__label">Статус</span>
          <select
            className="input"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as SlotStatus | '');
              setPage(1);
            }}
          >
            <option value="">Все</option>
            <option value="AVAILABLE">Свободен</option>
            <option value="BOOKED">Забронирован</option>
            <option value="BLOCKED">Заблокирован</option>
          </select>
        </label>
      </div>

      {loading && slots.length === 0 ? (
        <Spinner label="Загружаем слоты…" />
      ) : slots.length === 0 && !loading ? (
        <div className="empty-state">
          <h3>Слоты не найдены</h3>
          <p>Измените фильтры или добавьте новые слоты.</p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Время</th>
                  <th>Площадка</th>
                  <th>Статус</th>
                  <th>
                    <span className="sr-only">Действия</span>
                  </th>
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
                        <>
                          <button
                            type="button"
                            className="button button--ghost button--sm"
                            onClick={() => openEdit(slot)}
                          >
                            Изменить
                          </button>
                          <button
                            type="button"
                            className="button button--ghost button--sm"
                            onClick={() => void toggleBlock(slot)}
                          >
                            {slot.status === 'BLOCKED' ? 'Разблокировать' : 'Заблокировать'}
                          </button>
                          <button
                            type="button"
                            className="button button--danger-outline button--sm"
                            onClick={() => void removeSlot(slot)}
                          >
                            Удалить
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={PAGE_SIZE}
            onChange={setPage}
          />
        </>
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
        open={Boolean(editing)}
        title="Редактирование слота"
        onClose={() => setEditing(null)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setEditing(null)}>
              Отмена
            </button>
            <button type="submit" form="slot-edit-form" className="button button--primary" disabled={saving}>
              {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
          </>
        }
      >
        <form id="slot-edit-form" className="form" onSubmit={submitEdit} noValidate>
          {formError && <div className="alert alert--error">{formError}</div>}
          <p className="muted small">
            Площадка: <strong>{editing?.venue.name}</strong>
          </p>
          <div className="form-grid form-grid--3">
            <label className="field">
              <span className="field__label">Дата</span>
              <input
                type="date"
                className="input"
                value={editForm.date}
                onChange={(event) => setEditForm({ ...editForm, date: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Начало</span>
              <input
                type="time"
                className="input"
                value={editForm.startTime}
                onChange={(event) => setEditForm({ ...editForm, startTime: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field__label">Окончание</span>
              <input
                type="time"
                className="input"
                value={editForm.endTime}
                onChange={(event) => setEditForm({ ...editForm, endTime: event.target.value })}
              />
            </label>
          </div>
          <label className="field">
            <span className="field__label">Статус</span>
            <select
              className="input"
              value={editForm.status}
              onChange={(event) =>
                setEditForm({ ...editForm, status: event.target.value as 'AVAILABLE' | 'BLOCKED' })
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
