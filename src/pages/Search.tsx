import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { History, Loader2, Search, X, XCircle } from 'lucide-react';
import { categories } from '../data/mock';
import { registerAlbum, registerArtist, registerTrack, search } from '../data/catalog';
import { searchLiveMusic } from '../services/musicSearch';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useT } from '../i18n';
import { PageTitle } from '../components/PageHeader';
import { Shelf } from '../components/Shelf';
import { CategoryTile, MediaCard } from '../components/Cards';
import { TrackList } from '../components/TrackList';
import { Artwork } from '../components/Artwork';
import { usePlayer } from '../store/player';
import { fetchLyrics } from '../services/lyrics';
import { formatTime } from '../utils/format';
import type { Album, Artist, Track } from '../types';
import './pages.css';

function renderHighlightedSnippet(snippet: string, query: string) {
  const words = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (words.length === 0) return snippet;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = snippet.split(regex);
  return parts.map((part, i) =>
    i % 2 === 1 && part.length > 0 ? (
      <mark key={i} className="lyric-mark">
        {part}
      </mark>
    ) : (
      part
    )
  );
}


const RECENT_SEARCHES_KEY = 'opentune-recent-searches';

function loadRecentSearches(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 10) : [];
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]) {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, 10)));
  } catch {}
}

export function SearchPage() {
  const t = useT();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const q = params.get('q') ?? '';

  const [isLoading, setIsLoading] = useState(false);
  const [liveTracks, setLiveTracks] = useState<Track[]>([]);
  const [liveAlbums, setLiveAlbums] = useState<Album[]>([]);
  const [liveArtists, setLiveArtists] = useState<Artist[]>([]);
  const [lyricMatches, setLyricMatches] = useState<{ track: Track; snippet: string; time: number }[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  const addRecentSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 10);
      saveRecentSearches(next);
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      saveRecentSearches(next);
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    saveRecentSearches([]);
  };

  const localRes = search(q);

  useEffect(() => {
    if (!q.trim()) {
      setLiveTracks([]);
      setLiveAlbums([]);
      setLiveArtists([]);
      setLyricMatches([]);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setLiveTracks([]);
    setLiveAlbums([]);
    setLiveArtists([]);
    setLyricMatches([]);

    const timer = setTimeout(() => {
      searchLiveMusic(q).then(async (results) => {
        if (!active) return;
        setIsLoading(false);

        // Register live tracks and albums in the runtime catalog for immediate playback
        for (const tr of results.tracks) registerTrack(tr);
        for (const al of results.albums) registerAlbum(al);
        for (const ar of results.artists) registerArtist(ar);

        setLiveTracks(results.tracks);
        setLiveAlbums(results.albums);
        setLiveArtists(results.artists);
        if (results.tracks.length + results.albums.length + results.artists.length > 0) {
          addRecentSearch(q);
        }

        // Lyrics search (when query has at least 2 words)
        const qWords = q.trim().toLowerCase().split(/\s+/).filter((w) => w.length > 2);
        if (qWords.length >= 2) {
          const matches = (
            await Promise.all(
              results.tracks.slice(0, 6).map(async (tr) => {
                try {
                  const lyrics = await fetchLyrics(tr.title, tr.artistName, tr.duration);
                  if (!active || !lyrics) return null;
                  const found = lyrics.find((l) => {
                    const tLower = l.text.toLowerCase();
                    return qWords.every((w) => tLower.includes(w)) || tLower.includes(q.trim().toLowerCase());
                  });
                  return found ? { track: tr, snippet: found.text, time: found.time } : null;
                } catch {
                  return null;
                }
              }),
            )
          ).filter((m): m is { track: Track; snippet: string; time: number } => m !== null);
          if (active && matches.length > 0) {
            setLyricMatches(matches);
          }
        }
      });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q]);

  const setQ = (v: string) => navigate(v ? `/search?q=${encodeURIComponent(v)}` : '/search', { replace: true });

  // Merge local and live results with strict ID deduplication
  const seenTracks = new Set<string>();
  const allTracks = [...liveTracks, ...localRes.tracks].filter((t) => {
    if (seenTracks.has(t.id)) return false;
    seenTracks.add(t.id);
    return true;
  });

  const seenAlbums = new Set<string>();
  const allAlbums = [...liveAlbums, ...localRes.albums].filter((a) => {
    if (seenAlbums.has(a.id)) return false;
    seenAlbums.add(a.id);
    return true;
  });

  const seenArtists = new Set<string>();
  const allArtists = [...liveArtists, ...localRes.artists].filter((ar) => {
    if (seenArtists.has(ar.id)) return false;
    seenArtists.add(ar.id);
    return true;
  });
  const playlists = localRes.playlists;

  const playTracks = usePlayer((s) => s.playTracks);
  const seek = usePlayer((s) => s.seek);
  const setLyrics = usePlayer((s) => s.setLyrics);
  const setFullPlayer = usePlayer((s) => s.setFullPlayer);

  const total = allTracks.length + allAlbums.length + allArtists.length + playlists.length;
  const hasQuery = q.trim().length > 0;
  const qClean = q.trim().toLowerCase();

  // Show an artist as Top Result when the search query strongly matches them
  const artistMatch = allArtists.find(
    (a) => a.name.toLowerCase() === qClean || a.name.toLowerCase().startsWith(qClean)
  );

  let topItem:
    | { kind: 'artist'; data: Artist }
    | { kind: 'track'; data: Track }
    | { kind: 'album'; data: Album }
    | null = null;

  if (artistMatch) {
    topItem = { kind: 'artist', data: artistMatch };
  } else if (allTracks[0]) {
    topItem = { kind: 'track', data: allTracks[0] };
  } else if (allArtists[0]) {
    topItem = { kind: 'artist', data: allArtists[0] };
  } else if (allAlbums[0]) {
    topItem = { kind: 'album', data: allAlbums[0] };
  }

  return (
    <div className="page">
      <PageTitle title={t.search}>
        {isLoading && <Loader2 size={18} className="spin" style={{ color: 'var(--accent)' }} />}
      </PageTitle>

      {isMobile && (
        <div className="search-field">
          <Search size={17} />
          <input
            type="search"
            value={q}
            placeholder={t.searchPlaceholderMobile}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
          />
          {q && (
            <button onClick={() => setQ('')} aria-label={t.close}>
              <XCircle size={17} fill="currentColor" stroke="var(--bg)" />
            </button>
          )}
        </div>
      )}

      {!hasQuery && (
        <>
          {recentSearches.length > 0 && (
            <section className="section recent-searches">
              <div className="recent-head">
                <h2 className="section__title">{t.recentSearches}</h2>
                <button className="recent-clear" onClick={clearRecentSearches}>
                  {t.clearRecentSearches}
                </button>
              </div>
              <div className="recent-chips">
                {recentSearches.map((term) => (
                  <div key={term} className="recent-chip">
                    <button
                      type="button"
                      className="recent-chip__btn"
                      onClick={() => setQ(term)}
                    >
                      <History size={13} />
                      <span>{term}</span>
                    </button>
                    <button
                      type="button"
                      className="recent-chip__del"
                      onClick={() => removeRecentSearch(term)}
                      aria-label={t.delete}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="section">
            <h2 className="section__title">{t.browseCategories}</h2>
            <div className="grid grid--cats">
              {categories.map((c) => (
                <CategoryTile key={c.id} title={c.title} colors={c.colors} />
              ))}
            </div>
          </section>
        </>
      )}

      {hasQuery && !isLoading && total === 0 && (
        <div className="empty">{t.noResultsFor(q.trim())}</div>
      )}

      {hasQuery && total > 0 && (
        <>
          {topItem && (
            <section className="section">
              <h2 className="section__title">{t.topResults}</h2>
              {topItem.kind === 'artist' && (
                <Link to={`/artist/${topItem.data.id}`} className="top-result">
                  <Artwork art={topItem.data.artwork} round className="top-result__art" />
                  <div>
                    <div className="top-result__name">{topItem.data.name}</div>
                    <div className="top-result__type">{t.artists}{topItem.data.genre ? ` · ${topItem.data.genre}` : ''}</div>
                  </div>
                </Link>
              )}
              {topItem.kind === 'track' && (
                <div
                  className="top-result"
                  onClick={() => playTracks(allTracks, 0)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playTracks(allTracks, 0);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                >
                  <Artwork art={topItem.data.artwork} showText={false} className="top-result__art" />
                  <div>
                    <div className="top-result__name">{topItem.data.title}</div>
                    <div className="top-result__type">{t.songs} · {topItem.data.artistName}</div>
                  </div>
                </div>
              )}
              {topItem.kind === 'album' && (
                <Link to={`/album/${topItem.data.id}`} className="top-result">
                  <Artwork art={topItem.data.artwork} showText={false} className="top-result__art" />
                  <div>
                    <div className="top-result__name">{topItem.data.title}</div>
                    <div className="top-result__type">{t.albums} · {topItem.data.artistName}</div>
                  </div>
                </Link>
              )}
            </section>
          )}

          {allTracks.length > 0 && (
            <section className="shelf">
              <div className="shelf__head">
                <h2 className="shelf__title">{t.songs}</h2>
              </div>
              <TrackList tracks={allTracks.slice(0, 15)} variant="compact" />
            </section>
          )}

          {lyricMatches.length > 0 && (
            <section className="shelf">
              <div className="shelf__head">
                <h2 className="shelf__title">{t.lyrics}</h2>
              </div>
              <div className="lyric-results">
                {lyricMatches.map((m, idx) => (
                  <div
                    key={`${m.track.id}-lyric-${idx}`}
                    className="lyric-result-row"
                    onClick={() => {
                      playTracks([m.track], 0);
                      seek(m.time);
                      setLyrics(true);
                      setFullPlayer(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        playTracks([m.track], 0);
                        seek(m.time);
                        setLyrics(true);
                        setFullPlayer(true);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <Artwork art={m.track.artwork} showText={false} className="lyric-result-row__art" />
                    <div className="lyric-result-row__info">
                      <div className="lyric-result-row__title">{m.track.title}</div>
                      <div className="lyric-result-row__artist">{m.track.artistName}</div>
                      <div className="lyric-result-row__snippet">
                        “{renderHighlightedSnippet(m.snippet, q)}”
                      </div>
                    </div>
                    <div className="lyric-result-row__time">{formatTime(m.time)}</div>
                  </div>
                ))}
              </div>
            </section>
          )}


          {allAlbums.length > 0 && (
            <Shelf title={t.albums}>
              {allAlbums.map((a) => (
                <MediaCard key={a.id} item={{ kind: 'album', id: a.id }} />
              ))}
            </Shelf>
          )}

          {allArtists.length > 0 && (
            <Shelf title={t.artists} variant="round">
              {allArtists.map((a) => (
                <MediaCard key={a.id} item={{ kind: 'artist', id: a.id }} />
              ))}
            </Shelf>
          )}

          {playlists.length > 0 && (
            <Shelf title={t.playlists}>
              {playlists.map((p) => (
                <MediaCard key={p.id} item={{ kind: 'playlist', id: p.id }} />
              ))}
            </Shelf>
          )}
        </>
      )}
    </div>
  );
}
