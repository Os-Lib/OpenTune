import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Clock, Download, LayoutGrid, MicVocal, Music, Pencil, Plus, FolderPlus, SquareStack, SquareUser, Star, Trash2, Upload } from 'lucide-react';
import { allAlbums, allArtists, allTracks, getTrack } from '../data/catalog';
import { playlists } from '../data/mock';
import { useSettings } from '../store/settings';
import { useLibrary } from '../store/library';
import { getDailyMixes } from '../services/mixes';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useLocale, useT } from '../i18n';
import { PageTitle, BackBar } from '../components/PageHeader';
import { MediaCard } from '../components/Cards';
import { TrackList } from '../components/TrackList';
import { Artwork } from '../components/Artwork';
import { NameDialog } from '../components/NameDialog';
import type { Playlist, Track } from '../types';
import './pages.css';


const recentAlbums = () => [...allAlbums()].sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));

/** Library index (mobile): quick navigation items + recently added. */
export function LibraryPage() {
  const t = useT();
  const isMobile = useIsMobile();
  const ic = { size: 22, strokeWidth: 1.9 };
  const rows = [
    { to: '/library/playlists', label: t.playlists, icon: <LayoutGrid {...ic} /> },
    { to: '/library/artists', label: t.artists, icon: <MicVocal {...ic} /> },
    { to: '/library/albums', label: t.albums, icon: <SquareStack {...ic} /> },
    { to: '/library/songs', label: t.songs, icon: <Music {...ic} /> },
    { to: '/library/made-for-you', label: t.madeForYou, icon: <SquareUser {...ic} /> },
    { to: '/library/favorites', label: t.favoriteSongs, icon: <Star {...ic} /> },
    ...(isMobile ? [] : [{ to: '/library/recent', label: t.recentlyAdded, icon: <Clock {...ic} /> }]),
  ];
  return (
    <div className="page">
      <PageTitle title={t.library} />
      <nav className="lib-menu">
        {rows.map((r) => (
          <Link key={r.to} to={r.to} className="lib-menu__row">
            <span className="lib-menu__icon">{r.icon}</span>
            <span className="lib-menu__label">{r.label}</span>
            <ChevronRight size={18} className="lib-menu__chev" />
          </Link>
        ))}
      </nav>
      <section className="section">
        <h2 className="section__title">{t.recentlyAdded}</h2>
        <div className="grid grid--media">
          {recentAlbums().slice(0, 8).map((a) => (
            <MediaCard key={a.id} item={{ kind: 'album', id: a.id }} />
          ))}
        </div>
      </section>
    </div>
  );
}

function LibSub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page">
      <div className="page__back"><BackBar /></div>
      <PageTitle title={title} />
      {children}
    </div>
  );
}

export function RecentPage() {
  const t = useT();
  return (
    <LibSub title={t.recentlyAdded}>
      <div className="grid grid--media section">
        {recentAlbums().map((a) => (
          <MediaCard key={a.id} item={{ kind: 'album', id: a.id }} />
        ))}
      </div>
    </LibSub>
  );
}

export function AlbumsPage() {
  const t = useT();
  const list = [...allAlbums()].sort((a, b) => a.title.localeCompare(b.title));
  return (
    <LibSub title={t.albums}>
      <div className="grid grid--media section">
        {list.map((a) => (
          <MediaCard key={a.id} item={{ kind: 'album', id: a.id }} />
        ))}
      </div>
    </LibSub>
  );
}

export function ArtistsPage() {
  const t = useT();
  return (
    <LibSub title={t.artists}>
      <div className="artist-list section">
        {allArtists().map((a) => (
          <Link key={a.id} to={`/artist/${a.id}`} className="artist-row">
            <Artwork art={a.artwork} round className="artist-row__art" showText={false} />
            <span className="artist-row__name">{a.name}</span>
            <ChevronRight size={18} className="lib-menu__chev" />
          </Link>
        ))}
      </div>
    </LibSub>
  );
}

export function SongsPage() {
  const t = useT();
  const list = [...allTracks()].sort((a, b) => a.title.localeCompare(b.title));
  return (
    <LibSub title={t.songs}>
      <TrackList tracks={list} variant="playlist" showHeader />
    </LibSub>
  );
}

