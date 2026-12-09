import React, {useMemo, useState} from 'react';
import {Compass, LocateFixed, Navigation, Route as RouteIcon, CheckCircle2} from 'lucide-react';
import type {CachedPlace, CachedRoute, LatLngPoint} from '../types';
import {
  bearingToIndonesianDirection,
  calculateBearingDegrees,
  formatDistance,
  formatDuration,
  haversineDistanceMeters,
} from '../lib/geo';

interface OfflineVectorNavigatorProps {
  places: CachedPlace[];
  selectedPlace: CachedPlace | null;
  onSelectPlace: (place: CachedPlace) => void;
  activeRoute: CachedRoute | null;
  userPosition: LatLngPoint | null;
  onRequestGps: () => void;
}

export const OfflineVectorNavigator: React.FC<OfflineVectorNavigatorProps> = ({
  places,
  selectedPlace,
  onSelectPlace,
  activeRoute,
  userPosition,
  onRequestGps,
}) => {
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [simProgress, setSimProgress] = useState<number>(0);

  // Determine active position (GPS, simulated position along offline route, or route origin)
  const effectiveOrigin: LatLngPoint | null = useMemo(() => {
    if (activeRoute && activeRoute.path.length > 1 && simProgress > 0) {
      const idx = Math.min(
        activeRoute.path.length - 1,
        Math.floor((simProgress / 100) * (activeRoute.path.length - 1))
      );
      return activeRoute.path[idx] ?? null;
    }
    return userPosition ?? activeRoute?.origin ?? places[0]?.location ?? null;
  }, [activeRoute, simProgress, userPosition, places]);

  // Project coordinates to a clean 640x400 topographic SVG viewport
  const projection = useMemo(() => {
    const allPoints: LatLngPoint[] = [
      ...places.map((p) => p.location),
      ...(activeRoute?.path ?? []),
    ];
    if (effectiveOrigin) allPoints.push(effectiveOrigin);

    if (allPoints.length === 0) {
      return null;
    }

    let minLat = allPoints[0].lat;
    let maxLat = allPoints[0].lat;
    let minLng = allPoints[0].lng;
    let maxLng = allPoints[0].lng;

    for (const pt of allPoints) {
      if (pt.lat < minLat) minLat = pt.lat;
      if (pt.lat > maxLat) maxLat = pt.lat;
      if (pt.lng < minLng) minLng = pt.lng;
      if (pt.lng > maxLng) maxLng = pt.lng;
    }

    const latSpan = Math.max(0.015, maxLat - minLat);
    const lngSpan = Math.max(0.015, maxLng - minLng);
    const padLat = latSpan * 0.16;
    const padLng = lngSpan * 0.16;

    const toSvg = (pt: LatLngPoint) => {
      const x = ((pt.lng - (minLng - padLng)) / (lngSpan + padLng * 2)) * 640;
      const y = (1 - (pt.lat - (minLat - padLat)) / (latSpan + padLat * 2)) * 380;
      return {x, y};
    };

    return {toSvg};
  }, [places, activeRoute, effectiveOrigin]);

  const targetPoint = selectedPlace?.location ?? activeRoute?.destination ?? null;
  const compassInfo = useMemo(() => {
    if (!effectiveOrigin || !targetPoint) return null;
    const dist = haversineDistanceMeters(effectiveOrigin, targetPoint);
    const deg = calculateBearingDegrees(effectiveOrigin, targetPoint);
    return {
      distanceMeters: dist,
      bearingDeg: Math.round(deg),
      directionLabel: bearingToIndonesianDirection(deg),
    };
  }, [effectiveOrigin, targetPoint]);

  const routeSvgPoints = useMemo(() => {
    if (!projection || !activeRoute || activeRoute.path.length === 0) return '';
    return activeRoute.path
      .map((pt) => {
        const {x, y} = projection.toSvg(pt);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [projection, activeRoute]);

  return (
    <div className="flex flex-col rounded-xl border border-stone-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-stone-50 px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-amber-800">
            Mode Peta Vektor Luring (Offline) · Lokasi Terpencil
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            Menampilkan koordinat, jalur rute, dan kompas arah tersimpan tanpa koneksi seluler.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestGps}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LocateFixed className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          Perbarui GPS Lokal
        </button>
      </div>

      {places.length === 0 && !activeRoute ? (
        <div className="flex min-h-[380px] flex-col items-center justify-center p-8 text-center">
          <Compass className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            Belum Ada Peta atau Rute Offline Tersimpan
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-600">
            Saat berada di area dengan sinyal internet, pilih destinasi wisata atau sarana olahraga lalu tekan tombol Simpan Offline agar tetap bisa dinavigasi di wilayah terpencil.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 relative bg-slate-900 p-4">
            <svg
              viewBox="0 0 640 380"
              className="w-full h-[320px] sm:h-[380px] rounded-lg bg-slate-950 border border-slate-800"
              role="img"
              aria-label="Peta vektor luring koordinat tujuan dan jalur rute"
            >
              {/* Topographic reference grid */}
              <defs>
                <pattern id="offlineGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="rgba(148, 163, 184, 0.12)"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="640" height="380" fill="url(#offlineGrid)" />

              {/* Saved route polyline */}
              {routeSvgPoints && (
                <polyline
                  points={routeSvgPoints}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Line of sight from user to selected target */}
              {projection && effectiveOrigin && targetPoint && (
                (() => {
                  const p1 = projection.toSvg(effectiveOrigin);
                  const p2 = projection.toSvg(targetPoint);
                  return (
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke="#FBBF24"
                      strokeWidth="1.5"
                      strokeDasharray="5 5"
                    />
                  );
                })()
              )}

              {/* Cached places */}
              {projection &&
                places.map((p) => {
                  const {x, y} = projection.toSvg(p.location);
                  const isSelected = selectedPlace?.id === p.id;
                  return (
                    <g
                      key={p.id}
                      onClick={() => onSelectPlace(p)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={x}
                        cy={y}
                        r={isSelected ? 11 : 7}
                        fill={isSelected ? '#10B981' : '#38BDF8'}
                        stroke="#0F172A"
                        strokeWidth="2.5"
                      />
                      <text
                        x={x}
                        y={y - 14}
                        textAnchor="middle"
                        fill="#E2E8F0"
                        fontSize="11"
                        fontWeight={isSelected ? '700' : '500'}
                      >
                        {p.name.length > 22 ? `${p.name.slice(0, 22)}…` : p.name}
                      </text>
                    </g>
                  );
                })}

              {/* User live / simulated position */}
              {projection && effectiveOrigin && (
                (() => {
                  const {x, y} = projection.toSvg(effectiveOrigin);
                  return (
                    <g>
                      <circle cx={x} cy={y} r="14" fill="rgba(251, 191, 36, 0.25)" />
                      <circle cx={x} cy={y} r="6.5" fill="#FBBF24" stroke="#0F172A" strokeWidth="2" />
                    </g>
                  );
                })()
              )}
            </svg>

            {compassInfo && (
              <div className="mt-3 grid grid-cols-3 gap-3 rounded-lg border border-slate-800 bg-slate-950/80 px-4 py-3 text-white">
                <div>
                  <p className="text-[11px] text-slate-400">Jarak Garis Lurus</p>
                  <p className="text-base font-bold tabular-nums text-emerald-400">
                    {formatDistance(compassInfo.distanceMeters)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Arah Kompas</p>
                  <p className="text-base font-bold tabular-nums">
                    {compassInfo.bearingDeg}° {compassInfo.directionLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Koordinat GPS</p>
                  <p className="font-mono text-xs tabular-nums text-slate-200 mt-1">
                    {effectiveOrigin
                      ? `${effectiveOrigin.lat.toFixed(4)}, ${effectiveOrigin.lng.toFixed(4)}`
                      : '-'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-stone-200 p-4 flex flex-col justify-between">
            {activeRoute ? (
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <RouteIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      Panduan Rute Tersimpan
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {activeRoute.destinationName} · {formatDistance(activeRoute.distanceMeters)} ·{' '}
                      {formatDuration(activeRoute.durationSeconds)}
                    </p>
                  </div>
                </div>

                {activeRoute.path.length > 1 && (
                  <div className="mt-3 rounded-lg bg-stone-50 p-3 border border-stone-200">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Simulasi Posisi di Jalur Offline</span>
                      <span className="font-mono tabular-nums">{simProgress}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={simProgress}
                      onChange={(e) => setSimProgress(Number(e.target.value))}
                      className="mt-2 w-full accent-emerald-700 cursor-pointer"
                      aria-label="Simulasi posisi perjalanan offline"
                    />
                  </div>
                )}

                <div className="mt-3 max-h-[260px] overflow-y-auto space-y-2 pr-1">
                  {activeRoute.steps.length === 0 ? (
                    <p className="text-xs text-slate-600 py-4">
                      Gunakan arah kompas dan garis jalur vektor di samping untuk menuju titik tujuan.
                    </p>
                  ) : (
                    activeRoute.steps.map((step) => {
                      const done = !!completedSteps[step.index];
                      return (
                        <button
                          key={step.index}
                          type="button"
                          onClick={() =>
                            setCompletedSteps((prev) => ({
                              ...prev,
                              [step.index]: !prev[step.index],
                            }))
                          }
                          className={`w-full text-left flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors cursor-pointer ${
                            done
                              ? 'border-emerald-200 bg-emerald-50/70 text-slate-500'
                              : 'border-stone-200 bg-white text-slate-800 hover:bg-stone-50'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              done ? 'text-emerald-700' : 'text-slate-300'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-medium ${done ? 'line-through' : ''}`}>
                              {step.instruction}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {formatDistance(step.distanceMeters)} ·{' '}
                              {formatDuration(step.durationSeconds)}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start justify-center h-full py-6">
                <Navigation className="h-6 w-6 text-emerald-700" aria-hidden="true" />
                <h4 className="mt-2 text-sm font-bold text-slate-900">
                  Pilih Titik di Peta Vektor
                </h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Ketuk penanda lokasi pada peta vektor untuk melihat jarak garis lurus dan arah kompas dari posisi Anda, atau buka rute yang sudah disimpan di menu Akses Terpencil.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
