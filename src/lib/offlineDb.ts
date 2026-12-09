import type {CachedPlace, CachedRoute, CommunityReview, PeriodicEvent} from '../types';

const DB_NAME = 'jelajahnusa_offline_v1';
const DB_VERSION = 1;
// Respect Google Maps Platform ToS 30-day maximum cache window
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia di peramban ini.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('places')) {
        db.createObjectStore('places', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('routes')) {
        db.createObjectStore('routes', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('pendingReviews')) {
        db.createObjectStore('pendingReviews', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('events')) {
        db.createObjectStore('events', {keyPath: 'id'});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka penyimpanan lokal.'));
  });
}

function isExpired(cachedAt: string): boolean {
  const ts = Date.parse(cachedAt);
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > CACHE_TTL_MS;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putIntoStore<T>(storeName: string, item: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePlaceOffline(place: CachedPlace): Promise<void> {
  await putIntoStore('places', {...place, cachedAt: new Date().toISOString()});
}

export async function getOfflinePlaces(): Promise<CachedPlace[]> {
  const all = await getAllFromStore<CachedPlace>('places');
  const valid: CachedPlace[] = [];
  for (const item of all) {
    if (isExpired(item.cachedAt)) {
      await deleteFromStore('places', item.id).catch(() => undefined);
    } else {
      valid.push(item);
    }
  }
  valid.sort((a, b) => b.cachedAt.localeCompare(a.cachedAt));
  return valid;
}

export async function removeOfflinePlace(id: string): Promise<void> {
  await deleteFromStore('places', id);
}

export async function saveRouteOffline(route: CachedRoute): Promise<void> {
  await putIntoStore('routes', {...route, cachedAt: new Date().toISOString()});
}

export async function getOfflineRoutes(): Promise<CachedRoute[]> {
  const all = await getAllFromStore<CachedRoute>('routes');
  const valid: CachedRoute[] = [];
  for (const item of all) {
    if (isExpired(item.cachedAt)) {
      await deleteFromStore('routes', item.id).catch(() => undefined);
    } else {
      valid.push(item);
    }
  }
  valid.sort((a, b) => b.cachedAt.localeCompare(a.cachedAt));
  return valid;
}

export async function removeOfflineRoute(id: string): Promise<void> {
  await deleteFromStore('routes', id);
}

export async function queuePendingReview(review: CommunityReview): Promise<void> {
  await putIntoStore('pendingReviews', {...review, pendingSync: true});
}

export async function getPendingReviews(): Promise<CommunityReview[]> {
  return getAllFromStore<CommunityReview>('pendingReviews');
}

export async function removePendingReview(id: string): Promise<void> {
  await deleteFromStore('pendingReviews', id);
}

export async function cacheEventsOffline(events: PeriodicEvent[]): Promise<void> {
  for (const ev of events) {
    await putIntoStore('events', ev).catch(() => undefined);
  }
}

export async function getCachedEventsOffline(): Promise<PeriodicEvent[]> {
  const all = await getAllFromStore<PeriodicEvent>('events');
  all.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  return all;
}

export async function clearAllOfflineData(): Promise<void> {
  await Promise.all([clearStore('places'), clearStore('routes')]);
}

export function daysRemainingInCache(cachedAt: string): number {
  const ts = Date.parse(cachedAt);
  if (Number.isNaN(ts)) return 0;
  const elapsed = Date.now() - ts;
  return Math.max(0, Math.ceil((CACHE_TTL_MS - elapsed) / (24 * 60 * 60 * 1000)));
}
