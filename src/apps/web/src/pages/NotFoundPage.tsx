import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="container page-section">
      <div className="empty-state empty-state--large">
        <span className="empty-state__code">404</span>
        <h1>Страница не найдена</h1>
        <p>Возможно, ссылка устарела или адрес введён с опечаткой.</p>
        <Link to="/" className="button button--primary">
          Вернуться к площадкам
        </Link>
      </div>
    </div>
  );
}
