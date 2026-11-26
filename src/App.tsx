import { useEffect, useRef } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApplyTheme, useIsMobile } from './hooks/useMediaQuery';
import { usePlaybackEngine } from './hooks/usePlaybackEngine';
import { usePlayer } from './store/player';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { TabBar } from './components/TabBar';
import { MiniPlayer } from './components/MiniPlayer';
import { FullPlayer } from './components/FullPlayer/FullPlayer';
import { QueuePanel } from './components/QueuePanel';
import { HomePage, NewPage, RadioPage } from './pages/Browse';
import { SearchPage } from './pages/Search';
import {
  AlbumsPage,
  ArtistsPage,
  FavoritesPage,
  LibraryPage,
  MadeForYouPage,
  PlaylistsPage,
  RecentPage,
  SongsPage,
} from './pages/Library';
import { AlbumPage, ArtistPage, PlaylistPage } from './pages/Detail';
import { AudioEngine } from './components/AudioEngine';
import { useConnect } from './services/connect';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { ShortcutsHelp } from './components/ShortcutsHelp';
import { ErrorBoundary } from './components/ErrorBoundary';
import './store/history';
import './App.css';



function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/new" element={<NewPage />} />
      <Route path="/radio" element={<RadioPage />} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/library" element={<LibraryPage />} />
      <Route path="/library/recent" element={<RecentPage />} />
      <Route path="/library/artists" element={<ArtistsPage />} />
      <Route path="/library/albums" element={<AlbumsPage />} />
      <Route path="/library/songs" element={<SongsPage />} />
      <Route path="/library/made-for-you" element={<MadeForYouPage />} />
      <Route path="/library/playlists" element={<PlaylistsPage />} />
      <Route path="/library/favorites" element={<FavoritesPage />} />
      <Route path="/album/:id" element={<AlbumPage />} />
      <Route path="/playlist/:id" element={<PlaylistPage />} />
      <Route path="/artist/:id" element={<ArtistPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Shell() {
  const isMobile = useIsMobile();
  const location = useLocation();
  const scrollRef = useRef<HTMLElement>(null);
  const hasTrack = usePlayer((s) => s.queue.length > 0);

  useApplyTheme();
  usePlaybackEngine();
  useConnect();
  useKeyboardShortcuts();

  // Scroll back to top on route change
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Always start in paused state on app boot
  useEffect(() => {
    usePlayer.setState({ isPlaying: false, fullPlayerOpen: false });
  }, []);

  if (isMobile) {
    return (
      <div className="app app--mobile">
        <main ref={scrollRef} className="content content--mobile">
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </main>
        <div className="mobile-dock">
          {hasTrack && <MiniPlayer />}
          <TabBar />
        </div>
        <FullPlayer />
        <AudioEngine />
        <ShortcutsHelp />
      </div>
    );
  }

  return (
    <div className="app app--desktop">
      <Sidebar />
      <div className="app__main">
        <TopBar />
        <main ref={scrollRef} className="content">
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </main>
      </div>
      <QueuePanel />
      <FullPlayer />
      <AudioEngine />
      <ShortcutsHelp />
    </div>
  );

}


export default function App() {
  // HashRouter: also works inside Tauri / Capacitor without server rewrite configuration.
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
