import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Dumbbell,
  ExternalLink,
  ImageOff,
  MapPin,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import type {AppTab, PeriodicEvent} from '../types';
import {formatIndonesianDate} from '../lib/geo';
import {PWAInstallButton} from './PWAInstallButton';

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

interface NewsDashboardProps {
  events: PeriodicEvent[];
  loadingEvents: boolean;
  onNavigate: (tab: AppTab) => void;
  isAdmin?: boolean;
  onEditEvent?: (event: PeriodicEvent) => void;
}

export const NewsDashboard: React.FC<NewsDashboardProps> = ({
  events,
  loadingEvents,
  onNavigate,
  isAdmin = false,
  onEditEvent,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<PeriodicEvent | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const readerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedEvent) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedEvent(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedEvent]);

  useEffect(() => {
    if (selectedEvent && readerRef.current) {
      readerRef.current.scrollTo({top: 0, behavior: 'auto'});
    }
  }, [selectedEvent]);

  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return events.filter((ev) => {
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.locationLabel.toLowerCase().includes(q) ||
        ev.organizer.toLowerCase().includes(q)
      );
    });
  }, [events, searchTerm]);

  const isSearching = searchTerm.trim().length > 0;
  const leadEvent = !isSearching && filteredEvents.length > 0 ? filteredEvents[0] : null;
  const wireEvents = !isSearching ? filteredEvents.slice(1, 5) : [];
  const remainingEvents = !isSearching ? filteredEvents.slice(5) : filteredEvents;

  const selectedIndex = useMemo(() => {
    if (!selectedEvent) return -1;
    return filteredEvents.findIndex((ev) => ev.id === selectedEvent.id);
  }, [filteredEvents, selectedEvent]);

  const prevEvent = selectedIndex > 0 ? filteredEvents[selectedIndex - 1] : null;
  const nextEvent =
    selectedIndex >= 0 && selectedIndex < filteredEvents.length - 1
      ? filteredEvents[selectedIndex + 1]
      : null;

  const markImageBroken = (id: string) => {
    setBrokenImages((prev) => (prev[id] ? prev : {...prev, [id]: true}));
  };

  const renderNewsCard = (ev: PeriodicEvent) => {
    const mode = ev.displayMode ?? (ev.imageUrl ? 'media-and-text' : 'text-only');
    const hasImage = mode !== 'text-only' && Boolean(ev.imageUrl);
    const isBroken = brokenImages[ev.id];
    return (
      <article
        key={ev.id}
        className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-200/90 bg-white transition-all hover:border-neutral-300 hover:shadow-sm"
      >
        {hasImage && (
          <button
            type="button"
            onClick={() => setSelectedEvent(ev)}
            className="relative flex w-full items-center justify-center overflow-hidden bg-neutral-100/75 aspect-[4/3] p-1.5 cursor-pointer text-left"
            aria-label={`Baca berita ${ev.title}`}
          >
            {!isBroken ? (
              <img
                src={ev.imageUrl}
                alt={ev.title}
                referrerPolicy="no-referrer"
                onError={() => markImageBroken(ev.id)}
                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 text-neutral-400">
                <ImageOff className="h-5 w-5" aria-hidden="true" />
                <span className="text-xs">Gambar tidak tersedia</span>
              </div>
            )}
          </button>
        )}
        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span>{formatIndonesianDate(ev.eventDate)}</span>
              {mode === 'text-only' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-neutral-600">Berita Teks</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedEvent(ev)}
              className="mt-2 block w-full text-left cursor-pointer"
            >
              <h3 className="font-display text-base sm:text-lg font-bold text-neutral-950 leading-snug transition-colors group-hover:text-emerald-800">
                {ev.title}
              </h3>
            </button>
            {mode !== 'image-only' && (
              <p
                className={`mt-2 text-sm text-neutral-600 leading-relaxed ${
                  mode === 'text-only'
                    ? 'rounded-xl bg-neutral-50 p-3.5 text-neutral-700 line-clamp-5'
                    : 'line-clamp-3'
                }`}
              >
                {ev.summary}
              </p>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-neutral-100 pt-3">
            <div className="text-xs text-neutral-500 truncate">
              <span>{ev.locationLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedEvent(ev)}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Baca Selengkapnya
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Compact News Portal Masthead & Toolbar */}
      <section className="rounded-2xl border border-neutral-200/90 bg-white px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wide text-emerald-800">
              Kabupaten Hulu Sungai Utara · Kalimantan Selatan
            </p>
            <h1
              className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 leading-tight"
              style={{textWrap: 'balance'}}
            >
              Portal Berita &amp; Warta Kegiatan Daerah
            </h1>
            <p className="max-w-2xl text-sm text-neutral-600 leading-relaxed">
              Liputan terkini agenda pariwisata, kegiatan olahraga warga, serta informasi lapangan se-Kabupaten Hulu Sungai Utara.
            </p>
          </div>

          {/* Quick Portal Actions */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('wisata')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Peta Wisata
            </button>
            <button
              type="button"
              onClick={() => onNavigate('olahraga')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Dumbbell className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Sarana Olahraga
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* Search Bar */}
        <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-neutral-100 pt-4">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari judul berita, lokasi, atau kegiatan..."
              className="min-h-[44px] w-full rounded-xl border border-neutral-200 bg-neutral-50/70 py-2 pl-10 pr-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Main News Front Page */}
      <section className="space-y-6 sm:space-y-8" aria-label="Daftar Berita Daerah">
        {loadingEvents ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 h-[420px] animate-pulse rounded-2xl bg-neutral-200/70" />
              <div className="lg:col-span-4 h-[420px] animate-pulse rounded-2xl bg-neutral-200/70" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-80 animate-pulse rounded-2xl bg-neutral-200/70" />
              ))}
            </div>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-neutral-800">
              Tidak ada berita yang sesuai dengan kata kunci pencarian Anda.
            </p>
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="mt-3 min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
            >
              Tampilkan Semua Berita
            </button>
          </div>
        ) : isSearching ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <p className="text-sm font-semibold text-neutral-900">
                Menampilkan {filteredEvents.length} berita untuk &ldquo;{searchTerm.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
              >
                Reset Pencarian
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {remainingEvents.map((ev) => renderNewsCard(ev))}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Tier 1 + Tier 2: Front-Page Lead Headline (8 cols) + Terkini Wire (4 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {leadEvent && (() => {
                const mode = leadEvent.displayMode ?? (leadEvent.imageUrl ? 'media-and-text' : 'text-only');
                const hasImage = mode !== 'text-only' && Boolean(leadEvent.imageUrl);
                const isBroken = brokenImages[leadEvent.id];

                return (
                  <article className="lg:col-span-8 group flex flex-col overflow-hidden rounded-2xl border border-neutral-200/90 bg-white transition-all hover:border-neutral-300 hover:shadow-sm">
                    {hasImage && (
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(leadEvent)}
                        className="relative flex w-full items-center justify-center overflow-hidden bg-neutral-100/80 aspect-[16/10] sm:aspect-[16/9] p-2 cursor-pointer text-left"
                        aria-label={`Baca berita utama ${leadEvent.title}`}
                      >
                        {!isBroken ? (
                          <img
                            src={leadEvent.imageUrl}
                            alt={leadEvent.title}
                            referrerPolicy="no-referrer"
                            onError={() => markImageBroken(leadEvent.id)}
                            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.01]"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 text-neutral-400">
                            <ImageOff className="h-6 w-6" aria-hidden="true" />
                            <span className="text-xs">Dokumentasi tidak tersedia</span>
                          </div>
                        )}
                      </button>
                    )}

                    <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                          <span className="font-semibold text-emerald-800">Berita Utama</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatIndonesianDate(leadEvent.eventDate)}</span>
                          {mode === 'text-only' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-neutral-600">Berita Teks</span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(leadEvent)}
                          className="mt-2.5 block w-full text-left cursor-pointer"
                        >
                          <h2
                            className="font-display text-xl sm:text-2xl lg:text-[1.75rem] font-extrabold text-neutral-950 leading-snug transition-colors group-hover:text-emerald-800"
                            style={{textWrap: 'balance'}}
                          >
                            {leadEvent.title}
                          </h2>
                        </button>
                        {mode !== 'image-only' && (
                          <p
                            className={`mt-3 text-sm sm:text-[15px] text-neutral-600 leading-relaxed ${
                              mode === 'text-only'
                                ? 'rounded-xl bg-neutral-50 p-4 text-neutral-700 line-clamp-6'
                                : 'line-clamp-3'
                            }`}
                          >
                            {leadEvent.summary}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
                        <div className="text-xs text-neutral-500 truncate">
                          <span>{leadEvent.locationLabel}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(leadEvent)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Baca Selengkapnya
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })()}

              {/* Terkini Wire Sidebar */}
              {wireEvents.length > 0 && (
                <aside className="lg:col-span-4 flex flex-col overflow-hidden rounded-2xl border border-neutral-200/90 bg-white">
                  <div className="flex items-center justify-between border-b border-neutral-200/80 px-5 py-4">
                    <h2 className="font-display text-base font-bold text-neutral-950">
                      Berita Terkini
                    </h2>
                    <span className="text-xs text-neutral-500 tabular-nums">
                      {wireEvents.length} pilihan
                    </span>
                  </div>

                  <div className="flex-1 divide-y divide-neutral-100">
                    {wireEvents.map((ev, index) => {
                      const mode = ev.displayMode ?? (ev.imageUrl ? 'media-and-text' : 'text-only');
                      const hasThumb = mode !== 'text-only' && Boolean(ev.imageUrl) && !brokenImages[ev.id];
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="group flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-neutral-50 cursor-pointer"
                        >
                          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-800 pt-0.5 shrink-0">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-display text-sm font-bold text-neutral-950 leading-snug line-clamp-2 transition-colors group-hover:text-emerald-800">
                              {ev.title}
                            </p>
                            <p className="text-xs text-neutral-500 truncate">
                              {formatIndonesianDate(ev.eventDate)} · {ev.locationLabel}
                            </p>
                          </div>
                          {hasThumb && (
                            <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-neutral-100 p-0.5">
                              <img
                                src={ev.imageUrl}
                                alt={ev.title}
                                referrerPolicy="no-referrer"
                                onError={() => markImageBroken(ev.id)}
                                className="h-full w-full object-contain"
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </aside>
              )}
            </div>

            {/* Tier 3: Berita Lainnya Grid */}
            {remainingEvents.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between border-b border-neutral-200/90 pb-3">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-neutral-950">
                    Berita Lainnya
                  </h2>
                  <span className="text-xs text-neutral-500 tabular-nums">
                    {remainingEvents.length} berita
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {remainingEvents.map((ev) => renderNewsCard(ev))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Full-Screen 1-Viewport News Article Reader */}
      {selectedEvent && (() => {
        const mode = selectedEvent.displayMode ?? (selectedEvent.imageUrl ? 'media-and-text' : 'text-only');
        const hasImage = mode !== 'text-only' && Boolean(selectedEvent.imageUrl);
        const isBroken = brokenImages[selectedEvent.id];
        const paragraphs = (selectedEvent.content || selectedEvent.summary)
          .split(/\n+/)
          .map((p) => p.trim())
          .filter(Boolean);
        const showDeck =
          Boolean(selectedEvent.summary) &&
          selectedEvent.content.trim() !== selectedEvent.summary.trim();

        return (
          <div
            ref={readerRef}
            role="dialog"
            aria-modal="true"
            aria-label={selectedEvent.title}
            className="fixed inset-0 z-50 h-dvh w-screen overflow-y-auto bg-white text-neutral-900"
          >
            {/* Sticky Full-Screen Reader Top Bar */}
            <header className="sticky top-0 z-20 border-b border-neutral-200/90 bg-white/95 backdrop-blur-md">
              <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 sm:px-3 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Kembali ke Berita</span>
                </button>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  {isAdmin && onEditEvent && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedEvent;
                        setSelectedEvent(null);
                        onEditEvent(target);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                      <span className="hidden sm:inline">Edit Berita</span>
                    </button>
                  )}
                  {selectedIndex >= 0 && (
                    <div className="hidden sm:flex items-center gap-1 text-xs text-neutral-500 tabular-nums mr-1">
                      <span>{selectedIndex + 1}</span>
                      <span>/</span>
                      <span>{filteredEvents.length}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => prevEvent && setSelectedEvent(prevEvent)}
                    disabled={!prevEvent}
                    aria-label="Berita sebelumnya"
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-neutral-200 text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nextEvent && setSelectedEvent(nextEvent)}
                    disabled={!nextEvent}
                    aria-label="Berita selanjutnya"
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-neutral-200 text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    aria-label="Tutup tampilan berita"
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-neutral-100 text-neutral-700 transition-colors hover:bg-neutral-200 hover:text-neutral-950 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </header>

            {/* Full-Screen Editorial Reading Canvas */}
            <article className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-[calc(3rem+env(safe-area-inset-bottom))]">
              {/* Article Headline & Metadata Header */}
              <div className="border-b border-neutral-200 pb-6">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-neutral-500">
                  <span className="font-semibold text-emerald-800">
                    {selectedEvent.sourceLabel ?? 'Warta Hulu Sungai Utara'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatIndonesianDate(selectedEvent.eventDate)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-neutral-600">
                    <MapPin className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    {selectedEvent.locationLabel}
                  </span>
                </div>

                <h1
                  className="mt-3 font-display text-2xl sm:text-3xl lg:text-[2.35rem] font-extrabold tracking-tight text-neutral-950 leading-[1.2]"
                  style={{textWrap: 'balance'}}
                >
                  {selectedEvent.title}
                </h1>

                {showDeck && (
                  <p className="mt-3.5 max-w-3xl text-base sm:text-lg text-neutral-600 leading-relaxed">
                    {selectedEvent.summary}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-neutral-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    Pelaksana: <strong className="font-semibold text-neutral-800">{selectedEvent.organizer}</strong>
                  </span>
                </div>
              </div>

              {/* Article Media + Reading Body */}
              {hasImage ? (
                <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
                  <figure className="lg:col-span-6">
                    <div className="flex w-full items-center justify-center overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100/80 p-2 sm:p-3">
                      {!isBroken ? (
                        <img
                          src={selectedEvent.imageUrl}
                          alt={selectedEvent.title}
                          referrerPolicy="no-referrer"
                          onError={() => markImageBroken(selectedEvent.id)}
                          className="max-h-[58vh] lg:max-h-[70vh] w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-64 flex-col items-center justify-center gap-2 text-neutral-400">
                          <ImageOff className="h-7 w-7" aria-hidden="true" />
                          <span className="text-xs">Dokumentasi tidak tersedia</span>
                        </div>
                      )}
                    </div>
                    <figcaption className="mt-2.5 text-xs text-neutral-500">
                      Dokumentasi: {selectedEvent.sourceLabel ?? selectedEvent.organizer} · {selectedEvent.locationLabel}
                    </figcaption>
                  </figure>

                  <div className="lg:col-span-6 space-y-5">
                    <div className="space-y-4">
                      {paragraphs.map((para, idx) => (
                        <p
                          key={`${selectedEvent.id}-p-${idx}`}
                          className="text-[15px] sm:text-base text-neutral-800 leading-[1.8]"
                        >
                          {para}
                        </p>
                      ))}
                    </div>

                    {selectedEvent.highlights.length > 0 && (
                      <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-5">
                        <h2 className="font-display text-sm font-bold text-neutral-950">
                          Capaian &amp; Catatan Pelaksanaan
                        </h2>
                        <ul className="mt-2.5 space-y-2 text-sm text-neutral-700 list-disc pl-5 leading-relaxed">
                          {selectedEvent.highlights.map((hl) => (
                            <li key={hl}>{hl}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {safeExternalUrl(selectedEvent.sourceUrl) && (
                      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-2">
                        <a
                          href={safeExternalUrl(selectedEvent.sourceUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 px-4 py-2 text-xs sm:text-sm font-semibold text-neutral-800 hover:bg-neutral-100"
                        >
                          <ExternalLink className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          Buka Sumber ({selectedEvent.sourceLabel ?? 'Instagram @pariwisatahsu'})
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-7 max-w-2xl space-y-6">
                  <div className="space-y-4">
                    {paragraphs.map((para, idx) => (
                      <p
                        key={`${selectedEvent.id}-p-${idx}`}
                        className="text-base sm:text-[17px] text-neutral-800 leading-[1.85]"
                      >
                        {para}
                      </p>
                    ))}
                  </div>

                  {selectedEvent.highlights.length > 0 && (
                    <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-5">
                      <h2 className="font-display text-sm font-bold text-neutral-950">
                        Capaian &amp; Catatan Pelaksanaan
                      </h2>
                      <ul className="mt-2.5 space-y-2 text-sm text-neutral-700 list-disc pl-5 leading-relaxed">
                        {selectedEvent.highlights.map((hl) => (
                          <li key={hl}>{hl}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-2">
                    {safeExternalUrl(selectedEvent.sourceUrl) && (
                      <a
                        href={safeExternalUrl(selectedEvent.sourceUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 px-4 py-2 text-xs sm:text-sm font-semibold text-neutral-800 hover:bg-neutral-100"
                      >
                        <ExternalLink className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                        Buka Sumber ({selectedEvent.sourceLabel ?? 'Instagram @pariwisatahsu'})
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const targetTab: AppTab =
                          selectedEvent.category === 'Olahraga Publik' ? 'olahraga' : 'wisata';
                        setSelectedEvent(null);
                        onNavigate(targetTab);
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-900 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-950 cursor-pointer"
                    >
                      <Compass className="h-4 w-4" aria-hidden="true" />
                      Cari Lokasi Serupa di Peta
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Reader Navigation (Prev / Next Article) */}
              {(prevEvent || nextEvent) && (
                <nav
                  aria-label="Navigasi antar berita"
                  className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-neutral-200 pt-6"
                >
                  {prevEvent ? (
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(prevEvent)}
                      className="group flex flex-col items-start rounded-2xl border border-neutral-200 p-4 text-left transition-colors hover:border-neutral-300 hover:bg-neutral-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500">
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Berita Sebelumnya
                      </span>
                      <span className="mt-1 font-display text-sm font-bold text-neutral-950 line-clamp-2 group-hover:text-emerald-800">
                        {prevEvent.title}
                      </span>
                    </button>
                  ) : (
                    <div className="hidden sm:block" />
                  )}

                  {nextEvent && (
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(nextEvent)}
                      className="group flex flex-col items-end rounded-2xl border border-neutral-200 p-4 text-right transition-colors hover:border-neutral-300 hover:bg-neutral-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500">
                        Berita Selanjutnya
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="mt-1 font-display text-sm font-bold text-neutral-950 line-clamp-2 group-hover:text-emerald-800">
                        {nextEvent.title}
                      </span>
                    </button>
                  )}
                </nav>
              )}
            </article>
          </div>
        );
      })()}
    </div>
  );
};
