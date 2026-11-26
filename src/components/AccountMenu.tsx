import { useEffect, useRef, useState } from 'react';
import { Check, Globe, Monitor, Moon, Sun, User } from 'lucide-react';
import { SUPPORTED_LANGUAGES, useT } from '../i18n';
import { useSettings, type ThemeMode } from '../store/settings';
import { cx } from '../utils/format';
import './AccountMenu.css';

/** User avatar badge (silhouette inside gradient circle). */
export function Avatar({ size = 32 }: { size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      <User size={Math.round(size * 0.54)} strokeWidth={2.2} />
    </span>
  );
}

interface Props {
  placement?: 'up' | 'down';
  /** "full": avatar + label row (sidebar). "avatar": icon button only. */
  variant?: 'full' | 'avatar';
  size?: number;
}

export function AccountMenu({ placement = 'down', variant = 'full', size }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const theme = useSettings((s) => s.theme);
  const setTheme = useSettings((s) => s.setTheme);
  const language = useSettings((s) => s.language);
  const setLanguage = useSettings((s) => s.setLanguage);
  const t = useT();

  const options: { mode: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { mode: 'auto', label: t.themeAuto, Icon: Monitor },
    { mode: 'light', label: t.themeLight, Icon: Sun },
    { mode: 'dark', label: t.themeDark, Icon: Moon },
  ];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="account" ref={ref}>
      <button
        className={cx('account__trigger', variant === 'avatar' && 'account__trigger--avatar')}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.account}
      >
        <Avatar size={size ?? (variant === 'avatar' ? 30 : 26)} />
        {variant === 'full' && <span className="account__name">{t.account}</span>}
      </button>

      {open && (
        <div className={cx('account__menu', `account__menu--${placement}`)} role="menu">
          <div className="account__header">
            <Avatar size={40} />
            <div>
              <div className="account__title">{t.profile}</div>
              <div className="account__sub">{t.openSourceNote}</div>
            </div>
          </div>
          <div className="account__label">{t.appearance}</div>
          {options.map(({ mode, label, Icon }) => (
            <button
              key={mode}
              role="menuitemradio"
              aria-checked={theme === mode}
              className="account__option"
              onClick={() => setTheme(mode)}
            >
              <Icon size={16} />
              <span>{label}</span>
              {theme === mode && <Check size={16} className="account__check" />}
            </button>
          ))}

          <div className="account__divider" />
          <div className="account__label">{t.language}</div>
          <div className="account__langs">
            <button
              role="menuitemradio"
              aria-checked={language === 'auto'}
              className="account__option"
              onClick={() => setLanguage('auto')}
            >
              <Globe size={15} />
              <span>{t.languageAuto}</span>
              {language === 'auto' && <Check size={15} className="account__check" />}
            </button>
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                role="menuitemradio"
                aria-checked={language === lang.code}
                className="account__option"
                onClick={() => setLanguage(lang.code)}
              >
                <span className="account__lang-code">{lang.code.toUpperCase()}</span>
                <span>{lang.nativeName}</span>
                {language === lang.code && <Check size={15} className="account__check" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
