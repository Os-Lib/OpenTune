import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Playlist, Track } from '../types';
import { getT } from '../i18n';
import { stringToColors } from '../services/musicSearch';
import { getTrack, registerPlaylist, registerTrack, setExternalPlaylistGetter, unregisterPlaylist } from '../data/catalog';
import { useSettings } from './settings';

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface PlaylistFolder {
  id: string;
  name: string;
  playlistIds: string[];
  collapsed?: boolean;
}

interface LibraryState {
  userPlaylists: Playlist[];
  folders: PlaylistFolder[];
  createPlaylist: (title: string, description?: string, initialTracks?: Track[]) => Playlist;
  duplicatePlaylist: (playlistId: string) => Playlist | null;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => boolean;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  moveTrackInPlaylist: (playlistId: string, fromIndex: number, toIndex: number) => void;
  renamePlaylist: (playlistId: string, title: string) => void;
  createFolder: (name: string) => PlaylistFolder;
  renameFolder: (folderId: string, name: string) => void;
  deleteFolder: (folderId: string) => void;
  movePlaylistToFolder: (playlistId: string, folderId: string | null) => void;
  toggleFolderCollapsed: (folderId: string) => void;
  exportBackup: () => {
    version: number;
    exportedAt: number;
    favorites: string[];
    userPlaylists: Playlist[];
    folders: PlaylistFolder[];
    tracks: Omit<Track, 'lyrics'>[];
  };
  importBackup: (raw: unknown) => { playlistsAdded: number; favoritesAdded: number };
  syncWithServer: () => Promise<void>;
}

