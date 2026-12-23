import { useId } from 'react';

interface StarRatingProps {
  value: number;
  size?: 'sm' | 'md' | 'lg';
  showValue?: boolean;
  count?: number;
}

export function StarRating({ value, size = 'md', showValue = true, count }: StarRatingProps) {
  const uniqueId = useId();
  const rounded = Math.round(value * 2) / 2;
  const stars = [1, 2, 3, 4, 5];

  return (
    <span className={`stars stars--${size}`}>
      <span className="stars__icons" role="img" aria-label={`Рейтинг ${value.toFixed(1)} из 5`}>
        {stars.map((star) => {
          const fill = rounded >= star ? 'full' : rounded >= star - 0.5 ? 'half' : 'empty';
          const gradientId = `${uniqueId}-half-${star}`;
          return (
            <svg key={star} viewBox="0 0 20 20" className={`star star--${fill}`} aria-hidden="true">
              {fill === 'half' && (
                <defs>
                  <linearGradient id={gradientId}>
                    <stop offset="50%" stopColor="currentColor" />
                    <stop offset="50%" stopColor="transparent" />
                  </linearGradient>
                </defs>
              )}
              <path
                d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8L10 1.6z"
                fill={fill === 'full' ? 'currentColor' : fill === 'half' ? `url(#${gradientId})` : 'none'}
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </svg>
          );
        })}
      </span>
      {showValue && <span className="stars__value">{value > 0 ? value.toFixed(1) : 'Нет оценок'}</span>}
      {typeof count === 'number' && <span className="stars__count">({count})</span>}
    </span>
  );
}
