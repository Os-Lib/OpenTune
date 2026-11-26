import { useState, useEffect, useRef, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Clock,
  House,
  LayoutGrid,
  ListMusic,
  MicVocal,
  Music,
  Plus,
  Radio,
  Search,
  SquareStack,
  SquareUser,
  Star,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  MoreHorizontal,
  FolderPlus,
  ListPlus,
} from 'lucide-react';
import { useT } from '../i18n';
import { useLibrary, type PlaylistFolder } from '../store/library';
import { LogoMark } from './Icons';
import { AccountMenu } from './AccountMenu';
import { NameDialog } from './NameDialog';
import './Sidebar.css';

function Item({
  to,
  icon,
  label,
  end,
  className = '',
  draggable,
  onDragStart,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  end?: boolean;
  className?: string;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      draggable={draggable}
      onDragStart={onDragStart}
      className={({ isActive }) => `sb-item${isActive ? ' is-active' : ''} ${className}`}
    >
      <span className="sb-item__icon">{icon}</span>
      <span className="ellipsis">{label}</span>
    </NavLink>
  );
}

export function Sidebar() {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement !== searchInputRef.current) {
      setQ(params.get('q') ?? '');
    }
  }, [params]);

  const userPlaylists = useLibrary((s) => s.userPlaylists);
  const folders = useLibrary((s) => s.folders);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const createFolder = useLibrary((s) => s.createFolder);
  const renameFolder = useLibrary((s) => s.renameFolder);
  const deleteFolder = useLibrary((s) => s.deleteFolder);
  const movePlaylistToFolder = useLibrary((s) => s.movePlaylistToFolder);
  const toggleFolderCollapsed = useLibrary((s) => s.toggleFolderCollapsed);

  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [folderMenuId, setFolderMenuId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  // Close popup menu on outside click or Escape key
  useEffect(() => {
    if (!showPlusMenu && !folderMenuId) return;
    const handleDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.sb-plus-menu, .sb-section__action, .sb-folder__more')) {
        setShowPlusMenu(false);
        setFolderMenuId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPlusMenu(false);
        setFolderMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showPlusMenu, folderMenuId]);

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

  const ic = { size: 18, strokeWidth: 2 };

  // Playlists grouped inside folders
  const assignedPlaylistIds = new Set<string>();
  for (const f of folders) {
    for (const pid of f.playlistIds) {
      assignedPlaylistIds.add(pid);
    }
  }

  // Top-level playlists outside folders
  const rootPlaylists = userPlaylists.filter((p) => !assignedPlaylistIds.has(p.id));

  const handleOpenNewPlaylistDialog = () => {
    setShowPlusMenu(false);
    setDialogConfig({
      isOpen: true,
      title: t.newPlaylist,
      initialValue: t.newPlaylist,
      placeholder: t.playlistNamePrompt,
      confirmText: t.create,
      onConfirm: (val) => {
        setDialogConfig((c) => ({ ...c, isOpen: false }));
        const pl = createPlaylist(val);
        navigate(`/playlist/${pl.id}`);
      },
    });
  };

  const handleOpenNewFolderDialog = () => {
    setShowPlusMenu(false);
    setDialogConfig({
      isOpen: true,
      title: t.newFolder,
      initialValue: t.newFolder,
      placeholder: t.folderNamePrompt,
      confirmText: t.create,
      onConfirm: (val) => {
        setDialogConfig((c) => ({ ...c, isOpen: false }));
        createFolder(val);
      },
    });
  };

  const handleRenameFolderDialog = (f: PlaylistFolder) => {
    setFolderMenuId(null);
    setDialogConfig({
      isOpen: true,
      title: t.renameFolderPrompt,
      initialValue: f.name,
      placeholder: t.folderNamePrompt,
      confirmText: t.save,
      onConfirm: (val) => {
        setDialogConfig((c) => ({ ...c, isOpen: false }));
        renameFolder(f.id, val);
      },
    });
  };

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <LogoMark size={24} />
        <span>{t.appName}</span>
      </div>

      <form
        className="sidebar__search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search');
        }}
      >
        <Search size={14} strokeWidth={2.4} />
        <input
          ref={searchInputRef}
          type="search"
          placeholder={t.searchPlaceholder}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            navigate(e.target.value.trim() ? `/search?q=${encodeURIComponent(e.target.value)}` : '/search', { replace: true });
          }}
          onFocus={() => {
            if (location.pathname !== '/search') {
              navigate(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
            }
          }}
        />
      </form>

      <nav className="sidebar__scroll">
        <Item to="/" end icon={<House {...ic} />} label={t.home} />
        <Item to="/new" icon={<LayoutGrid {...ic} />} label={t.new} />
        <Item to="/radio" icon={<Radio {...ic} />} label={t.radio} />

        <div className="sb-section">{t.library}</div>
        <Item to="/library/recent" icon={<Clock {...ic} />} label={t.recentlyAdded} />
        <Item to="/library/artists" icon={<MicVocal {...ic} />} label={t.artists} />
        <Item to="/library/albums" icon={<SquareStack {...ic} />} label={t.albums} />
        <Item to="/library/songs" icon={<Music {...ic} />} label={t.songs} />
        <Item to="/library/made-for-you" icon={<SquareUser {...ic} />} label={t.madeForYou} />

        <div
          className="sb-section sb-section--with-action sb-section--relative"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const plId = e.dataTransfer.getData('text/plain');
            if (plId) movePlaylistToFolder(plId, null);
          }}
        >
          <span>{t.playlists}</span>
          <button
            className="sb-section__action"
            onClick={() => setShowPlusMenu(!showPlusMenu)}
            title={`${t.newPlaylist} / ${t.newFolder}`}
            aria-label={`${t.newPlaylist} / ${t.newFolder}`}
          >
            <Plus size={14} strokeWidth={2.4} />
          </button>

          {showPlusMenu && (
            <div className="sb-plus-menu">
              <button onClick={handleOpenNewPlaylistDialog}>
                <ListPlus size={15} />
                <span>{t.newPlaylist}</span>
              </button>
              <button onClick={handleOpenNewFolderDialog}>
                <FolderPlus size={15} />
                <span>{t.newFolder}</span>
              </button>
            </div>
          )}
        </div>

        <Item to="/library/playlists" icon={<LayoutGrid {...ic} />} label={t.allPlaylists} />
        <Item to="/library/favorites" icon={<Star {...ic} />} label={t.favoriteSongs} />

        {/* Playlist folders */}
        {folders.map((f) => {
          const isCollapsed = !!f.collapsed;
          const folderPlaylists = userPlaylists.filter((p) => f.playlistIds.includes(p.id));
          const isDragOver = dragOverFolderId === f.id;

          return (
            <div key={f.id} className="sb-folder">
              <div
                className={`sb-folder__head ${isDragOver ? 'is-dragover' : ''}`}
                onClick={() => toggleFolderCollapsed(f.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverFolderId(f.id);
                }}
                onDragLeave={() => setDragOverFolderId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverFolderId(null);
                  const plId = e.dataTransfer.getData('text/plain');
                  if (plId) movePlaylistToFolder(plId, f.id);
                }}
              >
                <span className="sb-folder__toggle">
                  {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </span>
                <span className="sb-folder__icon">
                  {isCollapsed ? <Folder size={15} /> : <FolderOpen size={15} />}
                </span>
                <span className="sb-folder__name ellipsis">{f.name}</span>
                <button
                  className="sb-folder__more"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFolderMenuId(folderMenuId === f.id ? null : f.id);
                  }}
                  title={t.more}
                  aria-label={t.more}
                >
                  <MoreHorizontal size={13} />
                </button>

                {folderMenuId === f.id && (
                  <div className="sb-plus-menu" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => handleRenameFolderDialog(f)}>
                      <span>{t.rename}</span>
                    </button>
                    <button
                      onClick={() => {
                        setFolderMenuId(null);
                        if (window.confirm(`${t.delete} "${f.name}"?`)) {
                          deleteFolder(f.id);
                        }
                      }}
                      style={{ color: '#fa2d48' }}
                    >
                      <span>{t.delete}</span>
                    </button>
                  </div>
                )}
              </div>

              {!isCollapsed && (
                <div className="sb-folder__items">
                  {folderPlaylists.map((p) => (
                    <Item
                      key={p.id}
                      to={`/playlist/${p.id}`}
                      icon={<ListMusic size={15} strokeWidth={2} />}
                      label={p.title}
                      className="sb-item--indented"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', p.id);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Top-level playlists (outside folders) */}
        {rootPlaylists.map((p) => (
          <Item
            key={p.id}
            to={`/playlist/${p.id}`}
            icon={<ListMusic {...ic} />}
            label={p.title}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', p.id);
            }}
          />
        ))}
      </nav>

      <div className="sidebar__footer">
        <AccountMenu placement="up" />
      </div>

      {/* Creation / rename dialog */}
      <NameDialog
        isOpen={dialogConfig.isOpen}
        title={dialogConfig.title}
        initialValue={dialogConfig.initialValue}
        placeholder={dialogConfig.placeholder}
        confirmText={dialogConfig.confirmText}
        onConfirm={dialogConfig.onConfirm}
        onCancel={() => setDialogConfig((c) => ({ ...c, isOpen: false }))}
      />
    </aside>
  );
}
