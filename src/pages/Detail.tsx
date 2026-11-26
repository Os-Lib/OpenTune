import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, Shuffle, Trash2, Pencil } from 'lucide-react';
import { useLibrary } from '../store/library';
import { NameDialog } from '../components/NameDialog';

import {
  albumTracks,
  artistAlbums,
  artistTopTracks,
  getAlbum,
  getArtist,
  getPlaylist,
  playlistTracks,
  allArtists,
  registerAlbum,
  registerArtist,
  registerTrack,
} from '../data/catalog';
import { fetchLiveAlbum, fetchLiveArtist } from '../services/musicSearch';
import { getDailyMixes } from '../services/mixes';
import type { Album, Artist, Playlist, Track } from '../types';
import { usePlayer } from '../store/player';
import { useT } from '../i18n';
import { formatTime, totalMinutes } from '../utils/format';
import { BackBar, CollectionHeader } from '../components/PageHeader';
import { TrackList } from '../components/TrackList';
import { Shelf } from '../components/Shelf';
import { MediaCard } from '../components/Cards';
import { Artwork, artBackground } from '../components/Artwork';
import { PlayIcon } from '../components/Icons';
import './pages.css';

function NotFound({ label }: { label?: string }) {
  const t = useT();
  const navigate = useNavigate();
  return (
    <div className="page" style={{ textAlign: 'center', padding: '60px 20px' }}>
      <p style={{ fontSize: 16, color: 'var(--text-2)', marginBottom: 20 }}>{label || t.notFound}</p>
      <button className="pill-btn" onClick={() => navigate('/library')}>
        {t.library}
      </button>
    </div>
  );
}