// Generate clean editorial-style artwork for a playlist
function createPlaylistArtwork(title: string) {
  const colors = stringToColors(title + ' playlist');
  return {
    colors,
    pattern: 'mesh' as const,
    text: title.slice(0, 2).toUpperCase()
  };
}

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      userPlaylists: [],
      folders: [],

      createPlaylist: (title: string, description = '', initialTracks: Track[] = []) => {
        const t = getT();
        const id = uid('user-pl');
        const safeTitle = title.trim() || t.newPlaylist;
        const artwork = createPlaylistArtwork(safeTitle);
        for (const tr of initialTracks) {
          registerTrack(tr);
        }

        const newPl: Playlist = {
          id,
          title: safeTitle,
          curator: t.userLabel,
          description,
          artwork,
          trackIds: initialTracks.map((tr) => tr.id),
          isUserPlaylist: true
        };

        registerPlaylist(newPl);

        const updated = [newPl, ...get().userPlaylists];
        set({ userPlaylists: updated });

        // Sincronizza col backend in background
        get().syncWithServer().catch(() => {});
        return newPl;
      },

      duplicatePlaylist: (playlistId: string) => {
        const source = get().userPlaylists.find((p) => p.id === playlistId);
        if (!source) return null;
        const t = getT();
        const id = uid('user-pl');
        const newTitle = `${source.title} (${t.duplicateCopySuffix})`;
        const copy: Playlist = {
          ...source,
          id,
          title: newTitle,
          artwork: createPlaylistArtwork(newTitle),
          trackIds: [...source.trackIds],
          isUserPlaylist: true,
        };
        registerPlaylist(copy);
        set({ userPlaylists: [copy, ...get().userPlaylists] });
        get().syncWithServer().catch(() => {});
        return copy;
      },

      deletePlaylist: (playlistId: string) => {
        unregisterPlaylist(playlistId);
        const updated = get().userPlaylists.filter((p) => p.id !== playlistId);
        const updatedFolders = get().folders.map((f) => ({
          ...f,
          playlistIds: f.playlistIds.filter((id) => id !== playlistId),
        }));
        set({ userPlaylists: updated, folders: updatedFolders });
        get().syncWithServer().catch(() => {});
      },

      addTrackToPlaylist: (playlistId: string, track: Track) => {
        registerTrack(track);
        const list = get().userPlaylists;
        const target = list.find((p) => p.id === playlistId);
        if (!target) return false;

        if (target.trackIds.includes(track.id)) {
          return false; // Already exists
        }

        const updatedPl: Playlist = {
          ...target,
          trackIds: [...target.trackIds, track.id]
        };

        registerPlaylist(updatedPl);

        const updated = list.map((p) => (p.id === playlistId ? updatedPl : p));
        set({ userPlaylists: updated });

        get().syncWithServer().catch(() => {});
        return true;
      },

      removeTrackFromPlaylist: (playlistId: string, trackId: string) => {
        const list = get().userPlaylists;
        const target = list.find((p) => p.id === playlistId);
        if (!target) return;

        const updatedPl: Playlist = {
          ...target,
          trackIds: target.trackIds.filter((id) => id !== trackId)
        };

        registerPlaylist(updatedPl);

        const updated = list.map((p) => (p.id === playlistId ? updatedPl : p));
        set({ userPlaylists: updated });

        get().syncWithServer().catch(() => {});
      },

      moveTrackInPlaylist: (playlistId: string, fromIndex: number, toIndex: number) => {
        if (fromIndex === toIndex) return;
        const list = get().userPlaylists;
        const target = list.find((p) => p.id === playlistId);
        if (!target) return;
        const ids = [...target.trackIds];
        const resolvedIndices: number[] = [];
        ids.forEach((tid, rawIdx) => {
          if (getTrack(tid)) resolvedIndices.push(rawIdx);
        });
        let rawFrom = fromIndex;
        let rawTo = toIndex;
        if (
          resolvedIndices.length > 0 &&
          fromIndex >= 0 &&
          toIndex >= 0 &&
          fromIndex < resolvedIndices.length &&
          toIndex < resolvedIndices.length
        ) {
          rawFrom = resolvedIndices[fromIndex];
          rawTo = resolvedIndices[toIndex];
        }
        if (rawFrom < 0 || rawTo < 0 || rawFrom >= ids.length || rawTo >= ids.length) return;
        const [moved] = ids.splice(rawFrom, 1);
        ids.splice(rawTo, 0, moved);
        const updatedPl: Playlist = { ...target, trackIds: ids };
        registerPlaylist(updatedPl);
        set({ userPlaylists: list.map((p) => (p.id === playlistId ? updatedPl : p)) });
        get().syncWithServer().catch(() => {});
      },

      renamePlaylist: (playlistId: string, title: string) => {
        const list = get().userPlaylists;
        const target = list.find((p) => p.id === playlistId);
        if (!target) return;

        const nextTitle = title.trim() || target.title;
        const updatedPl: Playlist = {
          ...target,
          title: nextTitle,
          artwork: !target.artwork?.image ? createPlaylistArtwork(nextTitle) : target.artwork,
        };

        registerPlaylist(updatedPl);

        const updated = list.map((p) => (p.id === playlistId ? updatedPl : p));
        set({ userPlaylists: updated });

        get().syncWithServer().catch(() => {});
      },

      createFolder: (name: string) => {
        const newFolder: PlaylistFolder = {
          id: uid('folder'),
          name: name.trim() || getT().newFolder,
          playlistIds: [],
          collapsed: false,
        };
        const updated = [...get().folders, newFolder];
        set({ folders: updated });
        get().syncWithServer().catch(() => {});
        return newFolder;
      },

      renameFolder: (folderId: string, name: string) => {
        const updated = get().folders.map((f) =>
          f.id === folderId ? { ...f, name: name.trim() || f.name } : f
        );
        set({ folders: updated });
        get().syncWithServer().catch(() => {});
      },

      deleteFolder: (folderId: string) => {
        // Playlists return to top level (they are not deleted)
        const updated = get().folders.filter((f) => f.id !== folderId);
        set({ folders: updated });
        get().syncWithServer().catch(() => {});
      },

      movePlaylistToFolder: (playlistId: string, folderId: string | null) => {
        const updated = get().folders.map((f) => {
          const cleanIds = f.playlistIds.filter((id) => id !== playlistId);
          if (f.id === folderId) {
            return { ...f, playlistIds: [...cleanIds, playlistId] };
          }
          return { ...f, playlistIds: cleanIds };
        });
        set({ folders: updated });
        get().syncWithServer().catch(() => {});
      },

      toggleFolderCollapsed: (folderId: string) => {
        const updated = get().folders.map((f) =>
          f.id === folderId ? { ...f, collapsed: !f.collapsed } : f
        );
        set({ folders: updated });
      },

      exportBackup: () => {
        const playlists = get().userPlaylists;
        const folders = get().folders;
        const favorites = useSettings.getState().favorites;
        const tracksMap = new Map<string, Omit<Track, 'lyrics'>>();
        const collect = (tid: string) => {
          if (tracksMap.has(tid)) return;
          const tr = getTrack(tid);
          if (tr) {
            const { lyrics, ...meta } = tr;
            tracksMap.set(tid, meta);
          }
        };
        for (const pl of playlists) {
          for (const tid of pl.trackIds) collect(tid);
        }
        for (const tid of favorites) collect(tid);
        return {
          version: 1,
          exportedAt: Date.now(),
          favorites: [...favorites],
          userPlaylists: playlists,
          folders,
          tracks: Array.from(tracksMap.values()),
        };
      },

      importBackup: (raw: unknown) => {
        if (!raw || typeof raw !== 'object') {
          throw new Error('Invalid backup object');
        }
        const data = raw as Record<string, unknown>;
        if (!Array.isArray(data.userPlaylists) && !Array.isArray(data.favorites)) {
          throw new Error('Missing playlists or favorites');
        }

        if (Array.isArray(data.tracks)) {
          for (const tr of data.tracks) {
            if (tr && typeof tr === 'object' && typeof (tr as Track).id === 'string' && typeof (tr as Track).title === 'string') {
              registerTrack(tr as Track);
            }
          }
        }

        const existingPls = get().userPlaylists;
        const existingPlIds = new Set(existingPls.map((p) => p.id));
        const nextPls = [...existingPls];
        let playlistsAdded = 0;

        if (Array.isArray(data.userPlaylists)) {
          for (const p of data.userPlaylists) {
            if (!p || typeof p !== 'object') continue;
            const pl = p as Playlist;
            if (typeof pl.id !== 'string' || typeof pl.title !== 'string' || !Array.isArray(pl.trackIds)) continue;
            if (existingPlIds.has(pl.id)) continue;
            const normalized: Playlist = { ...pl, isUserPlaylist: true };
            existingPlIds.add(normalized.id);
            registerPlaylist(normalized);
            nextPls.push(normalized);
            playlistsAdded++;
          }
        }

        const existingFolders = get().folders;
        const existingFolderIds = new Set(existingFolders.map((f) => f.id));
        const nextFolders = [...existingFolders];
        if (Array.isArray(data.folders)) {
          for (const f of data.folders) {
            if (!f || typeof f !== 'object') continue;
            const folder = f as PlaylistFolder;
            if (typeof folder.id !== 'string' || typeof folder.name !== 'string' || !Array.isArray(folder.playlistIds)) continue;
            if (existingFolderIds.has(folder.id)) continue;
            existingFolderIds.add(folder.id);
            nextFolders.push({
              id: folder.id,
              name: folder.name,
              playlistIds: folder.playlistIds.filter((id): id is string => typeof id === 'string'),
              collapsed: Boolean(folder.collapsed),
            });
          }
        }

        let favoritesAdded = 0;
        if (Array.isArray(data.favorites)) {
          favoritesAdded = useSettings.getState().addFavorites(
            data.favorites.filter((fid): fid is string => typeof fid === 'string' && fid.length > 0),
          );
        }

        set({ userPlaylists: nextPls, folders: nextFolders });
        get().syncWithServer().catch(() => {});
        return { playlistsAdded, favoritesAdded };
      },

      syncWithServer: async () => {
        try {
          const current = get().userPlaylists;
          const currentFolders = get().folders;
          const tracksMap = new Map<string, Omit<Track, 'lyrics'>>();
          const collectTrack = (tid: string) => {
            if (tracksMap.has(tid)) return;
            const t = getTrack(tid);
            if (t) {
              const { lyrics, ...meta } = t;
              tracksMap.set(tid, meta);
            }
          };
          for (const pl of current) {
            for (const tid of pl.trackIds) collectTrack(tid);
          }
          for (const fid of useSettings.getState().favorites) collectTrack(fid);
          await fetch('/api/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              playlists: current,
              folders: currentFolders,
              tracks: Array.from(tracksMap.values()),
              updatedAt: Date.now(),
            }),
          });
        } catch (_) {}
      }
    }),
    {
      name: 'opentune-library-playlists',
      onRehydrateStorage: () => (state) => {
        if (state?.userPlaylists) {
          for (const p of state.userPlaylists) {
            registerPlaylist(p);
          }
        }
      }
    }
  )
);

