import { useEffect, useState } from 'react';
import { useSettings } from '../store/settings';
import { resolveLocale } from '../i18n';

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Phone layout: bottom tab bar + mini player. Above breakpoint: desktop sidebar. */
export const useIsMobile = () => useMediaQuery('(max-width: 760px)');

/** Apply active theme (data-theme="light|dark") and document language (<html lang="...">). */
export function useApplyTheme() {
  const theme = useSettings((s) => s.theme);
  const language = useSettings((s) => s.language);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const resolved = theme === 'auto' ? (prefersDark ? 'dark' : 'light') : theme;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolved === 'dark' ? '#1c1c1e' : '#ffffff');
  }, [resolved]);
  useEffect(() => {
    document.documentElement.lang = resolveLocale(language);
  }, [language]);
  return resolved;
}