export function FavoritesPage() {
  const t = useT();
  const favs = useSettings((s) => s.favorites);
  const list = favs.map(getTrack).filter(Boolean) as Track[];
  return (
    <LibSub title={t.favoriteSongs}>
      {list.length ? (
        <TrackList tracks={list} variant="playlist" showHeader />
      ) : (
        <div className="empty">{t.emptyFavorites}</div>
      )}
    </LibSub>
  );
}

export function MadeForYouPage() {
  const t = useT();
  const locale = useLocale();
  const [dailyMixes, setDailyMixes] = useState<Playlist[]>([]);
  useEffect(() => {
    let active = true;
    getDailyMixes().then((m) => {
      if (active) setDailyMixes(m);
    });
    return () => {
      active = false;
    };
  }, [locale]);
  const mixes = ['new-music-mix', 'favorites-mix', 'chill-mix', 'discovery', 'elio-station'];
  return (
    <LibSub title={t.madeForYou}>
      <div className="grid grid--media section">
        {dailyMixes.map((mix) => (
          <MediaCard key={mix.id} item={{ kind: 'playlist', id: mix.id }} />
        ))}
        {mixes.map((id) => (
          <MediaCard key={id} item={{ kind: 'playlist', id }} />
        ))}
      </div>
    </LibSub>
  );
}

