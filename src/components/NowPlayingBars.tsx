import { cx } from '../utils/format';
import { useT } from '../i18n';
import './NowPlayingBars.css';

/** Animated equalizer bars indicating the currently playing track. */
export function NowPlayingBars({ playing }: { playing: boolean }) {
  const t = useT();
  return (
    <span className={cx('np-bars', playing && 'is-playing')} aria-label={playing ? t.hudPlay : t.hudPause}>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