export function AlbumPage() {
  const t = useT();
  const { id = '' } = useParams();
  const localAlbum = getAlbum(id);
  const isLiveAlbumId = id.startsWith('itunes-album-') || id.startsWith('yt-album-');
  const [liveData, setLiveData] = useState<{ album: Album; tracks: Track[] } | null>(null);
  const [loading, setLoading] = useState(() => isLiveAlbumId && !(localAlbum && localAlbum.trackIds.length > 0));

  useEffect(() => {
    let active = true;

    if (localAlbum && localAlbum.trackIds.length > 0) {
      setLiveData({ album: localAlbum, tracks: albumTracks(localAlbum) });
      setLoading(false);
      return;
    }

    if (id.startsWith('itunes-album-') || id.startsWith('yt-album-')) {
      setLiveData(null);
      setLoading(true);
      fetchLiveAlbum(id).then((res) => {
        if (!active) return;
        setLoading(false);
        if (res) {
          registerAlbum(res.album);
          for (const tr of res.tracks) registerTrack(tr);
          setLiveData(res);
        }
      });
    } else {
      setLiveData(null);
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [id, localAlbum]);

  if (loading) {
    return (
      <div className="page">
        <div className="empty">{t.loading}</div>
      </div>
    );
  }

  const matchedLiveData = liveData?.album.id === id ? liveData : null;
  const currentAlbum = matchedLiveData?.album || localAlbum;
  const currentTracks = matchedLiveData?.tracks || (localAlbum ? albumTracks(localAlbum) : []);

  if (!currentAlbum) return <NotFound label={t.albumNotFound} />;

  const more = currentAlbum.artistId
    ? artistAlbums(currentAlbum.artistId).filter((a) => a.id !== currentAlbum.id)
    : [];

  return (
    <div className="page">
      <CollectionHeader
        artwork={currentAlbum.artwork}
        title={currentAlbum.title}
        subtitle={<Link to={`/artist/${currentAlbum.artistId}`}>{currentAlbum.artistName}</Link>}
        meta={`${currentAlbum.genre} · ${currentAlbum.year}`}
        description={currentAlbum.description}
        tracks={currentTracks}
      />
      <TrackList tracks={currentTracks} variant="album" />
      <div className="collection-foot">
        {t.songsCount(currentTracks.length)}, {t.minutes(totalMinutes(currentTracks.map((x) => x.duration)))}
        <br />℗ {currentAlbum.year} {currentAlbum.artistName}
      </div>
      {more.length > 0 && (
        <Shelf title={t.moreLikeThis}>
          {more.map((a) => (
            <MediaCard key={a.id} item={{ kind: 'album', id: a.id }} />
          ))}
        </Shelf>
      )}
    </div>
  );
}

export function PlaylistPage() {
  const t = useT();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const userPlaylists = useLibrary((s) => s.userPlaylists);
  const folders = useLibrary((s) => s.folders);
  const deletePlaylist = useLibrary((s) => s.deletePlaylist);
  const duplicatePlaylist = useLibrary((s) => s.duplicatePlaylist);
  const renamePlaylist = useLibrary((s) => s.renamePlaylist);
  const movePlaylistToFolder = useLibrary((s) => s.movePlaylistToFolder);

  const [renameOpen, setRenameOpen] = useState(false);
  const [hydratedMix, setHydratedMix] = useState<Playlist | null>(null);
  const isDailyMixId = id.startsWith('daily-mix-');

  const pl = userPlaylists.find((p) => p.id === id) || getPlaylist(id) || (hydratedMix?.id === id ? hydratedMix : undefined);
  const [mixLoading, setMixLoading] = useState(() => isDailyMixId && !pl);

  useEffect(() => {
    let active = true;
    if (isDailyMixId && !pl) {
      setMixLoading(true);
      getDailyMixes().then((mixes) => {
        if (!active) return;
        const found = mixes.find((m) => m.id === id) || null;
        setHydratedMix(found);
        setMixLoading(false);
      });
    } else {
      setMixLoading(false);
    }
    return () => {
      active = false;
    };
  }, [id, isDailyMixId, pl]);

  if (mixLoading) {
    return (
      <div className="page">
        <div className="empty">{t.loading}</div>
      </div>
    );
  }
  if (!pl) return <NotFound label={t.playlistNotFound} />;
  const tracks = playlistTracks(pl);
  const mins = totalMinutes(tracks.map((x) => x.duration));

  const currentFolder = folders.find((f) => f.playlistIds.includes(pl.id));

  const handleDelete = () => {
    if (window.confirm(`${t.delete} "${pl.title}"?`)) {
      deletePlaylist(pl.id);
      navigate('/library/playlists');
    }
  };

  return (
    <div className="page">
      <CollectionHeader
        artwork={pl.artwork}
        title={pl.title}
        subtitle={pl.curator}
        meta={pl.isUserPlaylist ? t.playlists : (pl.isStation ? t.radio : t.justUpdated)}
        description={pl.description}
        tracks={tracks}
      />
      {pl.isUserPlaylist && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, margin: '8px 0 20px' }}>
          <button
            className="pill-btn secondary"
            onClick={() => setRenameOpen(true)}
          >
            <Pencil size={15} /> {t.rename}
          </button>

          <button
            className="pill-btn secondary"
            onClick={() => {
              const dup = duplicatePlaylist(pl.id);
              if (dup) navigate(`/playlist/${dup.id}`);
            }}
          >
            <Copy size={15} /> {t.duplicate}
          </button>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{t.moveToFolder}:</span>
            <select
              value={currentFolder?.id || ''}
              onChange={(e) => {
                movePlaylistToFolder(pl.id, e.target.value || null);
              }}
              style={{
                background: 'var(--fill)',
                color: 'var(--text)',
                border: '1px solid var(--separator)',
                borderRadius: '18px',
                padding: '0 12px',
                height: '34px',
                fontSize: '13px',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="">{t.noFolder}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  📁 {f.name}
                </option>
              ))}
            </select>
          </div>

          <button
            className="pill-btn secondary"
            style={{ color: '#ff453a', borderColor: 'rgba(255, 69, 58, 0.3)' }}
            onClick={handleDelete}
          >
            <Trash2 size={15} /> {t.delete}
          </button>

          <NameDialog
            isOpen={renameOpen}
            title={t.renamePlaylistPrompt}
            initialValue={pl.title}
            confirmText={t.save}
            onConfirm={(val) => {
              renamePlaylist(pl.id, val);
              setRenameOpen(false);
            }}
            onCancel={() => setRenameOpen(false)}
          />
        </div>
      )}

      {tracks.length > 0 ? (
        <>
          <TrackList tracks={tracks} variant="playlist" showHeader playlistId={pl.id} />
          <div className="collection-foot">
            {t.songsCount(tracks.length)}, {t.minutes(mins)}
          </div>
        </>
      ) : (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-2)' }}>
          <p style={{ fontSize: 16, marginBottom: 16 }}>{t.emptyPlaylist}</p>
          <button className="pill-btn" onClick={() => navigate('/search')}>
            {t.search}
          </button>
        </div>
      )}
    </div>
  );
}