export function PlaylistsPage() {
  const t = useT();
  const navigate = useNavigate();
  const userPlaylists = useLibrary((s) => s.userPlaylists);
  const folders = useLibrary((s) => s.folders);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const createFolder = useLibrary((s) => s.createFolder);
  const toggleFolderCollapsed = useLibrary((s) => s.toggleFolderCollapsed);
  const renameFolder = useLibrary((s) => s.renameFolder);
  const deleteFolder = useLibrary((s) => s.deleteFolder);
  const exportBackup = useLibrary((s) => s.exportBackup);
  const importBackup = useLibrary((s) => s.importBackup);
  const defaultList = Object.values(playlists).filter((p) => !p.isStation && !p.isUserPlaylist);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const backupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
    };
  }, []);

  const showBackupBanner = (text: string, error = false) => {
    setBackupMsg({ text, error });
    if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
    backupTimerRef.current = setTimeout(() => setBackupMsg(null), 3500);
  };

  const handleExport = () => {
    const payload = exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opentune-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const { playlistsAdded, favoritesAdded } = importBackup(parsed);
      showBackupBanner(t.importSuccess(playlistsAdded, favoritesAdded));
    } catch {
      showBackupBanner(t.importError, true);
    }
  };

  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    initialValue?: string;
    placeholder?: string;
    confirmText?: string;
    onConfirm: (val: string) => void;
  }>({
    isOpen: false,
    title: '',
    onConfirm: () => {},
  });

  const handleCreatePlaylist = () => {
    setDialogConfig({
      isOpen: true,
      title: t.newPlaylist,
      initialValue: t.newPlaylist,
      placeholder: t.playlistNamePrompt,
      confirmText: t.create,
      onConfirm: (title) => {
        setDialogConfig((c) => ({ ...c, isOpen: false }));
        const pl = createPlaylist(title);
        navigate(`/playlist/${pl.id}`);
      },
    });
  };

  const handleCreateFolder = () => {
    setDialogConfig({
      isOpen: true,
      title: t.newFolder,
      initialValue: t.newFolder,
      placeholder: t.folderNamePrompt,
      confirmText: t.create,
      onConfirm: (name) => {
        setDialogConfig((c) => ({ ...c, isOpen: false }));
        createFolder(name);
      },
    });
  };

  // Playlists organized inside folders
  const assignedPlaylistIds = new Set<string>();
  for (const f of folders) {
    for (const pid of f.playlistIds) {
      assignedPlaylistIds.add(pid);
    }
  }

  // Root-level playlists outside folders
  const rootPlaylists = userPlaylists.filter((p) => !assignedPlaylistIds.has(p.id));

  return (
    <LibSub title={t.allPlaylists}>
      <div className="lib-backup-bar">
        <button type="button" className="pill-btn secondary" onClick={handleExport}>
          <Download size={15} /> {t.exportLibrary}
        </button>
        <button type="button" className="pill-btn secondary" onClick={() => fileInputRef.current?.click()}>
          <Upload size={15} /> {t.importLibrary}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          style={{ display: 'none' }}
          aria-hidden="true"
        />
        {backupMsg && (
          <span className={`lib-backup-msg ${backupMsg.error ? 'is-error' : ''}`}>
            {backupMsg.text}
          </span>
        )}
      </div>
      {/* Folder sections */}
      {folders.map((f) => {
        const folderPlaylists = userPlaylists.filter((p) => f.playlistIds.includes(p.id));
        const isCollapsed = Boolean(f.collapsed);
        return (
          <section className="section" key={f.id} style={{ marginBottom: 28 }}>
            <div className="lib-folder-head">
              <button
                type="button"
                className="lib-folder-toggle"
                onClick={() => toggleFolderCollapsed(f.id)}
                aria-expanded={!isCollapsed}
              >
                {isCollapsed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}
                <span>📁 {f.name}</span>
                <span className="lib-folder-count">({folderPlaylists.length})</span>
              </button>
              <div className="lib-folder-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() =>
                    setDialogConfig({
                      isOpen: true,
                      title: t.renameFolderPrompt,
                      initialValue: f.name,
                      placeholder: t.folderNamePrompt,
                      confirmText: t.save,
                      onConfirm: (name) => {
                        setDialogConfig((c) => ({ ...c, isOpen: false }));
                        renameFolder(f.id, name);
                      },
                    })
                  }
                  aria-label={t.rename}
                  title={t.rename}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn lib-folder-del"
                  onClick={() => {
                    if (window.confirm(`${t.delete} "${f.name}"?`)) {
                      deleteFolder(f.id);
                    }
                  }}
                  aria-label={t.delete}
                  title={t.delete}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            {!isCollapsed &&
              (folderPlaylists.length > 0 ? (
                <div className="grid grid--media">
                  {folderPlaylists.map((p) => (
                    <MediaCard key={p.id} item={{ kind: 'playlist', id: p.id }} />
                  ))}
                </div>
              ) : (
                <div style={{ color: 'var(--text-3)', fontSize: 14, fontStyle: 'italic', padding: '6px 0' }}>
                  {t.emptyPlaylist}
                </div>
              ))}
          </section>
        );
      })}

      {/* All Playlists / Root section */}
      <section className="section">
        {folders.length > 0 && <h2 className="section__title">{t.allPlaylists}</h2>}
        <div className="grid grid--media">
          <button
            className="media-card"
            style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', padding: 0 }}
            onClick={handleCreatePlaylist}
            aria-label={t.newPlaylist}
          >
            <div
              className="media-card__art"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--fill)',
                border: '1px dashed var(--separator-strong)',
                borderRadius: '8px',
                aspectRatio: '1',
                width: '100%',
              }}
            >
              <Plus size={36} color="var(--accent)" />
            </div>
            <div className="media-card__title ellipsis" style={{ fontWeight: 600 }}>{t.newPlaylist}</div>
            <div className="media-card__sub ellipsis">{t.playlists}</div>
          </button>

          <button
            className="media-card"
            style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', padding: 0 }}
            onClick={handleCreateFolder}
            aria-label={t.newFolder}
          >
            <div
              className="media-card__art"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--fill)',
                border: '1px dashed var(--separator-strong)',
                borderRadius: '8px',
                aspectRatio: '1',
                width: '100%',
              }}
            >
              <FolderPlus size={36} color="var(--accent)" />
            </div>
            <div className="media-card__title ellipsis" style={{ fontWeight: 600 }}>{t.newFolder}</div>
            <div className="media-card__sub ellipsis">{t.moveToFolder}</div>
          </button>

          {rootPlaylists.map((p) => (
            <MediaCard key={p.id} item={{ kind: 'playlist', id: p.id }} />
          ))}

          {defaultList.map((p) => (
            <MediaCard key={p.id} item={{ kind: 'playlist', id: p.id }} />
          ))}
        </div>
      </section>

      <NameDialog
        isOpen={dialogConfig.isOpen}
        title={dialogConfig.title}
        initialValue={dialogConfig.initialValue}
        placeholder={dialogConfig.placeholder}
        confirmText={dialogConfig.confirmText}
        onConfirm={dialogConfig.onConfirm}
        onCancel={() => setDialogConfig((c) => ({ ...c, isOpen: false }))}
      />
    </LibSub>
  );
}

