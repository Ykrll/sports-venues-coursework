import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../hooks/useWebSocket';

function LogoIcon() {
  return (
    <svg viewBox="0 0 40 40" className="logo__mark" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <circle cx="20" cy="20" r="11" fill="none" stroke="#fff" strokeWidth="2.2" />
      <path d="M20 9v22M9 20h22" stroke="#fff" strokeWidth="2.2" />
      <circle cx="20" cy="20" r="3.2" fill="#fff" />
    </svg>
  );
}

export function Layout() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  const { connected, lastEvent } = useRealtime();

  useEffect(() => {
    if (mainRef.current) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.pathname]);

  useEffect(() => {
    if (lastEvent && lastEvent.event !== 'connected') {
      // Событие доступно в консоли для отладки; UI обновляется на страницах.
      console.debug('[realtime]', lastEvent.event, lastEvent.payload);
    }
  }, [lastEvent]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `nav__link ${isActive ? 'nav__link--active' : ''}`;

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className="logo">
            <LogoIcon />
            <span className="logo__text">
              <strong>Играем?</strong>
              <small>спортплощадки города</small>
            </span>
          </Link>

          <nav className="nav" aria-label="Основная навигация">
            <NavLink to="/" end className={linkClass}>
              Площадки
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/bookings" className={linkClass}>
                Мои брони
              </NavLink>
            )}
            {isAuthenticated && (
              <NavLink to="/subscriptions" className={linkClass}>
                Абонементы
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                Администрирование
              </NavLink>
            )}
          </nav>

          <div className="site-header__actions">
            <span
              className={`realtime-dot ${connected ? 'realtime-dot--online' : ''}`}
              title={connected ? 'Онлайн-обновления подключены' : 'Онлайн-обновления недоступны'}
            >
              <span className="realtime-dot__dot" />
              <span className="realtime-dot__label">{connected ? 'Live' : 'Offline'}</span>
            </span>

            {isAuthenticated && user ? (
              <div className="user-menu">
                <Link to="/profile" className="user-menu__profile" title="Профиль">
                  <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                  <span className="user-menu__name">{user.name}</span>
                </Link>
                <button type="button" className="button button--ghost button--sm" onClick={handleLogout}>
                  Выйти
                </button>
              </div>
            ) : (
              <div className="auth-links">
                <Link to="/login" className="button button--ghost button--sm">
                  Войти
                </Link>
                <Link to="/register" className="button button--primary button--sm">
                  Регистрация
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="site-main" ref={mainRef}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <div>
            <strong>Спортплощадки «Играем?»</strong>
            <p>Сервис бронирования спортивных площадок и управления расписанием.</p>
          </div>
          <div className="site-footer__meta">
            <span>Курсовая работа · вариант 23</span>
            <span>Ярмак К. А., группа АС-65</span>
            <a href="/api-docs" target="_blank" rel="noreferrer">
              API-документация (Swagger)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