export function ArtistPage() {
  const t = useT();
  const { id = '' } = useParams();
  const localArtist = getArtist(id);
  const isLiveArtistId = id.startsWith('itunes-artist-') || id.startsWith('yt-artist-');
  const [liveArtistData, setLiveArtistData] = useState<{ artist: Artist; albums: Album[]; topTracks: Track[] } | null>(null);
  const [loading, setLoading] = useState(() => isLiveArtistId && !localArtist);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const playTracks = usePlayer((s) => s.playTracks);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [id, localArtist?.artwork?.image, liveArtistData?.artist?.artwork?.image]);

  useEffect(() => {
    let active = true;

    const cachedTracks = localArtist ? artistTopTracks(localArtist.id) : [];
    const cachedAlbums = localArtist ? artistAlbums(localArtist.id) : [];

    if (localArtist && (!isLiveArtistId || (cachedTracks.length > 0 && cachedAlbums.length > 0))) {
      setLiveArtistData({
        artist: localArtist,
        albums: cachedAlbums,
        topTracks: cachedTracks,
      });
      setLoading(false);
      return;
    }

    if (isLiveArtistId) {
      if (localArtist) {
        setLiveArtistData({ artist: localArtist, albums: cachedAlbums, topTracks: cachedTracks });
        setLoading(false);
      } else {
        setLiveArtistData(null);
        setLoading(true);
      }
      fetchLiveArtist(id).then((res) => {
        if (!active) return;
        setLoading(false);
        if (res) {
          registerArtist(res.artist);
          for (const al of res.albums) registerAlbum(al);
          for (const tr of res.topTracks) registerTrack(tr);
          setLiveArtistData(res);
        }
      });
    } else {
      setLiveArtistData(null);
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [id, localArtist, isLiveArtistId]);

  if (loading) {
    return (
      <div className="page">
        <div className="empty">{t.loading}</div>
      </div>
    );
  }

  const matchedArtistData = liveArtistData?.artist.id === id ? liveArtistData : null;
  const artist = matchedArtistData?.artist || localArtist;
  if (!artist) return <NotFound label={t.artistNotFound} />;

  const top = matchedArtistData?.topTracks || artistTopTracks(artist.id);
  const albums = matchedArtistData?.albums || artistAlbums(artist.id);
  const otherArtists = allArtists().filter((a) => a.id !== artist.id);
  const sameGenre = otherArtists.filter((a) => a.genre === artist.genre);
  const diffGenre = otherArtists.filter((a) => a.genre !== artist.genre);
  const similar = [...sameGenre, ...diffGenre].slice(0, 6);
  const latest = albums[0];

  return (
    <div className="page">
      <div className="artist-hero" style={{ background: artBackground(artist.artwork) }}>
        {artist.artwork?.image && !heroImgFailed && (
          <img
            src={artist.artwork.image}
            alt={artist.name}
            className="artist-hero__bg-img"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: 'center 20%',
              zIndex: 0,
            }}
          />
        )}
        <div className="artist-hero__shade" style={{ zIndex: 1 }} />
        <div className="artist-hero__back" style={{ zIndex: 2 }}>
          <BackBar />
        </div>
        <div className="artist-hero__content" style={{ zIndex: 2 }}>
          <button className="artist-hero__play" onClick={() => playTracks(top, 0)} disabled={!top.length} aria-label={t.play}>
            <PlayIcon size={22} />
          </button>
          <h1>{artist.name}</h1>
          <button className="artist-hero__shuffle" onClick={() => playTracks(top, 0, { shuffle: true })} disabled={!top.length} aria-label={t.shuffle}>
            <Shuffle size={18} />
          </button>
        </div>
      </div>

      <div className="artist-top">
        {latest && (
          <Link to={`/album/${latest.id}`} className="latest">
            <Artwork art={latest.artwork} className="latest__art" />
            <div>
              <div className="latest__eyebrow">{t.newReleases.toUpperCase()} · {latest.year}</div>
              <div className="latest__title">{latest.title}</div>
              <div className="latest__sub">{latest.trackIds.length > 0 ? t.songsCount(latest.trackIds.length) : t.albums}</div>
            </div>
          </Link>
        )}
        <section className="artist-top__songs">
          <h2 className="shelf__title artist-top__heading">{t.topSongs}</h2>
          <div className="top-songs">
            {top.map((tr, i) => (
              <button key={tr.id} className="top-song" onClick={() => playTracks(top, i)}>
                <Artwork art={tr.artwork} className="top-song__art" showText={false} />
                <div className="top-song__text">
                  <div className="ellipsis">{tr.title}</div>
                  <div className="ellipsis top-song__sub">
                    {tr.albumTitle} · {formatTime(tr.duration)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {albums.length > 0 && (
        <Shelf title={t.albums}>
          {albums.map((a) => (
            <MediaCard key={a.id} item={{ kind: 'album', id: a.id }} />
          ))}
        </Shelf>
      )}

      {artist.bio && (
        <section className="section">
          <h2 className="section__title">{artist.name}</h2>
          <p className="bio">{artist.bio}</p>
        </section>
      )}

      {similar.length > 0 && (
        <Shelf title={t.moreLikeThis} variant="round">
          {similar.map((a) => (
            <MediaCard key={a.id} item={{ kind: 'artist', id: a.id }} />
          ))}
        </Shelf>
      )}
    </div>
  );
}
