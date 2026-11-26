import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { cx } from '../utils/format';
import './Slider.css';

interface Props {
  value: number; // 0..1
  onChange: (v: number) => void;
  /** Fired when dragging ends (useful for seeking). */
  onCommit?: (v: number) => void;
  variant?: 'default' | 'thin' | 'glass';
  showThumb?: boolean;
  label: string;
  className?: string;
}

/**
 * Custom range slider (seek bar / volume).
 * Variants: "thin" for desktop player bar, "glass" for the full-screen player.
 */
export function Slider({ value, onChange, onCommit, variant = 'default', showThumb = true, label, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [dragValue, setDragValue] = useState<number | null>(null);
  const shown = dragValue ?? value;

  const valueAt = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return value;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  };

  const releaseCapture = (e: PointerEvent) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}
  };

  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
    draggingRef.current = true;
    const v = valueAt(e.clientX);
    setDragValue(v);
    onChange(v);
  };
  const onMove = (e: PointerEvent) => {
    if (!draggingRef.current) return;
    const v = valueAt(e.clientX);
    setDragValue(v);
    onChange(v);
  };
  const onUp = (e: PointerEvent) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    releaseCapture(e);
    const v = valueAt(e.clientX);
    setDragValue(null);
    if (onCommit) {
      onCommit(v);
    } else {
      onChange(v);
    }
  };
  const onCancel = (e: PointerEvent) => {
    draggingRef.current = false;
    releaseCapture(e);
    setDragValue(null);
  };

  return (
    <div
      ref={ref}
      className={cx('slider', `slider--${variant}`, dragValue !== null && 'is-dragging', className)}
      style={{ '--v': shown } as CSSProperties}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown * 100)}
      tabIndex={0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          const next = Math.min(1, value + 0.05);
          onChange(next);
          onCommit?.(next);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          const next = Math.max(0, value - 0.05);
          onChange(next);
          onCommit?.(next);
        }
      }}
    >
      <div className="slider__track">
        <div className="slider__fill" />
      </div>
      {showThumb && <div className="slider__thumb" />}
    </div>
  );
}
