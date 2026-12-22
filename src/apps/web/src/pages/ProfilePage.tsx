import { useEffect, useState, type FormEvent } from 'react';
import { authApi, subscriptionsApi } from '../api/services';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import type { Subscription } from '../types/api.types';
import { formatDate, formatPrice } from '../utils/date';
import { getErrorMessage, getValidationDetails } from '../utils/errors';
import { ROLE_LABELS } from '../utils/labels';
import { passwordSchema, profileSchema, zodToFieldErrors, type FieldErrors } from '../utils/validation';

export function ProfilePage() {
  const { user, updateUser } = useAuth();

  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [profileErrors, setProfileErrors] = useState<FieldErrors>({});
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordErrors, setPasswordErrors] = useState<FieldErrors>({});
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(true);

  useEffect(() => {
    if (user) {
      setProfile({ name: user.name, phone: user.phone ?? '' });
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    async function loadSubscription() {
      try {
        const result = await subscriptionsApi.my();
        if (!cancelled) {
          setSubscription(result.active);
        }
      } catch {
        // Игнорируем: блок абонемента необязателен.
      } finally {
        if (!cancelled) {
          setSubscriptionLoading(false);
        }
      }
    }
    void loadSubscription();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setProfileMessage('');
    setProfileError('');

    const parsed = profileSchema.safeParse(profile);
    if (!parsed.success) {
      setProfileErrors(zodToFieldErrors(parsed.error));
      return;
    }
    setProfileErrors({});
    setProfileSaving(true);
    try {
      const updated = await authApi.updateProfile({
        name: parsed.data.name,
        phone: parsed.data.phone.trim() === '' ? null : parsed.data.phone.trim(),
      });
      updateUser(updated);
      setProfileMessage('Профиль сохранён');
    } catch (error) {
      const details = getValidationDetails(error);
      if (details.length > 0) {
        const mapped: FieldErrors = {};
        for (const detail of details) {
          mapped[detail.field] = detail.message;
        }
        setProfileErrors(mapped);
      }
      setProfileError(getErrorMessage(error, 'Не удалось сохранить профиль'));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordMessage('');
    setPasswordError('');

    const parsed = passwordSchema.safeParse(passwords);
    if (!parsed.success) {
      setPasswordErrors(zodToFieldErrors(parsed.error));
      return;
    }
    setPasswordErrors({});
    setPasswordSaving(true);
    try {
      await authApi.changePassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordMessage('Пароль успешно изменён');
    } catch (error) {
      setPasswordError(getErrorMessage(error, 'Не удалось изменить пароль'));
    } finally {
      setPasswordSaving(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div className="container page-section">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Личный кабинет</span>
          <h1>Профиль</h1>
          <p>Управляйте контактными данными и безопасностью аккаунта.</p>
        </div>
      </div>

      <div className="profile-layout">
        <aside className="profile-summary card">
          <div className="profile-summary__avatar">{user.name.slice(0, 1).toUpperCase()}</div>
          <h2>{user.name}</h2>
          <span className="badge badge--teal">{ROLE_LABELS[user.role]}</span>
          <dl className="profile-details">
            <div>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Телефон</dt>
              <dd>{user.phone || 'Не указан'}</dd>
            </div>
            <div>
              <dt>Регистрация</dt>
              <dd>{formatDate(user.createdAt)}</dd>
            </div>
          </dl>

          <div className="profile-subscription">
            <h3>Абонемент</h3>
            {subscriptionLoading ? (
              <Spinner size="sm" label="Проверяем…" />
            ) : subscription ? (
              <>
                <p className="text-success">
                  Активен до {formatDate(subscription.validUntil)}
                </p>
                <p className="muted small">Скидка на бронирования: {subscription.discount} %</p>
              </>
            ) : (
              <p className="muted small">Активного абонемента нет. Оформите абонемент и получите скидку до 20 %.</p>
            )}
          </div>
        </aside>

        <div className="profile-forms">
          <section className="card">
            <h2>Контактные данные</h2>
            <form className="form" onSubmit={handleProfileSubmit} noValidate>
              {profileMessage && <div className="alert alert--success">{profileMessage}</div>}
              {profileError && <div className="alert alert--error">{profileError}</div>}
              <div className="form-grid">
                <label className="field">
                  <span className="field__label">Имя</span>
                  <input
                    type="text"
                    className={`input ${profileErrors.name ? 'input--error' : ''}`}
                    value={profile.name}
                    onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                  />
                  {profileErrors.name && <span className="field__error">{profileErrors.name}</span>}
                </label>
                <label className="field">
                  <span className="field__label">Телефон</span>
                  <input
                    type="tel"
                    className={`input ${profileErrors.phone ? 'input--error' : ''}`}
                    value={profile.phone}
                    placeholder="+375 (29) 000-00-00"
                    onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                  />
                  {profileErrors.phone && <span className="field__error">{profileErrors.phone}</span>}
                </label>
              </div>
              <div>
                <button type="submit" className="button button--primary" disabled={profileSaving}>
                  {profileSaving ? 'Сохранение…' : 'Сохранить изменения'}
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <h2>Смена пароля</h2>
            <form className="form" onSubmit={handlePasswordSubmit} noValidate>
              {passwordMessage && <div className="alert alert--success">{passwordMessage}</div>}
              {passwordError && <div className="alert alert--error">{passwordError}</div>}
              <label className="field">
                <span className="field__label">Текущий пароль</span>
                <input
                  type="password"
                  className={`input ${passwordErrors.currentPassword ? 'input--error' : ''}`}
                  value={passwords.currentPassword}
                  autoComplete="current-password"
                  onChange={(event) =>
                    setPasswords({ ...passwords, currentPassword: event.target.value })
                  }
                />
                {passwordErrors.currentPassword && (
                  <span className="field__error">{passwordErrors.currentPassword}</span>
                )}
              </label>
              <div className="form-grid">
                <label className="field">
                  <span className="field__label">Новый пароль</span>
                  <input
                    type="password"
                    className={`input ${passwordErrors.newPassword ? 'input--error' : ''}`}
                    value={passwords.newPassword}
                    autoComplete="new-password"
                    placeholder="Минимум 8 символов, буквы и цифры"
                    onChange={(event) =>
                      setPasswords({ ...passwords, newPassword: event.target.value })
                    }
                  />
                  {passwordErrors.newPassword && (
                    <span className="field__error">{passwordErrors.newPassword}</span>
                  )}
                </label>
                <label className="field">
                  <span className="field__label">Повторите новый пароль</span>
                  <input
                    type="password"
                    className={`input ${passwordErrors.confirmPassword ? 'input--error' : ''}`}
                    value={passwords.confirmPassword}
                    autoComplete="new-password"
                    onChange={(event) =>
                      setPasswords({ ...passwords, confirmPassword: event.target.value })
                    }
                  />
                  {passwordErrors.confirmPassword && (
                    <span className="field__error">{passwordErrors.confirmPassword}</span>
                  )}
                </label>
              </div>
              <div>
                <button type="submit" className="button button--primary" disabled={passwordSaving}>
                  {passwordSaving ? 'Изменение…' : 'Изменить пароль'}
                </button>
              </div>
            </form>
          </section>

          {subscription && (
            <section className="card card--soft">
              <h2>Текущий абонемент</h2>
              <p>
                Скидка <strong>{subscription.discount} %</strong> действует до{' '}
                <strong>{formatDate(subscription.validUntil)}</strong>.
              </p>
              <p className="muted small">
                Стоимость годового абонемента — {formatPrice(199)}. Скидка применяется автоматически
                при создании бронирования.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
