import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage, getValidationDetails } from '../utils/errors';
import { registerSchema, zodToFieldErrors, type FieldErrors } from '../utils/validation';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    if (errors[field]) {
      setErrors((previous) => ({ ...previous, [field]: '' }));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError('');

    const parsed = registerSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(zodToFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await register({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        phone: parsed.data.phone || undefined,
      });
      navigate('/', { replace: true });
    } catch (error) {
      const details = getValidationDetails(error);
      if (details.length > 0) {
        const mapped: FieldErrors = {};
        for (const detail of details) {
          if (detail.field && !mapped[detail.field]) {
            mapped[detail.field] = detail.message;
          }
        }
        setErrors(mapped);
      }
      setServerError(getErrorMessage(error, 'Не удалось зарегистрироваться'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page-section auth-page">
      <div className="auth-card auth-card--wide">
        <div className="auth-card__header">
          <span className="eyebrow">Создание аккаунта</span>
          <h1>Присоединяйтесь к игре</h1>
          <p>Зарегистрируйтесь, чтобы бронировать спортивные площадки онлайн.</p>
        </div>

        <form className="form" onSubmit={handleSubmit} noValidate>
          {serverError && <div className="alert alert--error">{serverError}</div>}

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Имя *</span>
              <input
                type="text"
                className={`input ${errors.name ? 'input--error' : ''}`}
                value={form.name}
                autoComplete="name"
                placeholder="Как к вам обращаться"
                onChange={(event) => updateField('name', event.target.value)}
              />
              {errors.name && <span className="field__error">{errors.name}</span>}
            </label>

            <label className="field">
              <span className="field__label">Телефон</span>
              <input
                type="tel"
                className={`input ${errors.phone ? 'input--error' : ''}`}
                value={form.phone}
                autoComplete="tel"
                placeholder="+375 (29) 000-00-00"
                onChange={(event) => updateField('phone', event.target.value)}
              />
              {errors.phone && <span className="field__error">{errors.phone}</span>}
            </label>
          </div>

          <label className="field">
            <span className="field__label">Email *</span>
            <input
              type="email"
              className={`input ${errors.email ? 'input--error' : ''}`}
              value={form.email}
              autoComplete="email"
              placeholder="name@example.com"
              onChange={(event) => updateField('email', event.target.value)}
            />
            {errors.email && <span className="field__error">{errors.email}</span>}
          </label>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Пароль *</span>
              <input
                type="password"
                className={`input ${errors.password ? 'input--error' : ''}`}
                value={form.password}
                autoComplete="new-password"
                placeholder="Минимум 8 символов, буквы и цифры"
                onChange={(event) => updateField('password', event.target.value)}
              />
              {errors.password && <span className="field__error">{errors.password}</span>}
            </label>

            <label className="field">
              <span className="field__label">Повторите пароль *</span>
              <input
                type="password"
                className={`input ${errors.confirmPassword ? 'input--error' : ''}`}
                value={form.confirmPassword}
                autoComplete="new-password"
                placeholder="Ещё раз"
                onChange={(event) => updateField('confirmPassword', event.target.value)}
              />
              {errors.confirmPassword && (
                <span className="field__error">{errors.confirmPassword}</span>
              )}
            </label>
          </div>

          <button type="submit" className="button button--primary button--block" disabled={submitting}>
            {submitting ? 'Создание аккаунта…' : 'Зарегистрироваться'}
          </button>
        </form>

        <p className="auth-card__footer">
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </p>
      </div>
    </div>
  );
}
