import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '../utils/format';
import { useT } from '../i18n';
import './Shelf.css';

interface Props {
  title?: string;
  subtitle?: string;
  href?: string;
  /** Larghezza colonne: editorial (card alte), media (quadrate), wide (16:9). */
  variant?: 'editorial' | 'media' | 'wide' | 'round';
  children: ReactNode;
}

/** Horizontal scrolling shelf with header and desktop navigation arrows. */
export function Shelf({ title, subtitle, href, variant = 'media', children }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };

  return (
    <section className="shelf">
      {title && (
        <div className="shelf__head">
          <h2 className="shelf__title">
            {href ? (
              <Link to={href}>
                {title} <ChevronRight size={20} strokeWidth={2.6} className="shelf__chev" />
              </Link>
            ) : (
              title
            )}
          </h2>
          {subtitle && <div className="shelf__subtitle">{subtitle}</div>}
        </div>
      )}
      <div className="shelf__wrap">
        <button className="shelf__arrow shelf__arrow--l" onClick={() => scroll(-1)} aria-label={t.previous}>
          <ChevronLeft size={22} />
        </button>
        <div ref={ref} className={cx('shelf__row', `shelf__row--${variant}`)}>
          {children}
        </div>
        <button className="shelf__arrow shelf__arrow--r" onClick={() => scroll(1)} aria-label={t.next}>
          <ChevronRight size={22} />
        </button>
      </div>
    </section>
  );
}
