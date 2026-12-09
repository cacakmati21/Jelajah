import React, {useEffect, useMemo, useState} from 'react';
import {AdvancedMarker, Map as GoogleMap, Pin} from '@vis.gl/react-google-maps';
import type {User} from 'firebase/auth';
import {
  Check,
  Compass,
  Dumbbell,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Newspaper,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {CachedPlace, CustomPlaceInput, PeriodicEvent} from '../types';
import {HSU_HUBS} from '../types';
import {
  createCustomPlace,
  deleteCustomPlace,
  upsertCustomPlace,
} from '../lib/customPlacesService';
import {getAdminAuthHeaders} from '../lib/firebase';
import {AdminNewsPanel} from './AdminNewsPanel';
import {AdminReviewsPanel} from './AdminReviewsPanel';

interface AdminPlacesModalProps {
  isOpen: boolean;
  initialCategory: 'wisata' | 'olahraga';
  initialSection?: 'places' | 'news' | 'reviews';
  initialPlaceToEdit?: CachedPlace | null;
  onClearInitialPlaceToEdit?: () => void;
  initialEventToEdit?: PeriodicEvent | null;
  onClearInitialEventToEdit?: () => void;
  onClose: () => void;
  user: User | null;
  isAdmin: boolean;
  authLoading: boolean;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  customPlaces: CachedPlace[];
  onPlacesChanged: () => Promise<void>;
  onSelectOnMap: (place: CachedPlace) => void;
  events: PeriodicEvent[];
  onEventCreated: (event: PeriodicEvent) => void;
  onEventUpdated: (event: PeriodicEvent) => void;
  onEventDeleted: (eventId: string) => void;
}

const WISATA_SUBCATEGORIES = [
  'Semua Wisata',
  'Alam & Taman',
  'Budaya & Sejarah',
  'Rekreasi Keluarga',
];

const OLAHRAGA_SUBCATEGORIES = [
  'Semua Sarana',
  'Lapangan & GOR',
  'Pusat Kebugaran',
  'Lintasan & Taman',
];

const FACILITY_PRESETS: Record<'wisata' | 'olahraga', string[]> = {
  wisata: [
    'Area parkir gratis',
    'Toilet umum',
    'Mushola',
    'Gazebo & tempat duduk',
    'Kantin / UMKM lokal',
    'Akses ramah kursi roda',
    'Spot foto utama',
    'Dermaga / akses perahu',
  ],
  olahraga: [
    'Area parkir gratis',
    'Toilet & ruang ganti',
    'Penerangan malam',
    'Tribun penonton',
    'Lintasan lari / jogging',
    'Air minum / kantin',
    'Mushola',
    'Akses ramah kursi roda',
  ],
};

export const AdminPlacesModal: React.FC<AdminPlacesModalProps> = ({
  isOpen,
  initialCategory,
  initialSection = 'places',
  initialPlaceToEdit = null,
  onClearInitialPlaceToEdit,
  initialEventToEdit = null,
  onClearInitialEventToEdit,
  onClose,
  user,
  isAdmin,
  authLoading,
  authError,
  onSignIn,
  onSignOut,
  customPlaces,
  onPlacesChanged,
  onSelectOnMap,
  events,
  onEventCreated,
  onEventUpdated,
  onEventDeleted,
}) => {
  const [adminSection, setAdminSection] = useState<'places' | 'news' | 'reviews'>(initialSection);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isEditingExternal, setIsEditingExternal] = useState<boolean>(false);
  const [category, setCategory] = useState<'wisata' | 'olahraga'>(initialCategory);
  const [subCategory, setSubCategory] = useState<string>(
    initialCategory === 'wisata' ? WISATA_SUBCATEGORIES[1] : OLAHRAGA_SUBCATEGORIES[1]
  );
  const [name, setName] = useState<string>('');
  const [kecamatanId, setKecamatanId] = useState<string>('amuntai-tengah');
  const [villageLabel, setVillageLabel] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [latStr, setLatStr] = useState<string>('-2.4177');
  const [lngStr, setLngStr] = useState<string>('115.2494');
  const [businessStatus, setBusinessStatus] = useState<
    'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY'
  >('OPERATIONAL');
  const [openingHours, setOpeningHours] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [website, setWebsite] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [facilities, setFacilities] = useState<string[]>([]);
  const [customFacility, setCustomFacility] = useState<string>('');

  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<'all' | 'wisata' | 'olahraga'>('all');

  useEffect(() => {
    if (!isOpen) return;
    if (!initialPlaceToEdit && !initialEventToEdit && !editingId) {
      setAdminSection(initialSection);
      setCategory(initialCategory);
      setSubCategory(
        initialCategory === 'wisata' ? WISATA_SUBCATEGORIES[1] : OLAHRAGA_SUBCATEGORIES[1]
      );
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, initialCategory, initialSection, onClose]);

  const activeHub = useMemo(
    () => HSU_HUBS.find((h) => h.id === kecamatanId) ?? HSU_HUBS[1],
    [kecamatanId]
  );

  const subCategoryOptions =
    category === 'wisata' ? WISATA_SUBCATEGORIES : OLAHRAGA_SUBCATEGORIES;

  const parsedCoord = useMemo(() => {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {lat, lng};
    }
    return activeHub.center;
  }, [latStr, lngStr, activeHub.center]);

  const filteredCustomPlaces = useMemo(() => {
    if (listFilter === 'all') return customPlaces;
    return customPlaces.filter((p) => p.category === listFilter);
  }, [customPlaces, listFilter]);

  const resetForm = (nextCategory: 'wisata' | 'olahraga' = category) => {
    setEditingId(null);
    setIsEditingExternal(false);
    setCategory(nextCategory);
    setSubCategory(
      nextCategory === 'wisata' ? WISATA_SUBCATEGORIES[1] : OLAHRAGA_SUBCATEGORIES[1]
    );
    setName('');
    setKecamatanId('amuntai-tengah');
    setVillageLabel('');
    setAddress('');
    setLatStr('-2.4177');
    setLngStr('115.2494');
    setBusinessStatus('OPERATIONAL');
    setOpeningHours('');
    setPhone('');
    setWebsite('');
    setPhotoUrl('');
    setSummary('');
    setFacilities([]);
    setCustomFacility('');
    setFormError(null);
  };

  const handleSwitchCategory = (nextCat: 'wisata' | 'olahraga') => {
    setCategory(nextCat);
    const options = nextCat === 'wisata' ? WISATA_SUBCATEGORIES : OLAHRAGA_SUBCATEGORIES;
    if (!options.includes(subCategory)) {
      setSubCategory(options[1]);
    }
    setFacilities((prev) => prev.filter((f) => FACILITY_PRESETS[nextCat].includes(f)));
  };

  const handleKecamatanChange = (nextId: string) => {
    setKecamatanId(nextId);
    setVillageLabel('');
    const hub = HSU_HUBS.find((h) => h.id === nextId);
    if (hub && !editingId) {
      setLatStr(hub.center.lat.toFixed(5));
      setLngStr(hub.center.lng.toFixed(5));
    }
  };

  const toggleFacility = (item: string) => {
    setFacilities((prev) => {
      if (prev.includes(item)) return prev.filter((x) => x !== item);
      if (prev.length >= 8) return prev;
      return [...prev, item];
    });
  };

  const handleAddCustomFacility = () => {
    const clean = customFacility.trim().slice(0, 60);
    if (!clean) return;
    if (!facilities.includes(clean) && facilities.length < 8) {
      setFacilities((prev) => [...prev, clean]);
    }
    setCustomFacility('');
  };

  const handleUseMyGps = () => {
    if (!('geolocation' in navigator)) {
      setFormError('Perangkat tidak mendukung pembacaan GPS.');
      return;
    }
    setFormError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatStr(pos.coords.latitude.toFixed(6));
        setLngStr(pos.coords.longitude.toFixed(6));
      },
      () => {
        setFormError('Gagal membaca koordinat GPS saat ini. Silakan klik titik di peta mini.');
      },
      {enableHighAccuracy: true, timeout: 8000}
    );
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    if (file.size > 3.8 * 1024 * 1024) {
      setFormError('Ukuran foto maksimal 3,8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setUploadingPhoto(true);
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
          setFormError(data.error ?? 'Gagal mengunggah foto.');
          return;
        }
        setPhotoUrl(data.imageUrl);
      } catch (err) {
        setFormError(
          err instanceof Error && err.message
            ? err.message
            : 'Gagal menghubungi server untuk mengunggah foto.'
        );
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const startEditPlace = (place: CachedPlace) => {
    const subOpts = place.category === 'wisata' ? WISATA_SUBCATEGORIES : OLAHRAGA_SUBCATEGORIES;
    const matchedSub = subOpts.includes(place.subCategory) ? place.subCategory : subOpts[0];
    const addrLower = (place.address || '').toLowerCase();
    const matchedHub =
      (place.kecamatanId && HSU_HUBS.find((h) => h.id === place.kecamatanId)) ||
      HSU_HUBS.find((h) => addrLower.includes(h.shortName.toLowerCase())) ||
      HSU_HUBS[1];

    setEditingId(place.id);
    setIsEditingExternal(!place.isAdminManaged);
    setCategory(place.category);
    setSubCategory(matchedSub);
    setName(place.name);
    setKecamatanId(matchedHub.id);
    setVillageLabel(place.villageLabel || '');
    setAddress(place.address);
    setLatStr(place.location.lat.toFixed(6));
    setLngStr(place.location.lng.toFixed(6));
    setBusinessStatus(
      place.businessStatus === 'CLOSED_TEMPORARILY' || place.businessStatus === 'CLOSED_PERMANENTLY'
        ? place.businessStatus
        : 'OPERATIONAL'
    );
    setOpeningHours(
      (place.openingHoursSummary || place.weekdayDescriptions?.join(' · ') || '').slice(0, 300)
    );
    setPhone((place.nationalPhoneNumber || '').slice(0, 30));
    setWebsite((place.websiteUri || '').slice(0, 400));
    setPhotoUrl((place.photoUrl || '').slice(0, 800));
    setSummary((place.editorialSummary || '').slice(0, 800));
    setFacilities((place.facilityHighlights || []).slice(0, 8));
    setFormError(null);
    setFormSuccess(null);
  };

  useEffect(() => {
    if (!isOpen || !initialPlaceToEdit) return;
    setAdminSection('places');
    startEditPlace(initialPlaceToEdit);
    onClearInitialPlaceToEdit?.();
  }, [isOpen, initialPlaceToEdit, onClearInitialPlaceToEdit]);

  useEffect(() => {
    if (!isOpen || !initialEventToEdit) return;
    setAdminSection('news');
  }, [isOpen, initialEventToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setFormError(null);
    setFormSuccess(null);

    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (name.trim().length < 2) {
      setFormError('Nama tempat wisata atau sarana olahraga minimal 2 karakter.');
      return;
    }
    if (address.trim().length < 3) {
      setFormError('Alamat lengkap wajib diisi.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setFormError('Koordinat Latitude dan Longitude tidak valid.');
      return;
    }

    const payload: CustomPlaceInput = {
      name: name.trim(),
      category,
      subCategory,
      kecamatanId: activeHub.id,
      kecamatanName: activeHub.shortName,
      villageLabel: villageLabel.trim(),
      address: address.trim(),
      lat,
      lng,
      editorialSummary: summary.trim(),
      openingHoursSummary: openingHours.trim(),
      nationalPhoneNumber: phone.trim(),
      websiteUri: website.trim(),
      photoUrl: photoUrl.trim(),
      facilityHighlights: facilities,
      businessStatus,
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await upsertCustomPlace(editingId, payload, user);
        setFormSuccess(
          isEditingExternal
            ? `Pembaruan data "${payload.name}" telah disimpan ke direktori admin.`
            : `Data "${payload.name}" berhasil diperbarui.`
        );
      } else {
        await createCustomPlace(payload, user);
        setFormSuccess(
          `${payload.category === 'wisata' ? 'Destinasi wisata' : 'Sarana olahraga'} "${payload.name}" berhasil ditambahkan.`
        );
      }
      await onPlacesChanged();
      resetForm(category);
    } catch {
      setFormError('Gagal menyimpan data ke basis data. Pastikan akun memiliki akses admin terverifikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (place: CachedPlace) => {
    setDeletingId(place.id);
    setFormError(null);
    setFormSuccess(null);
    try {
      await deleteCustomPlace(place.id);
      if (editingId === place.id) {
        resetForm(category);
      }
      await onPlacesChanged();
      setFormSuccess(`"${place.name}" telah dihapus dari daftar.`);
    } catch {
      setFormError('Gagal menghapus data lokasi.');
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/60 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Panel Admin Kelola Daftar Wisata dan Sarana Olahraga"
    >
      <div className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
              {isAdmin ? (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Lock className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-neutral-950 truncate">
                Panel Admin — Lokasi &amp; Berita Daerah
              </h2>
              <p className="text-xs text-neutral-500 truncate">
                Kabupaten Hulu Sungai Utara · Kelola daftar wisata, sarana olahraga, dan warta berita
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel admin"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-700 hover:bg-neutral-200 hover:text-neutral-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {authLoading ? (
            <div className="py-16 text-center text-sm text-neutral-500">
              Memeriksa status masuk admin...
            </div>
          ) : !user ? (
            <div className="mx-auto max-w-md rounded-2xl border border-neutral-200 bg-neutral-50 p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-900 text-white">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-neutral-950">
                  Masuk sebagai Admin
                </h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Gunakan akun Google Admin yang terdaftar untuk menambah, memperbarui, atau menghapus daftar tempat wisata serta sarana dan prasarana olahraga.
                </p>
              </div>
              {authError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {authError}
                </p>
              )}
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-950 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Masuk dengan Google (Admin)
              </button>
            </div>
          ) : !isAdmin ? (
            <div className="mx-auto max-w-md rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-neutral-950">
                  Akses Dibatasi untuk Admin
                </h3>
                <p className="text-sm text-neutral-700 leading-relaxed">
                  Akun <strong>{user.email}</strong> tidak terdaftar sebagai administrator. Silakan keluar dan masuk menggunakan akun admin resmi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Keluar &amp; Ganti Akun
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Signed-in Admin Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-950">
                  <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>
                    Masuk sebagai Admin:{' '}
                    <strong className="font-semibold">{user.displayName || user.email}</strong>
                    {user.displayName && user.email ? ` (${user.email})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Keluar
                </button>
              </div>

              {/* Admin Section Switcher: Wisata & Olahraga / Berita / Ulasan */}
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 pb-3">
                <button
                  type="button"
                  onClick={() => setAdminSection('places')}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    adminSection === 'places'
                      ? 'border-emerald-800 bg-emerald-900 text-white'
                      : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Wisata &amp; Sarana Olahraga
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection('news')}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    adminSection === 'news'
                      ? 'border-emerald-800 bg-emerald-900 text-white'
                      : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <Newspaper className="h-4 w-4" aria-hidden="true" />
                  Ambil / Catat Berita
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection('reviews')}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    adminSection === 'reviews'
                      ? 'border-emerald-800 bg-emerald-900 text-white'
                      : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  Ulasan Pengunjung
                </button>
              </div>

              {adminSection === 'news' ? (
                <AdminNewsPanel
                  events={events}
                  initialEventToEdit={initialEventToEdit}
                  onClearInitialEventToEdit={onClearInitialEventToEdit}
                  onEventCreated={onEventCreated}
                  onEventUpdated={onEventUpdated}
                  onEventDeleted={onEventDeleted}
                />
              ) : adminSection === 'reviews' ? (
                <AdminReviewsPanel />
              ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Add / Edit Form */}
                <form
                  onSubmit={(e) => void handleSubmit(e)}
                  className="lg:col-span-7 space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
                    <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950">
                      {editingId ? 'Edit Data Lokasi' : 'Tambah Daftar Lokasi Baru'}
                    </h3>
                    {editingId && (
                      <button
                        type="button"
                        onClick={() => resetForm(category)}
                        className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 underline cursor-pointer"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>

                  {/* Primary Category Toggle */}
                  <div>
                    <span className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Kategori Direktori
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchCategory('wisata')}
                        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          category === 'wisata'
                            ? 'border-emerald-800 bg-emerald-900 text-white'
                            : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        <Compass className="h-4 w-4" aria-hidden="true" />
                        Daftar Wisata
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchCategory('olahraga')}
                        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          category === 'olahraga'
                            ? 'border-emerald-800 bg-emerald-900 text-white'
                            : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        <Dumbbell className="h-4 w-4" aria-hidden="true" />
                        Sarana &amp; Prasarana Olahraga
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label htmlFor="adm-name" className="block text-xs font-semibold text-neutral-700">
                        {category === 'wisata' ? 'Nama Tempat Wisata' : 'Nama Sarana / Prasarana Olahraga'} *
                      </label>
                      <input
                        id="adm-name"
                        type="text"
                        required
                        maxLength={140}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={
                          category === 'wisata'
                            ? 'Contoh: Wisata Rawa Danau Panggang'
                            : 'Contoh: GOR Pangeran Suryanata Amuntai'
                        }
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="adm-subcat" className="block text-xs font-semibold text-neutral-700">
                        Jenis / Sub-Kategori *
                      </label>
                      <select
                        id="adm-subcat"
                        value={subCategory}
                        onChange={(e) => setSubCategory(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      >
                        {subCategoryOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="adm-status" className="block text-xs font-semibold text-neutral-700">
                        Status Operasional
                      </label>
                      <select
                        id="adm-status"
                        value={businessStatus}
                        onChange={(e) =>
                          setBusinessStatus(
                            e.target.value as 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY'
                          )
                        }
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      >
                        <option value="OPERATIONAL">Beroperasi Normal</option>
                        <option value="CLOSED_TEMPORARILY">Tutup Sementara</option>
                        <option value="CLOSED_PERMANENTLY">Tutup Permanen</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="adm-kec" className="block text-xs font-semibold text-neutral-700">
                        Kecamatan *
                      </label>
                      <select
                        id="adm-kec"
                        value={kecamatanId}
                        onChange={(e) => handleKecamatanChange(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      >
                        {HSU_HUBS.map((hub) => (
                          <option key={hub.id} value={hub.id}>
                            Kec. {hub.shortName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="adm-village" className="block text-xs font-semibold text-neutral-700">
                        Desa / Kelurahan (Opsional)
                      </label>
                      <select
                        id="adm-village"
                        value={villageLabel}
                        onChange={(e) => setVillageLabel(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      >
                        <option value="">Umum se-Kecamatan</option>
                        {activeHub.villages.map((v) => {
                          const label = `${v.type === 'Kelurahan' ? 'Kel.' : 'Desa'} ${v.name}`;
                          return (
                            <option key={label} value={label}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="adm-address" className="block text-xs font-semibold text-neutral-700">
                        Alamat Lengkap *
                      </label>
                      <input
                        id="adm-address"
                        type="text"
                        required
                        maxLength={240}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Contoh: Jl. Negara Dipa, Kel. Sungai Malang, Kec. Amuntai Tengah, Kab. HSU"
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Interactive Coordinate Picker */}
                  <div className="rounded-xl border border-neutral-200 bg-white p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-neutral-800">
                        Titik Koordinat Peta (Klik di peta atau isi manual)
                      </p>
                      <button
                        type="button"
                        onClick={handleUseMyGps}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                      >
                        <LocateFixed className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                        Gunakan GPS Saya
                      </button>
                    </div>

                    <div className="h-44 w-full overflow-hidden rounded-lg border border-neutral-200">
                      <GoogleMap
                        defaultCenter={parsedCoord}
                        center={parsedCoord}
                        defaultZoom={13}
                        gestureHandling="greedy"
                        mapId="DEMO_MAP_ID"
                        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                        onClick={(ev) => {
                          const clicked = ev.detail.latLng;
                          if (clicked) {
                            setLatStr(clicked.lat.toFixed(6));
                            setLngStr(clicked.lng.toFixed(6));
                          }
                        }}
                        className="h-full w-full"
                      >
                        <AdvancedMarker position={parsedCoord} title={name || 'Titik Lokasi'}>
                          <Pin
                            background={category === 'olahraga' ? '#2563EB' : '#059669'}
                            borderColor="#FFFFFF"
                            glyphColor="#FFFFFF"
                          />
                        </AdvancedMarker>
                      </GoogleMap>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="adm-lat" className="block text-[11px] font-medium text-neutral-600">
                          Latitude *
                        </label>
                        <input
                          id="adm-lat"
                          type="number"
                          step="any"
                          required
                          value={latStr}
                          onChange={(e) => setLatStr(e.target.value)}
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1 font-mono text-xs text-neutral-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="adm-lng" className="block text-[11px] font-medium text-neutral-600">
                          Longitude *
                        </label>
                        <input
                          id="adm-lng"
                          type="number"
                          step="any"
                          required
                          value={lngStr}
                          onChange={(e) => setLngStr(e.target.value)}
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1 font-mono text-xs text-neutral-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Additional Profile Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="adm-hours" className="block text-xs font-semibold text-neutral-700">
                        Jam Operasional (Opsional)
                      </label>
                      <input
                        id="adm-hours"
                        type="text"
                        maxLength={300}
                        value={openingHours}
                        onChange={(e) => setOpeningHours(e.target.value)}
                        placeholder="Senin–Minggu, 07.00–18.00 WITA"
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-phone" className="block text-xs font-semibold text-neutral-700">
                        Telepon Pengelola (Opsional)
                      </label>
                      <input
                        id="adm-phone"
                        type="text"
                        maxLength={30}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="adm-web" className="block text-xs font-semibold text-neutral-700">
                        Situs / Tautan Resmi (Opsional)
                      </label>
                      <input
                        id="adm-web"
                        type="url"
                        maxLength={400}
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        placeholder="https://..."
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Facilities Selection */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-neutral-700">
                      Fasilitas &amp; Akses (Maks. 8)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {FACILITY_PRESETS[category].map((fac) => {
                        const selected = facilities.includes(fac);
                        return (
                          <button
                            key={fac}
                            type="button"
                            onClick={() => toggleFacility(fac)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                                : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                            }`}
                          >
                            {selected && <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />}
                            {fac}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={60}
                        value={customFacility}
                        onChange={(e) => setCustomFacility(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomFacility();
                          }
                        }}
                        placeholder="Tambah fasilitas lainnya..."
                        className="min-h-[36px] flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-1 text-xs text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomFacility}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>

                  {/* Photo Upload or URL */}
                  <div className="space-y-2">
                    <label htmlFor="adm-photo-url" className="block text-xs font-semibold text-neutral-700">
                      Foto Lokasi (Unggah atau Tautan HTTPS)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="adm-photo-url"
                        type="text"
                        maxLength={800}
                        value={photoUrl}
                        onChange={(e) => setPhotoUrl(e.target.value)}
                        placeholder="https://... atau unggah berkas foto"
                        className="min-h-[40px] flex-1 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                      />
                      <label className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 whitespace-nowrap shrink-0">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        {uploadingPhoto ? 'Mengunggah...' : 'Unggah Foto'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleUploadPhoto}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label htmlFor="adm-summary" className="block text-xs font-semibold text-neutral-700">
                      Deskripsi Profil Lokasi (Opsional)
                    </label>
                    <textarea
                      id="adm-summary"
                      rows={3}
                      maxLength={800}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="Jelaskan daya tarik wisata, kondisi lapangan, atau informasi penting bagi pengunjung..."
                      className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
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
                    disabled={submitting || uploadingPhoto}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {submitting
                      ? 'Menyimpan...'
                      : editingId
                        ? 'Simpan Perubahan Lokasi'
                        : category === 'wisata'
                          ? 'Simpan ke Daftar Wisata'
                          : 'Simpan ke Daftar Sarana Olahraga'}
                  </button>
                </form>

                {/* Right Column: Existing Admin-Managed Directory */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950">
                      Daftar Lokasi Terkelola ({filteredCustomPlaces.length})
                    </h3>
                    <div className="flex items-center gap-1 rounded-lg bg-neutral-100 p-1 text-xs">
                      {[
                        {id: 'all', label: 'Semua'},
                        {id: 'wisata', label: 'Wisata'},
                        {id: 'olahraga', label: 'Olahraga'},
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setListFilter(tab.id as 'all' | 'wisata' | 'olahraga')}
                          className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                            listFilter === tab.id
                              ? 'bg-white text-neutral-950 shadow-xs'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredCustomPlaces.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center text-xs text-neutral-500 leading-relaxed">
                      Belum ada lokasi yang ditambahkan oleh admin pada kategori ini. Gunakan formulir di sebelah untuk menambah daftar wisata atau sarana olahraga baru.
                    </div>
                  ) : (
                    <div className="max-h-[620px] space-y-2.5 overflow-y-auto pr-1">
                      {filteredCustomPlaces.map((place) => (
                        <div
                          key={place.id}
                          className="rounded-xl border border-neutral-200 bg-white p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-emerald-800">
                                {place.category === 'wisata' ? 'Wisata' : 'Sarana Olahraga'} ·{' '}
                                {place.subCategory}
                              </p>
                              <h4 className="font-display text-sm font-bold text-neutral-950 truncate">
                                {place.name}
                              </h4>
                              <p className="mt-0.5 text-xs text-neutral-500 truncate">
                                Kec. {place.kecamatanName ?? 'HSU'}
                                {place.villageLabel ? ` · ${place.villageLabel}` : ''}
                              </p>
                            </div>
                          </div>

                          <p className="text-xs text-neutral-600 line-clamp-2">{place.address}</p>

                          <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-100 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectOnMap(place);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                            >
                              <MapPin className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                              Lihat di Peta
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditPlace(place)}
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(place)}
                              disabled={deletingId === place.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              {deletingId === place.id ? 'Menghapus...' : 'Hapus'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
