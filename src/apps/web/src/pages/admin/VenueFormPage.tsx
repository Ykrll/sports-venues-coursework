import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { venuesApi } from '../../api/services';
import { Spinner } from '../../components/Spinner';
import type { VenueType } from '../../types/api.types';
import { getErrorMessage } from '../../utils/errors';
import { VENUE_TYPE_LABELS, VENUE_TYPE_OPTIONS } from '../../utils/labels';
import { venueFormSchema, zodToFieldErrors, type FieldErrors } from '../../utils/validation';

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

export function VenueFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [form, setForm] = useState<VenueFormState>(EMPTY_VENUE_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');

  const load = useCallback(async () => {
    if (!id) {
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const venue = await venuesApi.getById(id, { includeInactive: true });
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
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Не удалось загрузить площадку'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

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
    setSaveError('');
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
      if (id) {
        await venuesApi.update(id, {
          ...payload,
          description: payload.description ?? null,
          imageUrl: payload.imageUrl ?? null,
        });
        navigate('/admin', {
          state: { adminMessage: `Площадка «${payload.name}» обновлена` },
        });
      } else {
        await venuesApi.create(payload);
        navigate('/admin', {
          state: { adminMessage: `Площадка «${payload.name}» создана` },
        });
      }
    } catch (error) {
      setSaveError(getErrorMessage(error, 'Не удалось сохранить площадку'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="container page-section">
        <Spinner label="Загружаем площадку…" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="container page-section">
        <div className="alert alert--error">
          {loadError}
          <button type="button" className="button button--ghost button--sm" onClick={() => void load()}>
            Повторить
          </button>
        </div>
        <Link to="/admin" className="button button--soft">
          К администрированию
        </Link>
      </div>
    );
  }

  return (
    <div className="container page-section">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Панель управления</span>
          <h1>{isEdit ? 'Редактирование площадки' : 'Новая площадка'}</h1>
          <p>Заполните основные сведения о площадке и её стоимости.</p>
        </div>
        <Link to="/admin" className="button button--ghost">
          ← К администрированию
        </Link>
      </div>

      <section className="card">
        {saveError && <div className="alert alert--error">{saveError}</div>}
        <form className="form" onSubmit={handleSubmit} noValidate>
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
          <div className="form-actions">
            <Link to="/admin" className="button button--ghost">
              Отмена
            </Link>
            <button type="submit" className="button button--primary" disabled={saving}>
              {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
