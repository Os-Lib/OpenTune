import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import './NameDialog.css';

interface NameDialogProps {
  isOpen: boolean;
  title: string;
  initialValue?: string;
  placeholder?: string;
  confirmText?: string;
  onConfirm: (val: string) => void;
  onCancel: () => void;
}

export function NameDialog({
  isOpen,
  title,
  initialValue = '',
  placeholder = '',
  confirmText,
  onConfirm,
  onCancel,
}: NameDialogProps) {
  const t = useT();
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
    }
  }, [isOpen, initialValue]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim()) {
      onConfirm(value.trim());
    }
  };

  return (
    <div
      className="namedlg-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="namedlg-title"
    >
      <div className="namedlg-box">
        <h3 className="namedlg-title" id="namedlg-title">
          {title}
        </h3>
        <form onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            type="text"
            className="namedlg-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            autoFocus
          />
          <div className="namedlg-actions">
            <button
              type="button"
              className="namedlg-btn namedlg-btn--cancel"
              onClick={onCancel}
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="namedlg-btn namedlg-btn--confirm"
              disabled={!value.trim()}
            >
              {confirmText || t.confirm}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
