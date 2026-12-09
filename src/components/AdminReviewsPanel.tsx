import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  MessageSquare,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {CommunityReview} from '../types';
import {formatIndonesianDate} from '../lib/geo';
import {getAdminAuthHeaders} from '../lib/firebase';

export const AdminReviewsPanel: React.FC = () => {
  const [reviews, setReviews] = useState<CommunityReview[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingReview, setEditingReview] = useState<CommunityReview | null>(null);
  const [authorName, setAuthorName] = useState<string>('');
  const [rating, setRating] = useState<number>(5);
  const [visitMode, setVisitMode] = useState<'wisata' | 'olahraga'>('wisata');
  const [comment, setComment] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setFeedbackError(null);
    try {
      const res = await fetch('/api/reviews');
      if (!res.ok) {
        setFeedbackError('Gagal memuat daftar ulasan pengunjung.');
        return;
      }
      const data = (await res.json()) as {reviews?: CommunityReview[]};
      setReviews(data.reviews ?? []);
    } catch {
      setFeedbackError('Tidak dapat menghubungi server untuk memuat ulasan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter(
      (rev) =>
        rev.placeName.toLowerCase().includes(q) ||
        rev.authorName.toLowerCase().includes(q) ||
        rev.comment.toLowerCase().includes(q)
    );
  }, [reviews, searchQuery]);

  const startEdit = (rev: CommunityReview) => {
    setEditingReview(rev);
    setAuthorName(rev.authorName);
    setRating(rev.rating);
    setVisitMode(rev.visitMode);
    setComment(rev.comment);
    setFeedbackError(null);
    setFeedbackSuccess(null);
  };

  const resetEdit = () => {
    setEditingReview(null);
    setAuthorName('');
    setRating(5);
    setVisitMode('wisata');
    setComment('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReview) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);

    if (!authorName.trim() || !comment.trim()) {
      setFeedbackError('Nama pengunjung dan komentar ulasan wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch(`/api/reviews/${encodeURIComponent(editingReview.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          authorName: authorName.trim(),
          rating,
          visitMode,
          comment: comment.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        review?: CommunityReview;
        error?: string;
      };
      if (!res.ok || !data.review) {
        setFeedbackError(data.error ?? 'Gagal memperbarui ulasan pengunjung.');
        return;
      }
      setReviews((prev) => prev.map((r) => (r.id === data.review!.id ? data.review! : r)));
      setFeedbackSuccess(`Ulasan dari "${data.review.authorName}" pada ${data.review.placeName} berhasil diperbarui.`);
      resetEdit();
    } catch (err) {
      setFeedbackError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal terhubung ke server untuk memperbarui ulasan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rev: CommunityReview) => {
    setDeletingId(rev.id);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch(`/api/reviews/${encodeURIComponent(rev.id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        setFeedbackError(errBody.error ?? 'Gagal menghapus ulasan.');
        return;
      }
      setReviews((prev) => prev.filter((r) => r.id !== rev.id));
      if (editingReview?.id === rev.id) {
        resetEdit();
      }
      setFeedbackSuccess(`Ulasan dari "${rev.authorName}" berhasil dihapus.`);
    } catch (err) {
      setFeedbackError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal terhubung ke server untuk menghapus ulasan.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Edit Selected Review Form */}
      <form
        onSubmit={(e) => void handleSaveEdit(e)}
        className="lg:col-span-5 space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950">
              {editingReview ? 'Perbarui Ulasan Pengunjung' : 'Pilih Ulasan untuk Diedit'}
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500">
              {editingReview
                ? `Lokasi: ${editingReview.placeName}`
                : 'Klik tombol Edit pada salah satu ulasan warga di sebelah kanan untuk memperbarui nama, penilaian, kategori, atau isi komentar.'}
            </p>
          </div>
          {editingReview && (
            <button
              type="button"
              onClick={resetEdit}
              className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 underline cursor-pointer shrink-0"
            >
              Batal
            </button>
          )}
        </div>

        <div>
          <label htmlFor="adm-rev-author" className="block text-xs font-semibold text-neutral-700">
            Nama Pengunjung
          </label>
          <input
            id="adm-rev-author"
            type="text"
            maxLength={80}
            disabled={!editingReview}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Pilih ulasan di daftar..."
            className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none disabled:bg-neutral-100 disabled:text-neutral-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="block text-xs font-semibold text-neutral-700">Penilaian</span>
            <div className="mt-1 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  disabled={!editingReview}
                  onClick={() => setRating(star)}
                  className={`min-h-[36px] flex-1 rounded-lg border px-1.5 py-1 text-xs font-semibold tabular-nums cursor-pointer disabled:opacity-50 ${
                    rating >= star
                      ? 'border-amber-400 bg-amber-50 text-amber-800'
                      : 'border-neutral-300 bg-white text-neutral-500'
                  }`}
                >
                  ★{star}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="adm-rev-mode" className="block text-xs font-semibold text-neutral-700">
              Kategori Kunjungan
            </label>
            <select
              id="adm-rev-mode"
              disabled={!editingReview}
              value={visitMode}
              onChange={(e) => setVisitMode(e.target.value === 'olahraga' ? 'olahraga' : 'wisata')}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none disabled:bg-neutral-100"
            >
              <option value="wisata">Wisata</option>
              <option value="olahraga">Sarana Olahraga</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="adm-rev-comment" className="block text-xs font-semibold text-neutral-700">
            Isi Ulasan
          </label>
          <textarea
            id="adm-rev-comment"
            rows={4}
            maxLength={1000}
            disabled={!editingReview}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Isi ulasan pengunjung..."
            className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none disabled:bg-neutral-100 disabled:text-neutral-500"
          />
        </div>

        {feedbackError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {feedbackError}
          </p>
        )}
        {feedbackSuccess && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {feedbackSuccess}
          </p>
        )}

        <button
          type="submit"
          disabled={!editingReview || saving}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {saving ? 'Menyimpan...' : 'Simpan Perubahan Ulasan'}
        </button>
      </form>

      {/* Right Column: All Community Reviews */}
      <div className="lg:col-span-7 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Ulasan Pengunjung ({filteredReviews.length})
          </h3>
          <button
            type="button"
            onClick={() => void loadReviews()}
            disabled={loading}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama lokasi, pengulas, atau isi komentar..."
            className="min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-xl bg-neutral-100" />
            ))}
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center text-xs text-neutral-500">
            Belum ada ulasan pengunjung yang ditemukan.
          </div>
        ) : (
          <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
            {filteredReviews.map((rev) => (
              <div
                key={rev.id}
                className={`rounded-xl border bg-white p-3.5 space-y-2 transition-colors ${
                  editingReview?.id === rev.id
                    ? 'border-emerald-700 ring-1 ring-emerald-700/30'
                    : 'border-neutral-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-neutral-900 min-w-0">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span className="truncate">{rev.authorName}</span>
                    <span className="text-neutral-400">·</span>
                    <span className="text-[11px] font-medium text-emerald-800 truncate">
                      {rev.visitMode === 'olahraga' ? 'Olahraga' : 'Wisata'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-600 tabular-nums shrink-0">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                    {rev.rating}/5
                  </span>
                </div>

                <p className="text-xs font-semibold text-neutral-800 truncate">{rev.placeName}</p>
                <p className="text-xs text-neutral-600 leading-relaxed">{rev.comment}</p>
                <p className="text-[11px] text-neutral-500">{formatIndonesianDate(rev.createdAt)}</p>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-100 pt-2">
                  <button
                    type="button"
                    onClick={() => startEdit(rev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(rev)}
                    disabled={deletingId === rev.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    {deletingId === rev.id ? 'Menghapus...' : 'Hapus'}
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
