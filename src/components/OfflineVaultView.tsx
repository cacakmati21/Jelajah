import React, {useEffect, useState} from 'react';
import {
  CloudOff,
  Compass,
  RefreshCw,
  Route as RouteIcon,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {CachedPlace, CachedRoute, CommunityReview, LatLngPoint} from '../types';
import {formatDistance, formatDuration} from '../lib/geo';
import {
  clearAllOfflineData,
  daysRemainingInCache,
  removeOfflinePlace,
  removeOfflineRoute,
} from '../lib/offlineDb';
import {OfflineVectorNavigator} from './OfflineVectorNavigator';

interface OfflineVaultViewProps {
  offlinePlaces: CachedPlace[];
  offlineRoutes: CachedRoute[];
  pendingReviews: CommunityReview[];
  isBrowserOnline: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  onSyncPendingReviews: () => Promise<void>;
  onDataChanged: () => Promise<void>;
}

export const OfflineVaultView: React.FC<OfflineVaultViewProps> = ({
  offlinePlaces,
  offlineRoutes,
  pendingReviews,
  isBrowserOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  onSyncPendingReviews,
  onDataChanged,
}) => {
  const [selectedPlace, setSelectedPlace] = useState<CachedPlace | null>(offlinePlaces[0] ?? null);
  const [selectedRoute, setSelectedRoute] = useState<CachedRoute | null>(offlineRoutes[0] ?? null);
  const [userPosition, setUserPosition] = useState<LatLngPoint | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!selectedPlace && offlinePlaces.length > 0) {
      setSelectedPlace(offlinePlaces[0]);
    }
    if (!selectedRoute && offlineRoutes.length > 0) {
      setSelectedRoute(offlineRoutes[0]);
    }
  }, [offlinePlaces, offlineRoutes, selectedPlace, selectedRoute]);

  const handleRequestGps = () => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserPosition({lat: pos.coords.latitude, lng: pos.coords.longitude}),
      () => undefined,
      {enableHighAccuracy: true, timeout: 8000}
    );
  };

  const handleDeletePlace = async (id: string) => {
    await removeOfflinePlace(id);
    if (selectedPlace?.id === id) setSelectedPlace(null);
    await onDataChanged();
  };

  const handleDeleteRoute = async (id: string) => {
    await removeOfflineRoute(id);
    if (selectedRoute?.id === id) setSelectedRoute(null);
    await onDataChanged();
  };

  const handleClearAll = async () => {
    await clearAllOfflineData();
    setSelectedPlace(null);
    setSelectedRoute(null);
    await onDataChanged();
  };

  return (
    <section className="space-y-6">
      {/* Header & Remote Mode Switch */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-800">
              Dukungan Akses Lokasi Terpencil (Luring / Offline)
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Brankas Peta &amp; Navigasi Vektor Offline
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Simpan destinasi wisata, fasilitas olahraga, dan jalur rute sebelum menuju area minim sinyal. Data tersimpan aman di perangkat selama maksimal 30 hari.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSimulatedOffline}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                simulatedOffline
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-stone-300 bg-white text-slate-800 hover:bg-stone-100'
              }`}
            >
              {simulatedOffline ? (
                <>
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Simulasi Terpencil: Aktif
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  Uji Mode Terpencil (Offline)
                </>
              )}
            </button>

            {(offlinePlaces.length > 0 || offlineRoutes.length > 0) && (
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Bersihkan Cache
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Offline Vector Map & Compass Navigator */}
      <OfflineVectorNavigator
        places={offlinePlaces}
        selectedPlace={selectedPlace}
        onSelectPlace={(p) => {
          setSelectedPlace(p);
          const matchingRoute = offlineRoutes.find((r) => r.placeId === p.id);
          if (matchingRoute) setSelectedRoute(matchingRoute);
        }}
        activeRoute={selectedRoute}
        userPosition={userPosition}
        onRequestGps={handleRequestGps}
      />

      {/* Saved Places & Routes Management */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Cached Destinations & Sports Facilities */}
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Compass className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Lokasi Tersimpan ({offlinePlaces.length})
            </h3>
          </div>
          {offlinePlaces.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">
              Belum ada destinasi atau lapangan yang disimpan. Buka tab Peta Wisata atau Sarana Olahraga lalu pilih Simpan untuk Offline.
            </p>
          ) : (
            <div className="divide-y divide-stone-100 max-h-[340px] overflow-y-auto">
              {offlinePlaces.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-start justify-between gap-3 p-4 ${
                    selectedPlace?.id === p.id ? 'bg-emerald-50/50' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(p)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                    <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">{p.address}</p>
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      {p.category === 'olahraga' ? 'Olahraga Publik' : 'Wisata'} · Sisa masa simpan{' '}
                      {daysRemainingInCache(p.cachedAt)} hari
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePlace(p.id)}
                    aria-label={`Hapus ${p.name} dari penyimpanan offline`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cached Routes + Pending Review Sync Queue */}
        <div className="space-y-6">
          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="border-b border-stone-200 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <RouteIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Rute Offline Tersimpan ({offlineRoutes.length})
              </h3>
            </div>
            {offlineRoutes.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">
                Belum ada rute tersimpan. Hitung rute perjalanan di Peta Wisata atau Sarana Olahraga, lalu tekan Simpan Rute Offline.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 max-h-[220px] overflow-y-auto">
                {offlineRoutes.map((rt) => (
                  <div
                    key={rt.id}
                    className={`flex items-start justify-between gap-3 p-4 ${
                      selectedRoute?.id === rt.id ? 'bg-emerald-50/50' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedRoute(rt)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-sm font-bold text-slate-900 truncate">
                        Rute ke {rt.destinationName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {formatDistance(rt.distanceMeters)} · {formatDuration(rt.durationSeconds)} ·{' '}
                        {rt.steps.length} langkah panduan
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoute(rt.id)}
                      aria-label={`Hapus rute ke ${rt.destinationName}`}
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CloudOff className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  Antrean Ulasan Offline ({pendingReviews.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Ulasan yang ditulis saat di wilayah tanpa sinyal akan otomatis disinkronkan saat koneksi kembali.
                </p>
              </div>
              {pendingReviews.length > 0 && isBrowserOnline && !simulatedOffline && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={async () => {
                    setSyncing(true);
                    await onSyncPendingReviews();
                    setSyncing(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Sinkronkan
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
