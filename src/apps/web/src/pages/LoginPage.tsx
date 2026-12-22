import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/errors';
import { loginSchema, zodToFieldErrors, type FieldErrors } from '../utils/validation';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const demoAccounts = useMemo(
    () => [
      { label: 'Пользователь', email: 'user@sports-venues.com' },
      { label: 'Администратор', email: 'admin@sports-venues.com' },
    ],
    []
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError('');

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(zodToFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const user = await login(parsed.data.email, parsed.data.password);
      navigate(user.role === 'ADMIN' ? '/admin' : '/', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Не удалось выполнить вход'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('password123');
    setErrors({});
    setServerError('');
  };

  return (
    <div className="container page-section auth-page">
      <div className="auth-card">
        <div className="auth-card__header">
          <span className="eyebrow">Вход в личный кабинет</span>
          <h1>С возвращением!</h1>
          <p>Авторизуйтесь, чтобы бронировать площадки, управлять абонементами и оставлять отзывы.</p>
        </div>

        <form className="form" onSubmit={handleSubmit} noValidate>
          {serverError && <div className="alert alert--error">{serverError}</div>}

          <label className="field">
            <span className="field__label">Email</span>
            <input
              type="email"
              className={`input ${errors.email ? 'input--error' : ''}`}
              value={email}
              autoComplete="email"
              placeholder="name@example.com"
              onChange={(event) => setEmail(event.target.value)}
            />
            {errors.email && <span className="field__error">{errors.email}</span>}
          </label>

          <label className="field">
            <span className="field__label">Пароль</span>
            <input
              type="password"
              className={`input ${errors.password ? 'input--error' : ''}`}
              value={password}
              autoComplete="current-password"
              placeholder="Минимум 8 символов"
              onChange={(event) => setPassword(event.target.value)}
            />
            {errors.password && <span className="field__error">{errors.password}</span>}
          </label>

          <button type="submit" className="button button--primary button--block" disabled={submitting}>
            {submitting ? 'Вход…' : 'Войти'}
          </button>
        </form>

        <div className="demo-accounts">
          <span className="demo-accounts__title">Демо-доступы (пароль password123):</span>
          <div className="demo-accounts__buttons">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                className="button button--soft button--sm"
                onClick={() => fillDemo(account.email)}
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>

        <p className="auth-card__footer">
          Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
        </p>
      </div>

      <aside className="auth-aside">
        <h2>Почему «Играем?»</h2>
        <ul className="feature-list">
          <li>
            <strong>Онлайн-расписание.</strong> Свободные слоты обновляются в реальном времени.
          </li>
          <li>
            <strong>Прозрачная оплата.</strong> Цена и скидка по абонементу видны до подтверждения.
          </li>
          <li>
            <strong>Честная отмена.</strong> Возврат 100 % более чем за 24 часа до начала.
          </li>
          <li>
            <strong>Отзывы после игры.</strong> Оставляйте отзыв после завершённой брони.
          </li>
        </ul>
      </aside>
    </div>
  );
}
