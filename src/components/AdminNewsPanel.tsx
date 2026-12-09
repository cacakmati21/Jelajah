import React, {useEffect, useState} from 'react';
import {
  FileText,
  Image as ImageIcon,
  Link2,
  Newspaper,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {EventDisplayMode, PeriodicEvent} from '../types';
import {formatIndonesianDate} from '../lib/geo';
import {getAdminAuthHeaders} from '../lib/firebase';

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

interface AdminNewsPanelProps {
  events: PeriodicEvent[];
  initialEventToEdit?: PeriodicEvent | null;
  onClearInitialEventToEdit?: () => void;
  onEventCreated: (event: PeriodicEvent) => void;
  onEventUpdated: (event: PeriodicEvent) => void;
  onEventDeleted: (eventId: string) => void;
}

export const AdminNewsPanel: React.FC<AdminNewsPanelProps> = ({
  events,
  initialEventToEdit = null,
  onClearInitialEventToEdit,
  onEventCreated,
  onEventUpdated,
  onEventDeleted,
}) => {
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState<PeriodicEvent['category']>('Olahraga Publik');
  const [formLocation, setFormLocation] = useState('');
  const [formOrganizer, setFormOrganizer] = useState('');
  const [formDate, setFormDate] = useState('2026-12-01');
  const [formSourceUrl, setFormSourceUrl] = useState('https://www.instagram.com/pariwisatahsu/');
  const [formDisplayMode, setFormDisplayMode] = useState<EventDisplayMode>('media-and-text');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formHighlightsText, setFormHighlightsText] = useState('');
  const [recentIgPosts, setRecentIgPosts] = useState<
    Array<{
      shortcode: string;
      postUrl: string;
      imageUrl?: string;
      caption: string;
      eventDate: string;
      isVideo: boolean;
    }>
  >([]);
  const [captionDraft, setCaptionDraft] = useState('');
  const [showCaptionHelper, setShowCaptionHelper] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [importingIg, setImportingIg] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const resetForm = () => {
    setEditingEventId(null);
    setFormTitle('');
    setFormSummary('');
    setFormContent('');
    setFormCategory('Olahraga Publik');
    setFormLocation('');
    setFormOrganizer('');
    setFormDate('2026-12-01');
    setFormImageUrl('');
    setFormHighlightsText('');
    setRecentIgPosts([]);
    setCaptionDraft('');
    setShowCaptionHelper(false);
    setFormDisplayMode('media-and-text');
    setFormSourceUrl('https://www.instagram.com/pariwisatahsu/');
    setImportNotice(null);
    setFormError(null);
  };

  const startEditEvent = (ev: PeriodicEvent) => {
    setEditingEventId(ev.id);
    setFormTitle(ev.title);
    setFormSummary(ev.summary);
    setFormContent(ev.content);
    setFormCategory(ev.category);
    setFormLocation(ev.locationLabel);
    setFormOrganizer(ev.organizer);
    setFormDate(ev.eventDate);
    setFormSourceUrl(ev.sourceUrl ?? '');
    setFormDisplayMode(ev.displayMode ?? (ev.imageUrl ? 'media-and-text' : 'text-only'));
    setFormImageUrl(ev.imageUrl ?? '');
    setFormHighlightsText((ev.highlights ?? []).join('\n'));
    setRecentIgPosts([]);
    setImportNotice(null);
    setFormError(null);
    setFormSuccess(null);
  };

  useEffect(() => {
    if (!initialEventToEdit) return;
    startEditEvent(initialEventToEdit);
    onClearInitialEventToEdit?.();
  }, [initialEventToEdit, onClearInitialEventToEdit]);

  const handleImportInstagram = async () => {
    setFormError(null);
    setFormSuccess(null);
    setImportNotice(null);
    setImportingIg(true);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch('/api/events/import-instagram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({url: formSourceUrl.trim() || 'https://www.instagram.com/pariwisatahsu/'}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        sourceUrl?: string;
        requiresManualInput?: boolean;
        recentPosts?: Array<{
          shortcode: string;
          postUrl: string;
          imageUrl?: string;
          caption: string;
          eventDate: string;
          isVideo: boolean;
        }>;
        extracted?: {
          title?: string;
          summary?: string;
          content?: string;
          category?: PeriodicEvent['category'];
          organizer?: string;
          locationLabel?: string;
          eventDate?: string;
          imageUrl?: string;
        };
      };
      if (!res.ok) {
        setFormError(data.error ?? 'Tautan Instagram tidak valid.');
        return;
      }
      if (data.sourceUrl) setFormSourceUrl(data.sourceUrl);
      if (Array.isArray(data.recentPosts)) {
        setRecentIgPosts(data.recentPosts);
      }
      if (data.extracted) {
        if (data.extracted.title) setFormTitle(data.extracted.title);
        if (data.extracted.summary) setFormSummary(data.extracted.summary);
        if (data.extracted.content) setFormContent(data.extracted.content);
        if (data.extracted.category) setFormCategory(data.extracted.category);
        if (data.extracted.eventDate) setFormDate(data.extracted.eventDate);
        if (data.extracted.imageUrl) {
          setFormImageUrl(data.extracted.imageUrl);
          if (formDisplayMode === 'text-only') {
            setFormDisplayMode('media-and-text');
          }
        }
        if (data.extracted.organizer && !formOrganizer.trim()) {
          setFormOrganizer(data.extracted.organizer);
        }
        if (data.extracted.locationLabel && !formLocation.trim()) {
          setFormLocation(data.extracted.locationLabel);
        }
      }
      if (data.requiresManualInput) {
        setShowCaptionHelper(true);
      }
      if (data.message) setImportNotice(data.message);
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal menghubungi server untuk membaca tautan Instagram.'
      );
    } finally {
      setImportingIg(false);
    }
  };

  const handleSelectRecentIgPost = (post: {
    shortcode: string;
    postUrl: string;
    imageUrl?: string;
    caption: string;
    eventDate: string;
  }) => {
    setFormSourceUrl(post.postUrl);
    if (post.imageUrl) {
      setFormImageUrl(post.imageUrl);
      if (formDisplayMode === 'text-only') {
        setFormDisplayMode('media-and-text');
      }
    }
    if (post.eventDate) setFormDate(post.eventDate);
    if (post.caption) {
      const firstSentence = post.caption.split(/[.!?\n]/)[0]?.trim() ?? '';
      setFormTitle(
        (firstSentence.length >= 8 && firstSentence.length <= 120 ? firstSentence : post.caption).slice(0, 140)
      );
      setFormSummary(post.caption.slice(0, 240));
      setFormContent(post.caption.slice(0, 1500));
    } else {
      setFormTitle(`Bidang Pariwisata Kab. HSU — Dokumentasi Kegiatan (${post.eventDate})`);
      setFormSummary(
        `Dokumentasi terbaru dari akun resmi Bidang Pariwisata Kab. HSU (@pariwisatahsu) pada ${post.eventDate}.`
      );
      setFormContent(
        `Publikasi kegiatan dari Bidang Pariwisata Kab. HSU (@pariwisatahsu) di Instagram (${post.postUrl}).`
      );
    }
    if (!formOrganizer.trim()) setFormOrganizer('Bidang Pariwisata Kab. HSU (@pariwisatahsu)');
    if (!formLocation.trim()) setFormLocation('Kab. Hulu Sungai Utara');
  };

  const handleParseCaptionText = () => {
    const cleaned = captionDraft.trim();
    if (!cleaned) return;
    const lines = cleaned
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const firstLine = lines[0] ?? cleaned;
    const inferredTitle = firstLine.replace(/^[#•\-\s]+/, '').slice(0, 120);
    setFormTitle(inferredTitle);
    setFormSummary(cleaned.slice(0, 240));
    setFormContent(cleaned.slice(0, 1500));
    const lower = cleaned.toLowerCase();
    if (/(olahraga|lari|senam|stadion|gor|turnamen|basket|badminton|sepak\s*bola|bike|gowes|sepeda|popda)/.test(lower)) {
      setFormCategory('Olahraga Publik');
    } else if (/(wisata|festival|candi|budaya|rawa|danau|kerbau|expo|siring|kuliner|pariwisata)/.test(lower)) {
      setFormCategory('Wisata');
    } else {
      setFormCategory('Komunitas');
    }
    if (!formOrganizer.trim()) setFormOrganizer('Disporapar HSU (@pariwisatahsu)');
    if (!formLocation.trim()) setFormLocation('Kab. Hulu Sungai Utara');
    setImportNotice('Teks caption berhasil diolah ke kolom berita.');
    setShowCaptionHelper(false);
  };

  const handleUploadMediaFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    if (file.size > 3.8 * 1024 * 1024) {
      setFormError('Ukuran gambar maksimal 3,8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setUploadingImage(true);
      try {
        const authHeaders = await getAdminAuthHeaders();
        const res = await fetch('/api/events/upload-media', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({dataUrl: reader.result}),
        });
        const data = (await res.json().catch(() => ({}))) as {imageUrl?: string; error?: string};
        if (!res.ok || !data.imageUrl) {
          setFormError(data.error ?? 'Gagal mengunggah gambar.');
          return;
        }
        setFormImageUrl(data.imageUrl);
        if (formDisplayMode === 'text-only') {
          setFormDisplayMode('media-and-text');
        }
      } catch (err) {
        setFormError(
          err instanceof Error && err.message
            ? err.message
            : 'Tidak dapat mengunggah gambar ke server.'
        );
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    const effectiveSummary =
      formSummary.trim() || (formDisplayMode === 'image-only' ? formTitle.trim() : '');
    if (!formTitle.trim() || !effectiveSummary) {
      setFormError('Mohon lengkapi judul dan ringkasan kegiatan.');
      return;
    }

    setSubmitting(true);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const safeSource = safeExternalUrl(formSourceUrl);
      const highlights = formHighlightsText
        .split(/\n+/)
        .map((h) => h.trim())
        .filter(Boolean)
        .slice(0, 4);

      const payload = {
        title: formTitle.trim(),
        summary: effectiveSummary,
        content: formContent.trim() || effectiveSummary,
        category: formCategory,
        locationLabel: formLocation.trim() || 'Kab. Hulu Sungai Utara',
        organizer: formOrganizer.trim() || 'Bidang Pariwisata Kab. HSU',
        eventDate: formDate,
        sourceUrl: safeSource ?? '',
        sourceLabel: safeSource ? 'Instagram @pariwisatahsu' : undefined,
        displayMode: formDisplayMode,
        imageUrl: formDisplayMode === 'text-only' ? '' : formImageUrl || '',
        highlights: highlights.length > 0 ? highlights : undefined,
      };

      const isEditing = Boolean(editingEventId);
      const endpoint = isEditing
        ? `/api/events/${encodeURIComponent(editingEventId!)}`
        : '/api/events';

      const res = await fetch(endpoint, {
        method: isEditing ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        setFormError(errBody.error ?? 'Gagal menyimpan laporan kegiatan.');
        return;
      }

      const data = (await res.json()) as {event: PeriodicEvent};
      if (isEditing) {
        onEventUpdated(data.event);
        setFormSuccess(`Berita "${data.event.title}" berhasil diperbarui.`);
      } else {
        onEventCreated(data.event);
        setFormSuccess(`Berita "${data.event.title}" berhasil diterbitkan ke portal berita.`);
      }
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Tidak dapat terhubung ke server untuk menyimpan laporan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEvent = async (ev: PeriodicEvent) => {
    setDeletingId(ev.id);
    setFormError(null);
    setFormSuccess(null);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch(`/api/events/${encodeURIComponent(ev.id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        setFormError(errBody.error ?? 'Gagal menghapus berita.');
        return;
      }
      onEventDeleted(ev.id);
      if (editingEventId === ev.id) {
        resetForm();
      }
      setFormSuccess(`Berita "${ev.title}" berhasil dihapus.`);
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal terhubung ke server untuk menghapus berita.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Import IG & Create/Edit News Form */}
      <form
        onSubmit={(e) => void handleSaveEvent(e)}
        className="lg:col-span-7 space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950">
              {editingEventId ? 'Edit Berita / Warta Kegiatan' : 'Ambil Berita @pariwisatahsu / Catat Laporan'}
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500">
              {editingEventId
                ? 'Perbarui judul, isi laporan, kategori, lokasi, pelaksana, atau foto dokumentasi berita terpilih.'
                : 'Tarik berita dari postingan Instagram atau catat laporan kegiatan baru untuk diterbitkan di Portal Berita Daerah.'}
            </p>
          </div>
          {editingEventId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 underline cursor-pointer shrink-0"
            >
              Batal Edit
            </button>
          )}
        </div>

        {/* Instagram @pariwisatahsu Importer Box */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Link2
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <input
                id="evt-ig-url"
                aria-label="Tautan Berita Instagram"
                type="url"
                value={formSourceUrl}
                onChange={(e) => setFormSourceUrl(e.target.value)}
                placeholder="https://www.instagram.com/p/... atau /pariwisatahsu/"
                className="min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white py-2 pl-8 pr-3 text-xs text-neutral-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleImportInstagram()}
              disabled={importingIg}
              className="min-h-[40px] rounded-xl bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {importingIg ? 'Mengambil...' : 'Tarik Data'}
            </button>
          </div>
          <p className="text-[11px] text-neutral-600 leading-relaxed">
            Tempel tautan postingan spesifik dari @pariwisatahsu (/p/... atau /reel/...) untuk menarik foto &amp; teks berita secara otomatis.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setShowCaptionHelper((prev) => !prev)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
            >
              <FileText className="h-3 w-3" aria-hidden="true" />
              {showCaptionHelper ? 'Tutup Tempel Teks IG' : 'Tempel Teks Caption IG'}
            </button>
            {formDisplayMode !== 'text-only' && (
              <label className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer">
                <Upload className="h-3 w-3" aria-hidden="true" />
                {uploadingImage ? 'Mengunggah...' : 'Unggah Foto / Poster IG'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadMediaFile}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          {showCaptionHelper && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-white p-2.5">
              <textarea
                rows={3}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Salin lalu tempel teks caption dari postingan @pariwisatahsu di sini..."
                className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 focus:border-emerald-700 focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParseCaptionText}
                  className="min-h-[34px] rounded-lg bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Olah Teks ke Formulir
                </button>
              </div>
            </div>
          )}

          {importNotice && (
            <p className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-emerald-900 border border-emerald-200">
              {importNotice}
            </p>
          )}

          {recentIgPosts.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-semibold text-emerald-950">
                Pilih Postingan dari @pariwisatahsu:
              </p>
              <div className="grid grid-cols-3 gap-2">
                {recentIgPosts.map((post) => {
                  const isPicked = formSourceUrl === post.postUrl;
                  return (
                    <button
                      key={post.shortcode}
                      type="button"
                      onClick={() => handleSelectRecentIgPost(post)}
                      className={`overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                        isPicked
                          ? 'border-emerald-700 ring-2 ring-emerald-700/30 bg-white'
                          : 'border-neutral-200 bg-white hover:border-emerald-400'
                      }`}
                    >
                      {post.imageUrl ? (
                        <img
                          src={post.imageUrl}
                          alt={`Postingan ${post.shortcode}`}
                          className="h-16 w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-full items-center justify-center bg-neutral-100 text-[10px] text-neutral-500">
                          Teks IG
                        </div>
                      )}
                      <div className="p-1.5">
                        <p className="truncate text-[10px] font-semibold text-neutral-800">
                          {post.eventDate}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Format Konten Selector */}
        <div>
          <p className="block text-xs font-medium text-neutral-700">Format Berita yang Ditampilkan</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-neutral-100 p-1">
            {([
              {id: 'media-and-text', label: 'Gambar & Teks', icon: ImageIcon},
              {id: 'image-only', label: 'Foto / Poster', icon: Upload},
              {id: 'text-only', label: 'Teks Saja', icon: FileText},
            ] as const).map((opt) => {
              const Icon = opt.icon;
              const active = formDisplayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormDisplayMode(opt.id)}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-emerald-950 shadow-xs font-semibold'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {formImageUrl && formDisplayMode !== 'text-only' && (
          <div className="relative overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
            <img
              src={formImageUrl}
              alt="Pratinjau gambar berita"
              className="h-36 w-full object-contain"
            />
            <button
              type="button"
              onClick={() => setFormImageUrl('')}
              className="absolute right-2 top-2 rounded-lg bg-neutral-950/75 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-neutral-950 cursor-pointer"
            >
              Hapus Gambar
            </button>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-title">
            Judul Kegiatan
          </label>
          <input
            id="evt-title"
            type="text"
            maxLength={140}
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Contoh: Kerja Bakti Jalur Wisata Rawa Paminggir"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-cat">
              Kategori
            </label>
            <select
              id="evt-cat"
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value as PeriodicEvent['category'])}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
            >
              <option value="Olahraga Publik">Olahraga Publik</option>
              <option value="Wisata">Wisata</option>
              <option value="Komunitas">Komunitas</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-date">
              Tanggal Pelaksanaan
            </label>
            <input
              id="evt-date"
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-loc">
              Lokasi Kegiatan
            </label>
            <input
              id="evt-loc"
              type="text"
              maxLength={120}
              value={formLocation}
              onChange={(e) => setFormLocation(e.target.value)}
              placeholder="Contoh: Kec. Amuntai Tengah, Kab. HSU"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-org">
              Pelaksana / Penyelenggara
            </label>
            <input
              id="evt-org"
              type="text"
              maxLength={100}
              value={formOrganizer}
              onChange={(e) => setFormOrganizer(e.target.value)}
              placeholder="Contoh: Bidang Pariwisata Kab. HSU"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-sum">
            Ringkasan Berita
          </label>
          <textarea
            id="evt-sum"
            rows={2}
            maxLength={280}
            value={formSummary}
            onChange={(e) => setFormSummary(e.target.value)}
            placeholder="Ringkasan singkat hasil kegiatan yang telah terlaksana..."
            className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-body">
            Laporan Lengkap (Opsional)
          </label>
          <textarea
            id="evt-body"
            rows={3}
            maxLength={1600}
            value={formContent}
            onChange={(e) => setFormContent(e.target.value)}
            placeholder="Detail jalannya acara, fasilitas yang diperbaiki, atau rencana tindak lanjut..."
            className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-700" htmlFor="evt-highlights">
            Poin Capaian (Opsional, pisahkan per baris)
          </label>
          <textarea
            id="evt-highlights"
            rows={2}
            value={formHighlightsText}
            onChange={(e) => setFormHighlightsText(e.target.value)}
            placeholder="Dokumentasi kegiatan resmi daerah&#10;Fasilitas siap digunakan pengunjung"
            className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        {formError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {formError}
          </p>
        )}
        {formSuccess && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {formSuccess}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || uploadingImage}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {editingEventId ? (
            <Save className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting
            ? 'Menyimpan...'
            : editingEventId
              ? 'Simpan Perubahan Berita'
              : 'Terbitkan Laporan'}
        </button>
      </form>

      {/* Right Column: Published News List with Edit / Delete */}
      <div className="lg:col-span-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950 flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Berita Terbit ({events.length})
          </h3>
        </div>

        {events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center text-xs text-neutral-500">
            Belum ada berita kegiatan yang diterbitkan.
          </div>
        ) : (
          <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1">
            {events.map((ev) => (
              <div
                key={ev.id}
                className={`rounded-xl border bg-white p-3.5 space-y-2 transition-colors ${
                  editingEventId === ev.id ? 'border-emerald-700 ring-1 ring-emerald-700/30' : 'border-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                  <span className="font-semibold text-emerald-800">{ev.category}</span>
                  <span>{formatIndonesianDate(ev.eventDate)}</span>
                </div>
                <h4 className="font-display text-sm font-bold text-neutral-950 line-clamp-2">
                  {ev.title}
                </h4>
                <p className="text-xs text-neutral-600 line-clamp-2">{ev.summary}</p>
                <p className="text-[11px] text-neutral-500 truncate">
                  {ev.locationLabel} · {ev.organizer}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-100 pt-2">
                  <button
                    type="button"
                    onClick={() => startEditEvent(ev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteEvent(ev)}
                    disabled={deletingId === ev.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    {deletingId === ev.id ? 'Menghapus...' : 'Hapus'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
