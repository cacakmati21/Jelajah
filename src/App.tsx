import React, {useCallback, useEffect, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {Compass, Dumbbell, Lock, Newspaper, ShieldCheck} from 'lucide-react';
import type {AppTab, CachedPlace, CachedRoute, CommunityReview, PeriodicEvent} from './types';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  cacheEventsOffline,
  getCachedEventsOffline,
  getOfflinePlaces,
  getOfflineRoutes,
  getPendingReviews,
  removePendingReview,
} from './lib/offlineDb';
import {
  auth,
  checkIsAdminUser,
  signInWithGoogleAdmin,
  signOutAdmin,
} from './lib/firebase';
import {fetchCustomPlaces} from './lib/customPlacesService';
import {NewsDashboard} from './components/NewsDashboard';
import {ExploreMapWorkspace} from './components/ExploreMapWorkspace';
import {OfflineVaultView} from './components/OfflineVaultView';
import {AdminPlacesModal} from './components/AdminPlacesModal';
import {ErrorBoundary} from './components/ErrorBoundary';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

export default function App() {
  const browserOnline = useOnlineStatus();
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const effectiveOffline = !browserOnline || simulatedOffline;

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);

  const [events, setEvents] = useState<PeriodicEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState<boolean>(true);
  const [offlinePlaces, setOfflinePlaces] = useState<CachedPlace[]>([]);
  const [offlineRoutes, setOfflineRoutes] = useState<CachedRoute[]>([]);
  const [pendingReviews, setPendingReviews] = useState<CommunityReview[]>([]);

  // Firebase Auth & Admin directory state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState<boolean>(false);
  const [customPlaces, setCustomPlaces] = useState<CachedPlace[]>([]);
  const [focusedAdminPlace, setFocusedAdminPlace] = useState<CachedPlace | null>(null);
  const [placeToEdit, setPlaceToEdit] = useState<CachedPlace | null>(null);
  const [eventToEdit, setEventToEdit] = useState<PeriodicEvent | null>(null);

  // Listen for Google Maps Platform quota events
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      if (!user) {
        setIsAdmin(false);
        setAuthLoading(false);
        return;
      }
      setAuthLoading(true);
      void checkIsAdminUser(user)
        .then((ok) => {
          setIsAdmin(ok);
        })
        .catch(() => {
          setIsAdmin(false);
        })
        .finally(() => {
          setAuthLoading(false);
        });
    });
    return () => unsub();
  }, []);

  const loadCustomPlaces = useCallback(async () => {
    if (effectiveOffline) return;
    try {
      const items = await fetchCustomPlaces();
      setCustomPlaces(items);
    } catch {
      // Non-fatal fallback if offline or rules initializing
    }
  }, [effectiveOffline]);

  useEffect(() => {
    void loadCustomPlaces();
  }, [loadCustomPlaces]);

  const handleAdminSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogleAdmin();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Gagal masuk dengan akun Google. Pastikan pop-up browser diizinkan.');
      }
    }
  }, []);

  const handleAdminSignOut = useCallback(async () => {
    setAuthError(null);
    await signOutAdmin();
  }, []);

  const handleOpenEditPlace = useCallback((place: CachedPlace) => {
    setEventToEdit(null);
    setPlaceToEdit(place);
    setAdminModalOpen(true);
  }, []);

  const handleOpenEditEvent = useCallback((ev: PeriodicEvent) => {
    setPlaceToEdit(null);
    setEventToEdit(ev);
    setAdminModalOpen(true);
  }, []);

  const handleEventCreated = useCallback((newEvent: PeriodicEvent) => {
    setEvents((prev) => {
      const next = [newEvent, ...prev];
      void cacheEventsOffline(next);
      return next;
    });
  }, []);

  const handleEventUpdated = useCallback((updatedEvent: PeriodicEvent) => {
    setEvents((prev) => {
      const next = prev.map((ev) => (ev.id === updatedEvent.id ? updatedEvent : ev));
      void cacheEventsOffline(next);
      return next;
    });
  }, []);

  const handleEventDeleted = useCallback((deletedId: string) => {
    setEvents((prev) => {
      const next = prev.filter((ev) => ev.id !== deletedId);
      void cacheEventsOffline(next);
      return next;
    });
  }, []);

  const refreshOfflineState = useCallback(async () => {
    const [places, routes, pending] = await Promise.all([
      getOfflinePlaces(),
      getOfflineRoutes(),
      getPendingReviews(),
    ]);
    setOfflinePlaces(places);
    setOfflineRoutes(routes);
    setPendingReviews(pending);
  }, []);

  const syncPendingReviews = useCallback(async () => {
    if (!browserOnline || simulatedOffline) return;
    const pending = await getPendingReviews();
    for (const rev of pending) {
      try {
        const res = await fetch('/api/reviews', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(rev),
        });
        if (res.ok) {
          await removePendingReview(rev.id);
        }
      } catch {
        // Keep in queue until next online sync
      }
    }
    await refreshOfflineState();
  }, [browserOnline, simulatedOffline, refreshOfflineState]);

  // Load periodic events from API with offline IndexedDB fallback
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoadingEvents(true);
      try {
        if (!effectiveOffline) {
          const res = await fetch('/api/events');
          if (res.ok) {
            const data = (await res.json()) as {events?: PeriodicEvent[]};
            const list = data.events ?? [];
            if (mounted) setEvents(list);
            await cacheEventsOffline(list);
            return;
          }
        }
        const cached = await getCachedEventsOffline();
        if (mounted) setEvents(cached);
      } catch {
        const cached = await getCachedEventsOffline();
        if (mounted) setEvents(cached);
      } finally {
        if (mounted) setLoadingEvents(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [effectiveOffline]);

  useEffect(() => {
    void refreshOfflineState();
  }, [refreshOfflineState]);

  useEffect(() => {
    if (browserOnline && !simulatedOffline) {
      void syncPendingReviews();
    }
  }, [browserOnline, simulatedOffline, syncPendingReviews]);

  const navItems: Array<{id: AppTab; label: string; icon: React.ReactNode}> = [
    {id: 'dashboard', label: 'Berita Event', icon: <Newspaper className="h-4 w-4" aria-hidden="true" />},
    {id: 'wisata', label: 'Peta Wisata', icon: <Compass className="h-4 w-4" aria-hidden="true" />},
    {id: 'olahraga', label: 'Sarana Olahraga', icon: <Dumbbell className="h-4 w-4" aria-hidden="true" />},
  ];

  const appShell = (
    <div className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900">
      {/* Required Google Maps Platform Demo Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs md:text-sm text-center sticky top-0 z-50">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Offline Connectivity Bar */}
      {effectiveOffline && (
        <div className="bg-amber-600 text-white px-4 py-1.5 text-xs font-medium text-center">
          {simulatedOffline
            ? 'Simulasi Lokasi Terpencil Aktif — Menggunakan peta vektor & data cache perangkat.'
            : 'Koneksi Terputus — Mode Luring aktif menggunakan data lokasi & rute tersimpan.'}
        </div>
      )}

      {/* Top Navigation Bar (Minimalist Translucent Hairline Header) */}
      <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 h-14 md:h-16">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="font-display text-lg font-extrabold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-md"
          >
            JelajahNusa
          </button>

          {/* Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Navigasi Utama">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                    active
                      ? 'border-emerald-800 text-neutral-950 font-semibold'
                      : 'border-transparent text-neutral-500 font-medium hover:text-neutral-900 hover:border-neutral-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Admin Access Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline md:hidden text-xs font-medium text-neutral-500 truncate">
              Kab. Hulu Sungai Utara
            </span>
            <button
              type="button"
              onClick={() => setAdminModalOpen(true)}
              disabled={effectiveOffline}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                isAdmin
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  : 'border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
              )}
              <span>{isAdmin ? 'Panel Admin' : 'Admin'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-24 md:pb-12">
        {activeTab === 'dashboard' && (
          <NewsDashboard
            events={events}
            loadingEvents={loadingEvents}
            onNavigate={setActiveTab}
            isAdmin={isAdmin}
            onEditEvent={handleOpenEditEvent}
          />
        )}

        {(activeTab === 'wisata' || activeTab === 'olahraga') && (
          <ExploreMapWorkspace
            mode={activeTab}
            isOffline={effectiveOffline}
            onOfflineDataChanged={() => void refreshOfflineState()}
            customPlaces={customPlaces}
            isAdmin={isAdmin}
            onOpenAdmin={() => setAdminModalOpen(true)}
            onEditPlace={handleOpenEditPlace}
            focusedPlace={focusedAdminPlace}
            onFocusedPlaceHandled={() => setFocusedAdminPlace(null)}
          />
        )}

        {activeTab === 'offline' && (
          <OfflineVaultView
            offlinePlaces={offlinePlaces}
            offlineRoutes={offlineRoutes}
            pendingReviews={pendingReviews}
            isBrowserOnline={browserOnline}
            simulatedOffline={simulatedOffline}
            onToggleSimulatedOffline={() => setSimulatedOffline((prev) => !prev)}
            onSyncPendingReviews={syncPendingReviews}
            onDataChanged={refreshOfflineState}
          />
        )}
      </main>

      {/* Admin Places, News & Reviews Management Modal */}
      <AdminPlacesModal
        isOpen={adminModalOpen}
        initialCategory={activeTab === 'olahraga' ? 'olahraga' : 'wisata'}
        initialSection={activeTab === 'dashboard' ? 'news' : 'places'}
        initialPlaceToEdit={placeToEdit}
        onClearInitialPlaceToEdit={() => setPlaceToEdit(null)}
        initialEventToEdit={eventToEdit}
        onClearInitialEventToEdit={() => setEventToEdit(null)}
        onClose={() => setAdminModalOpen(false)}
        user={authUser}
        isAdmin={isAdmin}
        authLoading={authLoading}
        authError={authError}
        onSignIn={handleAdminSignIn}
        onSignOut={handleAdminSignOut}
        customPlaces={customPlaces}
        onPlacesChanged={loadCustomPlaces}
        onSelectOnMap={(place) => {
          setActiveTab(place.category);
          setFocusedAdminPlace(place);
        }}
        events={events}
        onEventCreated={handleEventCreated}
        onEventUpdated={handleEventUpdated}
        onEventDeleted={handleEventDeleted}
      />

      {/* Clean Minimalist Footer */}
      <footer className="hidden md:block border-t border-neutral-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 lg:px-8 py-5 text-xs text-neutral-500">
          <p>
            JelajahNusa · Kabupaten Hulu Sungai Utara — Peta Wisata, Olahraga Publik &amp; Warta Kegiatan
          </p>
          <p>
            Layanan peta didukung oleh Google Maps Platform ·{' '}
            <a
              href="https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-neutral-800"
            >
              Ketentuan Layanan Google Maps
            </a>
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb-Friendly, <= 15% Viewport Height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-neutral-200/90 bg-white/92 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        aria-label="Navigasi Seluler"
      >
        <div className="grid grid-cols-3 h-14 items-center">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  active ? 'text-emerald-800 font-semibold' : 'text-neutral-500 font-medium'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-[96px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );

  return (
    <ErrorBoundary>
      <APIProvider
        apiKey={MAPS_API_KEY}
        language="id"
        region="ID"
        libraries={['places', 'routes', 'marker', 'geometry']}
      >
        {appShell}
      </APIProvider>
    </ErrorBoundary>
  );
}
