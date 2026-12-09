import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type {User} from 'firebase/auth';
import type {CachedPlace, CustomPlaceInput} from '../types';
import {OperationType, db, handleFirestoreError} from './firebase';

const COLLECTION_NAME = 'custom_places';

interface FirestoreCustomPlaceDoc {
  name: string;
  category: 'wisata' | 'olahraga';
  subCategory: string;
  kecamatanId: string;
  kecamatanName: string;
  villageLabel?: string;
  address: string;
  lat: number;
  lng: number;
  editorialSummary?: string;
  openingHoursSummary?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  photoUrl?: string;
  facilityHighlights?: string[];
  businessStatus: 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY';
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

function sanitizeSafeUrl(raw?: string, maxLen = 400): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, maxLen);
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizePhotoUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^(\/api\/media\/|\/src\/assets\/images\/)[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return trimmed.slice(0, 800);
  }
  return sanitizeSafeUrl(trimmed, 800);
}

function sanitizePayload(input: CustomPlaceInput) {
  const facilities = (input.facilityHighlights ?? [])
    .map((f) => f.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 8);

  return {
    name: input.name.trim().slice(0, 140),
    category: input.category === 'olahraga' ? ('olahraga' as const) : ('wisata' as const),
    subCategory: input.subCategory.trim().slice(0, 80),
    kecamatanId: input.kecamatanId.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60),
    kecamatanName: input.kecamatanName.trim().slice(0, 80),
    villageLabel: (input.villageLabel ?? '').trim().slice(0, 100),
    address: input.address.trim().slice(0, 240),
    lat: Math.max(-90, Math.min(90, Number(input.lat))),
    lng: Math.max(-180, Math.min(180, Number(input.lng))),
    editorialSummary: (input.editorialSummary ?? '').trim().slice(0, 800),
    openingHoursSummary: (input.openingHoursSummary ?? '').trim().slice(0, 300),
    nationalPhoneNumber: (input.nationalPhoneNumber ?? '').trim().slice(0, 30),
    websiteUri: sanitizeSafeUrl(input.websiteUri, 400),
    photoUrl: sanitizePhotoUrl(input.photoUrl),
    facilityHighlights: facilities,
    businessStatus: input.businessStatus,
  };
}

export function sanitizeCustomPlaceId(rawId: string): string {
  const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `adm-${Date.now()}`;
}

function mapDocToCachedPlace(id: string, data: FirestoreCustomPlaceDoc): CachedPlace {
  const updatedIso =
    data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  const safePhoto = data.photoUrl?.trim() ? data.photoUrl.trim() : undefined;
  const hours = data.openingHoursSummary?.trim() ? data.openingHoursSummary.trim() : undefined;

  return {
    id,
    name: data.name,
    address: data.address,
    location: {lat: Number(data.lat), lng: Number(data.lng)},
    category: data.category,
    subCategory: data.subCategory,
    primaryTypeDisplayName: `${data.subCategory} · Terdaftar Admin`,
    businessStatus: data.businessStatus,
    weekdayDescriptions: hours ? [hours] : undefined,
    openingHoursSummary: hours,
    editorialSummary: data.editorialSummary?.trim() || undefined,
    nationalPhoneNumber: data.nationalPhoneNumber?.trim() || undefined,
    websiteUri: data.websiteUri?.trim() || undefined,
    photoUrl: safePhoto,
    photoUrls: safePhoto ? [safePhoto] : undefined,
    facilityHighlights:
      data.facilityHighlights && data.facilityHighlights.length > 0
        ? data.facilityHighlights
        : undefined,
    cachedAt: updatedIso,
    isAdminManaged: true,
    kecamatanId: data.kecamatanId,
    kecamatanName: data.kecamatanName,
    villageLabel: data.villageLabel?.trim() || undefined,
  };
}

export async function fetchCustomPlaces(category?: 'wisata' | 'olahraga'): Promise<CachedPlace[]> {
  try {
    const colRef = collection(db, COLLECTION_NAME);
    const q = category
      ? query(colRef, where('category', '==', category), limit(100))
      : query(colRef, where('category', 'in', ['wisata', 'olahraga']), limit(100));

    const snap = await getDocs(q);
    const items: CachedPlace[] = [];
    snap.forEach((docSnap) => {
      items.push(mapDocToCachedPlace(docSnap.id, docSnap.data() as FirestoreCustomPlaceDoc));
    });
    items.sort((a, b) => b.cachedAt.localeCompare(a.cachedAt));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
  }
}

export async function createCustomPlace(
  input: CustomPlaceInput,
  user: User
): Promise<CachedPlace> {
  const sanitized = sanitizePayload(input);
  const id = `adm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const docPath = `${COLLECTION_NAME}/${id}`;
  const creatorName = (user.displayName || user.email || 'Admin').slice(0, 100);

  try {
    await setDoc(doc(db, COLLECTION_NAME, id), {
      ...sanitized,
      createdByUid: user.uid,
      createdByName: creatorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return mapDocToCachedPlace(id, {
      ...sanitized,
      createdByUid: user.uid,
      createdByName: creatorName,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function upsertCustomPlace(
  rawPlaceId: string,
  input: CustomPlaceInput,
  user: User
): Promise<CachedPlace> {
  const safeId = sanitizeCustomPlaceId(rawPlaceId);
  const docRef = doc(db, COLLECTION_NAME, safeId);
  const docPath = `${COLLECTION_NAME}/${safeId}`;
  const sanitized = sanitizePayload(input);
  const creatorName = (user.displayName || user.email || 'Admin').slice(0, 100);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
      return mapDocToCachedPlace(safeId, {
        ...sanitized,
        createdByUid: (existingSnap.data() as FirestoreCustomPlaceDoc).createdByUid || user.uid,
        createdByName: (existingSnap.data() as FirestoreCustomPlaceDoc).createdByName || creatorName,
      });
    }

    await setDoc(docRef, {
      ...sanitized,
      createdByUid: user.uid,
      createdByName: creatorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return mapDocToCachedPlace(safeId, {
      ...sanitized,
      createdByUid: user.uid,
      createdByName: creatorName,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function updateCustomPlace(
  placeId: string,
  input: CustomPlaceInput
): Promise<CachedPlace> {
  const safeId = sanitizeCustomPlaceId(placeId);
  const sanitized = sanitizePayload(input);
  const docPath = `${COLLECTION_NAME}/${safeId}`;

  try {
    await updateDoc(doc(db, COLLECTION_NAME, safeId), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    return mapDocToCachedPlace(safeId, {
      ...sanitized,
      createdByUid: 'admin',
      createdByName: 'Admin',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteCustomPlace(placeId: string): Promise<void> {
  const safeId = sanitizeCustomPlaceId(placeId);
  const docPath = `${COLLECTION_NAME}/${safeId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
