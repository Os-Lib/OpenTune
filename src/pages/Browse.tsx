import { useEffect, useMemo, useState } from 'react';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useT, useLocale } from '../i18n';
import { useHistory } from '../store/history';
import { getDailyMixes } from '../services/mixes';
import type { Playlist, Track } from '../types';
import { usePlayer } from '../store/player';
import { Artwork } from '../components/Artwork';
import { PlayIcon } from '../components/Icons';
import {
  editorialPlaylists,
  homeEveryone,
  homeMadeForYou,
  homeRecentlyPlayed,
  homeTopPicks,
  newHero,
  newReleases,
  radioHero,
  radioStations,
  allArtists,
  allTracks,
} from '../data/catalog';
import { PageTitle } from '../components/PageHeader';
import { Shelf } from '../components/Shelf';
import { EditorialCard, MediaCard, WideCard } from '../components/Cards';
import { TrackList } from '../components/TrackList';
import './pages.css';

export function HomePage() {
  const t = useT();
  const locale = useLocale();
  const isMobile = useIsMobile();
  const plays = useHistory((s) => s.plays);
  const recentList = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const p of plays) {
      if (p?.track?.id && !seen.has(p.track.id)) {
        seen.add(p.track.id);
        list.push(p.track);
        if (list.length >= 10) break;
      }
    }
    return list;
  }, [plays]);
  const [dailyMixes, setDailyMixes] = useState<Playlist[]>([]);
  const playTracks = usePlayer((s) => s.playTracks);


  useEffect(() => {
    let active = true;
    getDailyMixes().then((m) => {
      if (active) setDailyMixes(m);
    });
    return () => {
      active = false;
    };
  }, [locale]);

  return (
    <div className="page">
      <PageTitle title={t.home} />

      {/* Recently played tracks from user listening history */}
      {recentList.length > 0 && (
        <Shelf title={t.recentlyPlayed}>
          {recentList.map((tr) => (
            <div
              key={tr.id}
              className="media-card"
              role="button"
              tabIndex={0}
              onClick={(e) => {
                if (!(e.target as HTMLElement).closest('button')) {
                  playTracks([tr]);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  playTracks([tr]);
                }
              }}
              style={{ cursor: 'pointer' }}
            >
              <div className="media-card__art">
                <Artwork art={tr.artwork} showText={false} />
                <div className="card-overlay">
                  <button
                    className="card-overlay__play"
                    onClick={(e) => {
                      e.stopPropagation();
                      playTracks([tr]);
                    }}
                    aria-label={`${t.play} ${tr.title}`}
                  >
                    <PlayIcon size={16} />
                  </button>
                </div>
              </div>
              <div className="media-card__title ellipsis">{tr.title}</div>
              <div className="media-card__sub ellipsis">{tr.artistName}</div>
            </div>
          ))}
        </Shelf>
      )}

      {/* Dynamically generated daily mixes */}
      {dailyMixes.length > 0 && (
        <Shelf title={t.madeForYou}>
          {dailyMixes.map((mix) => (
            <MediaCard key={mix.id} item={{ kind: 'playlist', id: mix.id }} />
          ))}
        </Shelf>
      )}

      <Shelf variant="editorial" title={isMobile ? t.topPicks : undefined}>
        {homeTopPicks.map((p, i) => (
          <EditorialCard key={i} pick={p} />
        ))}
      </Shelf>
      <Shelf title={t.recentlyAdded} href="/library/recent">
        {homeRecentlyPlayed.map((r) => (
          <MediaCard key={r.id} item={r} />
        ))}
      </Shelf>
      <Shelf title={t.madeForYou} href="/library/made-for-you">
        {homeMadeForYou.map((r) => (
          <MediaCard key={r.id} item={r} />
        ))}
      </Shelf>
      <Shelf title={t.everyonesTalking}>
        {homeEveryone.map((r) => (
          <MediaCard key={r.id} item={r} />
        ))}
      </Shelf>
      <Shelf title={t.artists} variant="round" href="/library/artists">
        {allArtists().map((a) => (
          <MediaCard key={a.id} item={{ kind: 'artist', id: a.id }} />
        ))}
      </Shelf>
    </div>
  );
}

export function NewPage() {
  const t = useT();
  const hot = allTracks().filter((tr) => tr.trackNumber === 1).slice(0, 8);
  return (
    <div className="page">
      <PageTitle title={t.new} />
      <Shelf variant="wide">
        {newHero.map((p, i) => (
          <WideCard key={i} pick={p} />
        ))}
      </Shelf>
      <Shelf title={t.newReleases}>
        {newReleases.map((r) => (
          <MediaCard key={r.id} item={r} />
        ))}
      </Shelf>
      <section className="shelf">
        <div className="shelf__head">
          <h2 className="shelf__title">{t.hotTracks}</h2>
        </div>
        <TrackList tracks={hot} variant="compact" />
      </section>
      <Shelf title={t.playlists}>
        {editorialPlaylists.map((r) => (
          <MediaCard key={r.id} item={r} />
        ))}
      </Shelf>
    </div>
  );
}

export function RadioPage() {
  const t = useT();
  return (
    <div className="page">
      <PageTitle title={t.radio} />
      <Shelf variant="wide">
        {radioHero.map((p, i) => (
          <WideCard key={i} pick={p} />
        ))}
      </Shelf>
      <Shelf title={t.stations}>
        {radioStations.map((r) => (
          <MediaCard key={r.id} item={r} />
        ))}
      </Shelf>
      <Shelf title={t.broadcastRadio}>
        {radioHero.map((p) => (
          <MediaCard key={p.ref.id} item={p.ref} />
        ))}
      </Shelf>
    </div>
  );
}