// Initialization: sync with backend at startup while respecting deletions and restoring track metadata
if (typeof window !== 'undefined') {
  setExternalPlaylistGetter((id: string) => useLibrary.getState().userPlaylists.find((p) => p.id === id));

  fetch('/api/sync')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data) {
        if (Array.isArray(data.tracks)) {
          for (const t of data.tracks) {
            if (t && typeof t.id === 'string') registerTrack(t);
          }
        }
        if (Array.isArray(data.playlists)) {
          if (data.updatedAt) {
            // Authoritative synced state from server: remove playlists deleted elsewhere
            const nextIds = new Set(data.playlists.map((p: Playlist) => p.id));
            for (const old of useLibrary.getState().userPlaylists) {
              if (!nextIds.has(old.id)) unregisterPlaylist(old.id);
            }
            for (const p of data.playlists) {
              registerPlaylist(p);
            }
            useLibrary.setState({ userPlaylists: data.playlists });
          } else if (data.playlists.length > 0) {
            const local = useLibrary.getState().userPlaylists;
            const merged = [...data.playlists];
            for (const loc of local) {
              if (!merged.some((m: Playlist) => m.id === loc.id)) {
                merged.push(loc);
              }
            }
            for (const p of merged) {
              registerPlaylist(p);
            }
            useLibrary.setState({ userPlaylists: merged });
          } else {
            // Newly initialized server: upload local playlists if present
            const local = useLibrary.getState().userPlaylists;
            if (local.length > 0) {
              useLibrary.getState().syncWithServer().catch(() => {});
            }
          }
        }
        if (Array.isArray(data.folders)) {
          if (data.updatedAt || data.folders.length > 0) {
            const localCollapsed = new Map(useLibrary.getState().folders.map((f) => [f.id, f.collapsed]));
            const nextFolders = data.folders.map((f: PlaylistFolder) => ({
              ...f,
              collapsed: localCollapsed.has(f.id) ? localCollapsed.get(f.id) : f.collapsed,
            }));
            useLibrary.setState({ folders: nextFolders });
          }
        }
      }
    })
    .catch(() => {});
}
