import { X, Keyboard } from 'lucide-react';
import { useShortcutsStore } from '../hooks/useKeyboardShortcuts';
import { useT } from '../i18n';
import './ShortcutsHelp.css';

interface ShortcutItem {
  keys: string[];
  description: string;
}

interface ShortcutSection {
  title: string;
  items: ShortcutItem[];
}

export function ShortcutsHelp() {
  const t = useT();
  const isOpen = useShortcutsStore((s) => s.isHelpOpen);
  const setOpen = useShortcutsStore((s) => s.setHelpOpen);
  const hudMessage = useShortcutsStore((s) => s.hudMessage);

  const sections: ShortcutSection[] = [
    {
      title: t.playbackSection,
      items: [
        { keys: ['Space'], description: t.shortcutsSpace },
        { keys: ['←', '→'], description: t.shortcutsArrows },
        { keys: ['↑', '↓'], description: t.shortcutsVolume },
        { keys: ['M'], description: t.shortcutsMute },
      ],
    },
    {
      title: t.audioSettings,
      items: [
        { keys: ['S'], description: t.shuffle },
        { keys: ['R'], description: t.repeat },
        { keys: ['K'], description: t.karaokeMode },
      ],
    },
    {
      title: t.shortcutsTitle,
      items: [
        { keys: ['L'], description: t.shortcutsLyrics },
        { keys: ['F'], description: t.shortcutsFullPlayer },
        { keys: ['Q'], description: t.shortcutsQueue },
        { keys: ['/', 'Ctrl', 'K'], description: t.shortcutsSearch },
        { keys: ['Esc'], description: t.shortcutsClose },
        { keys: ['?'], description: t.shortcutsHelp },
      ],
    },
  ];

  return (
    <>
      {hudMessage && (
        <div className="shortcuts-hud" role="status" aria-live="polite">
          <span>{hudMessage}</span>
        </div>
      )}

      {isOpen && (
        <div
          className="shortcuts-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
        >
          <div className="shortcuts-dialog">
            <div className="shortcuts-head">
              <div className="shortcuts-title" id="shortcuts-title">
                <Keyboard size={22} style={{ color: 'var(--accent)' }} />
                <span>{t.shortcutsTitle}</span>
              </div>
              <button
                className="shortcuts-close"
                onClick={() => setOpen(false)}
                aria-label={t.close}
              >
                <X size={18} />
              </button>
            </div>

            <div className="shortcuts-content">
              {sections.map((sec, i) => (
                <div key={i} className="shortcuts-group">
                  <div className="shortcuts-group-title">{sec.title}</div>
                  <div className="shortcuts-list">
                    {sec.items.map((item, j) => (
                      <div key={j} className="shortcuts-row">
                        <span className="shortcuts-desc">{item.description}</span>
                        <div className="shortcuts-keys">
                          {item.keys.map((k, ki) =>
                            k === '+' ? (
                              <span key={ki} className="shortcuts-kbd-sep">+</span>
                            ) : (
                              <kbd key={ki} className="shortcuts-kbd">{k}</kbd>
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
