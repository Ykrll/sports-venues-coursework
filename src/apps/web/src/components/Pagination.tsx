interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, limit, onChange }: PaginationProps) {
  if (totalPages <= 1) {
    return (
      <div className="pagination pagination--single">
        <span>
          Всего записей: <strong>{total}</strong>
        </span>
      </div>
    );
  }

  const pages: number[] = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let index = start; index <= end; index += 1) {
    pages.push(index);
  }

  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  return (
    <nav className="pagination" aria-label="Пагинация">
      <span className="pagination__summary">
        {from}–{to} из {total}
      </span>
      <div className="pagination__controls">
        <button
          type="button"
          className="button button--ghost button--sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          ← Назад
        </button>
        {start > 1 && (
          <>
            <button type="button" className="page-button" onClick={() => onChange(1)}>
              1
            </button>
            {start > 2 && <span className="pagination__ellipsis">…</span>}
          </>
        )}
        {pages.map((item) => (
          <button
            key={item}
            type="button"
            className={`page-button ${item === page ? 'page-button--active' : ''}`}
            aria-current={item === page ? 'page' : undefined}
            onClick={() => onChange(item)}
          >
            {item}
          </button>
        ))}
        {end < totalPages && (
          <>
            {end < totalPages - 1 && <span className="pagination__ellipsis">…</span>}
            <button type="button" className="page-button" onClick={() => onChange(totalPages)}>
              {totalPages}
            </button>
          </>
        )}
        <button
          type="button"
          className="button button--ghost button--sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Вперёд →
        </button>
      </div>
    </nav>
  );
}
