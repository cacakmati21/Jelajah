import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '.data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const EVENTS_FILE = path.join(DATA_DIR, 'events.json');
const FIREBASE_CONFIG_FILE = path.resolve(__dirname, 'firebase-applet-config.json');
const PRIMARY_ADMIN_EMAIL = 'cacakmati21@gmail.com';

interface CommunityReview {
  id: string;
  placeId: string;
  placeName: string;
  authorName: string;
  rating: number;
  comment: string;
  visitMode: 'wisata' | 'olahraga';
  createdAt: string;
}

interface PeriodicEvent {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: 'Wisata' | 'Olahraga Publik' | 'Komunitas';
  frequency: 'Mingguan' | 'Bulanan' | 'Tahunan';
  eventDate: string;
  locationLabel: string;
  participantsCount: number;
  organizer: string;
  imageUrl: string;
  highlights: string[];
  sourceUrl?: string;
  sourceLabel?: string;
  displayMode?: 'media-and-text' | 'image-only' | 'text-only';
}

const INITIAL_EVENTS: PeriodicEvent[] = [
  {
    id: 'evt-nadi-fest-hsu',
    title: 'Nagara Dipa Festival (NADI FEST) 2026: Miracle of Badudus di Candi Agung',
    summary:
      'Festival budaya dan pariwisata unggulan Kabupaten Hulu Sungai Utara yang mengangkat tradisi Badudus, tari kreasi daerah, dan seni tradisional di Candi Agung Amuntai.',
    content:
      'Dinas Pemuda, Olahraga, dan Pariwisata (Disporapar) Hulu Sungai Utara kembali menggelar Nagara Dipa Festival (NADI FEST) di kawasan Wisata Budaya Candi Agung, Amuntai Tengah. Acara tahunan ini melestarikan ritual sakral masyarakat Banjar yaitu tradisi Badudus, pementasan tari kreasi Jamas, seni bela diri tradisional Tatak Salah, serta penampilan lintas komunitas budaya se-Kalimantan Selatan.',
    category: 'Wisata',
    frequency: 'Tahunan',
    eventDate: '2026-11-24',
    locationLabel: 'Wisata Budaya Candi Agung, Amuntai Tengah',
    participantsCount: 1850,
    organizer: 'Disporapar HSU (@pariwisatahsu)',
    imageUrl: '/src/assets/images/event_festival_budaya_1796264324463.jpg',
    highlights: [
      'Prosesi tradisi budaya Badudus dan tari kreasi daerah di Candi Agung',
      'Panggung seni bela diri tradisional dan musik panting Banjar',
      'Bazar UMKM kuliner serta kerajinan anyaman purun khas HSU',
    ],
    sourceUrl: 'https://www.instagram.com/pariwisatahsu/',
    sourceLabel: 'Instagram @pariwisatahsu',
  },
  {
    id: 'evt-lari-karias-hsu',
    title: 'Lari Sehat, Senam Kebugaran & Pembinaan Atlet Lapangan Stadion Karias',
    summary:
      'Kegiatan olahraga publik mingguan warga dan pelajar HSU di kawasan Stadion Karias dan Lapangan Pahlawan Amuntai Tengah.',
    content:
      'Setiap akhir pekan, warga Kecamatan Amuntai Tengah, Amuntai Selatan, dan Amuntai Utara memanfaatkan lintasan Stadion Karias serta Lapangan Pahlawan untuk senam pagi dan lari sehat bersama. Disporapar HSU juga memantau kesiapan sarana lapangan publik dan pembinaan atlet pelajar daerah agar fasilitas olahraga tetap aman dan nyaman diakses masyarakat.',
    category: 'Olahraga Publik',
    frequency: 'Mingguan',
    eventDate: '2026-11-29',
    locationLabel: 'Stadion Karias & Lapangan Pahlawan, Amuntai',
    participantsCount: 540,
    organizer: 'Disporapar & KONI Kab. HSU (@pariwisatahsu)',
    imageUrl: '/src/assets/images/event_lari_pagi_1796264323485.jpg',
    highlights: [
      'Aktivitas jogging dan senam kebugaran terbuka gratis bagi warga HSU',
      'Pemeriksaan kondisi lintasan, ring basket, dan penerangan lapangan',
      'Koordinasi jadwal latihan klub olahraga warga antar kecamatan',
    ],
    sourceUrl: 'https://www.instagram.com/pariwisatahsu/',
    sourceLabel: 'Instagram @pariwisatahsu',
  },
  {
    id: 'evt-fresh-harmony-hsu',
    title: 'Pagelaran Seni "Fresh On Harmony Menuju HSU Bangkit" di Lapangan Pahlawan',
    summary:
      'Panggung seni kolaboratif pemuda, musik panting, dan ekonomi kreatif yang digelar rutin untuk menghidupkan ruang publik Kota Amuntai.',
    content:
      'Disporapar Kabupaten Hulu Sungai Utara menghadirkan pagelaran seni dan musik daerah di Lapangan Pahlawan Amuntai sebagai ruang ekspresi generasi muda dan pelaku ekonomi kreatif. Selain pertunjukan seni, kegiatan ini mempromosikan titik-titik wisata alam dan sejarah HSU seperti Siring Kota Amuntai, Danau Biru Tabur, dan ekowisata rawa.',
    category: 'Komunitas',
    frequency: 'Bulanan',
    eventDate: '2026-07-19',
    locationLabel: 'Lapangan Pahlawan, Amuntai Tengah',
    participantsCount: 920,
    organizer: 'Disporapar HSU (@pariwisatahsu)',
    imageUrl: '/src/assets/images/event_desa_wisata_1796264325324.jpg',
    highlights: [
      'Kolaborasi musisi lokal, sanggar tari, dan komunitas kreatif HSU',
      'Promosi paket rute wisata budaya dan kuliner tepian Sungai Negara',
      'Penguatan edukasi wisata ramah lingkungan di kawasan Siring Amuntai',
    ],
    sourceUrl: 'https://www.instagram.com/pariwisatahsu/',
    sourceLabel: 'Instagram @pariwisatahsu',
  },
  {
    id: 'evt-bike-fest-hsu',
    title: 'HSU Bangkit Bike Fest 2026: Sport Tourism Jelajah Rute Pedesaan Amuntai',
    summary:
      'Lebih dari 2.200 peserta wisata sepeda mengikuti rute sport tourism melintasi ikon wisata dan sarana publik di Kabupaten Hulu Sungai Utara.',
    content:
      'Mengambil titik start di Halaman Kantor Bupati HSU, agenda sport tourism ini menggabungkan olahraga bersepeda santai dengan pengenalan destinasi lokal dari pusat kota Amuntai menuju wilayah pedesaan sekitar. Kegiatan juga melibatkan stan UMKM lokal dan tim medis siaga di sepanjang lintasan.',
    category: 'Olahraga Publik',
    frequency: 'Tahunan',
    eventDate: '2026-05-17',
    locationLabel: 'Halaman Kantor Bupati HSU, Amuntai',
    participantsCount: 2200,
    organizer: 'Pemkab & Disporapar HSU (@pariwisatahsu)',
    imageUrl: '/src/assets/images/event_turnamen_gor_1796264324854.jpg',
    highlights: [
      '2.200 lebih penggowes dari HSU, Kalsel, dan Kalimantan Tengah berpartisipasi',
      'Pengenalan rute wisata desa dan lintasan olahraga terbuka di Amuntai',
      'Pos istirahat dan titik koordinat darurat terintegrasi untuk rute offline',
    ],
    sourceUrl: 'https://www.instagram.com/pariwisatahsu/',
    sourceLabel: 'Instagram @pariwisatahsu',
  },
  {
    id: 'evt-amuntai-expo-hsu',
    title: 'Amuntai Expo & Peringatan Hari Jadi ke-74 Kabupaten Hulu Sungai Utara',
    summary:
      'Pameran potensi pariwisata, kerajinan anyaman purun-eceng gondok, dan atraksi seni Sinoman Hadrah serta Madihin di Kota Amuntai.',
    content:
      'Kawasan Jalan Basuki Rahmat Kota Amuntai dipadati pengunjung pada perhelatan tahunan Hari Jadi Kabupaten Hulu Sungai Utara. Pameran ini menampilkan promosi destinasi unggulan seperti Wisata Kerbau Rawa Paminggir–Danau Panggang, Candi Agung, dan aneka produk kreatif masyarakat HSU.',
    category: 'Wisata',
    frequency: 'Tahunan',
    eventDate: '2026-04-26',
    locationLabel: 'Kawasan Jl. Basuki Rahmat, Amuntai Tengah',
    participantsCount: 3100,
    organizer: 'Pemkab & Disporapar HSU (@pariwisatahsu)',
    imageUrl: '/src/assets/images/event_festival_budaya_1796264324463.jpg',
    highlights: [
      'Pameran destinasi wisata unggulan seluruh kecamatan di Kabupaten HSU',
      'Atraksi seni tradisional Sinoman Hadrah, Madihin, dan pameran UMKM',
      'Pemutakhiran daftar titik wisata agar mudah diakses dalam mode offline',
    ],
    sourceUrl: 'https://www.instagram.com/pariwisatahsu/',
    sourceLabel: 'Instagram @pariwisatahsu',
  },
];

function ensureDataFiles(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, {recursive: true});
  }
  if (!fs.existsSync(REVIEWS_FILE)) {
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify([], null, 2), 'utf8');
  }
  if (!fs.existsSync(EVENTS_FILE)) {
    fs.writeFileSync(EVENTS_FILE, JSON.stringify(INITIAL_EVENTS, null, 2), 'utf8');
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(filePath: string, data: T): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .trim();
}

function validateSafeExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString().slice(0, 300);
  } catch {
    return undefined;
  }
}

function validateInstagramImportUrl(raw: unknown):
  | {ok: true; url: URL; isPost: boolean; shortcode?: string; username?: string}
  | {ok: false; error: string} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {ok: false, error: 'Masukkan tautan Instagram @pariwisatahsu atau postingan spesifiknya.'};
  }
  let normalizedInput = raw.trim();
  if (/^(?:www\.)?instagram\.com\//i.test(normalizedInput)) {
    normalizedInput = `https://${normalizedInput}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return {ok: false, error: 'Format tautan tidak valid. Gunakan tautan lengkap https://www.instagram.com/...'};
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {ok: false, error: 'Tautan harus menggunakan protokol https://'};
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'www.instagram.com' && host !== 'instagram.com') {
    return {ok: false, error: 'Hanya tautan resmi instagram.com yang diizinkan.'};
  }
  parsed.protocol = 'https:';
  parsed.hostname = 'www.instagram.com';
  parsed.port = '';
  parsed.username = '';
  parsed.password = '';

  const pathname = (parsed.pathname.replace(/\/+$/, '') || '/').replace(/\/reels\//i, '/reel/');
  const postMatch = pathname.match(/^\/(?:([A-Za-z0-9_.]+)\/)?(p|reel|tv)\/([A-Za-z0-9_-]+)$/i);
  if (postMatch) {
    return {
      ok: true,
      url: new URL(`https://www.instagram.com${pathname}/`),
      isPost: true,
      username: postMatch[1],
      shortcode: postMatch[3],
    };
  }
  const profileMatch = pathname.match(/^\/([A-Za-z0-9_.]+)$/i);
  if (profileMatch && !/^(explore|accounts|about|developer|legal|privacy|terms|stories|direct)$/i.test(profileMatch[1])) {
    return {
      ok: true,
      url: new URL(`https://www.instagram.com/${profileMatch[1]}/`),
      isPost: false,
      username: profileMatch[1],
    };
  }
  return {
    ok: false,
    error:
      'Gunakan tautan profil https://www.instagram.com/pariwisatahsu/ atau tautan postingan/reel Instagram (/p/... atau /reel/...).',
  };
}

function extractMetaTag(html: string, attrName: string, attrValue: string): string {
  const escapedVal = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]+${attrName}=["']${escapedVal}["'][^>]+content=["']([^"']*)["'][^>]*>`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+${attrName}=["']${escapedVal}["'][^>]*>`,
    'i'
  );
  const match = html.match(patternA) ?? html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

async function safeInstagramFetch(
  targetUrl: string,
  userAgent: string
): Promise<{ok: boolean; status: number; html: string; finalUrl: string} | null> {
  let currentUrl = targetUrl;
  for (let hop = 0; hop <= 3; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || (host !== 'www.instagram.com' && host !== 'instagram.com')) {
      return null;
    }

    const resp = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
      },
    });

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) return null;
      try {
        const nextUrl = new URL(loc, parsed);
        if (/\/accounts\/login/i.test(nextUrl.pathname)) {
          return {ok: false, status: resp.status, html: '', finalUrl: nextUrl.toString()};
        }
        currentUrl = nextUrl.toString();
        continue;
      } catch {
        return null;
      }
    }

    if (!resp.ok) {
      return {ok: false, status: resp.status, html: '', finalUrl: currentUrl};
    }

    const html = (await resp.text()).slice(0, 768 * 1024);
    return {ok: true, status: resp.status, html, finalUrl: currentUrl};
  }
  return null;
}

function parseInstagramMonthDate(text: string): string | undefined {
  const m = text.match(/\bon\s+([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})/i);
  if (!m) return undefined;
  const months: Record<string, string> = {
    january: '01',
    february: '02',
    march: '03',
    april: '04',
    may: '05',
    june: '06',
    july: '07',
    august: '08',
    september: '09',
    october: '10',
    november: '11',
    december: '12',
  };
  const mm = months[m[1].toLowerCase()];
  if (!mm) return undefined;
  const dd = m[2].padStart(2, '0');
  return `${m[3]}-${mm}-${dd}`;
}

function extractEmbedCaption(html: string): {caption: string; username?: string} {
  const capMatch = html.match(
    /<div[^>]+class=["'][^"']*Caption["'][^>]*>([\s\S]*?)(?:<div[^>]+class=["'][^"']*CaptionComments["']|<\/div>)/i
  );
  if (!capMatch?.[1]) return {caption: ''};
  let rawBlock = capMatch[1];
  const userMatch = rawBlock.match(/<a[^>]+class=["'][^"']*CaptionUsername["'][^>]*>([^<]+)<\/a>/i);
  const username = userMatch?.[1] ? decodeHtmlEntities(userMatch[1]) : undefined;
  rawBlock = rawBlock.replace(/<a[^>]+class=["'][^"']*CaptionUsername["'][^>]*>[\s\S]*?<\/a>/i, '');
  rawBlock = rawBlock.replace(/<br\s*\/?>/gi, '\n');
  rawBlock = rawBlock.replace(/<[^>]+>/g, '');
  const caption = decodeHtmlEntities(rawBlock).replace(/^\s*\n+/, '').trim();
  return {caption, username};
}

function extractEmbedImage(html: string): string {
  const imgTag = html.match(/<img[^>]*EmbeddedMediaImage[^>]*>/i)?.[0];
  if (!imgTag) return '';
  const srcMatch = imgTag.match(/\bsrc=["']([^"']+)["']/i);
  return srcMatch?.[1] ? decodeHtmlEntities(srcMatch[1]) : '';
}

function parseProfileContextJson(html: string): {
  username: string;
  fullName: string;
  posts: Array<{
    shortcode: string;
    postUrl: string;
    rawImageUrl: string;
    caption: string;
    eventDate: string;
    isVideo: boolean;
  }>;
} | null {
  const m = html.match(/"contextJSON":"((?:[^"\\]|\\.)*)"/);
  if (!m?.[1]) return null;
  try {
    const innerStr = JSON.parse(`"${m[1]}"`) as string;
    const parsed = JSON.parse(innerStr) as {
      context?: {
        username?: string;
        full_name?: string;
        graphql_media?: Array<{
          shortcode_media?: {
            shortcode?: string;
            is_video?: boolean;
            taken_at_timestamp?: number;
            display_url?: string;
            thumbnail_src?: string;
            display_resources?: Array<{src?: string; config_width?: number}>;
            edge_media_to_caption?: {edges?: Array<{node?: {text?: string}}>};
          };
        }>;
      };
    };
    const ctx = parsed?.context;
    if (!ctx) return null;
    const username = ctx.username ?? 'pariwisatahsu';
    const fullName = ctx.full_name ?? 'Bidang Pariwisata Kab. HSU';
    const posts = (ctx.graphql_media ?? [])
      .map((item) => item?.shortcode_media)
      .filter((node): node is NonNullable<typeof node> => Boolean(node?.shortcode))
      .slice(0, 6)
      .map((node) => {
        const sc = node.shortcode!;
        const resources = node.display_resources ?? [];
        const preferredImg =
          resources.find((r) => (r.config_width ?? 0) >= 640 && (r.config_width ?? 0) <= 1080)?.src ??
          node.display_url ??
          node.thumbnail_src ??
          '';
        const caption = node.edge_media_to_caption?.edges?.[0]?.node?.text?.trim() ?? '';
        const ts = typeof node.taken_at_timestamp === 'number' ? node.taken_at_timestamp : 0;
        const eventDate =
          ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
        return {
          shortcode: sc,
          postUrl: `https://www.instagram.com/${username}/p/${sc}/`,
          rawImageUrl: preferredImg,
          caption,
          eventDate,
          isVideo: Boolean(node.is_video),
        };
      });
    return {username, fullName, posts};
  } catch {
    return null;
  }
}

function inferEventCategory(text: string): 'Wisata' | 'Olahraga Publik' | 'Komunitas' {
  const lower = text.toLowerCase();
  if (/(olahraga|lari|senam|stadion|gor|turnamen|basket|badminton|sepak\s*bola|bike|gowes|sepeda|kebugaran|popda|atlet)/.test(lower)) {
    return 'Olahraga Publik';
  }
  if (/(wisata|festival|candi|budaya|pantai|rawa|danau|kerbau|expo|siring|kuliner|pariwisata)/.test(lower)) {
    return 'Wisata';
  }
  return 'Komunitas';
}

function detectImageExtFromBuffer(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function isAllowedInstagramMediaHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'cdninstagram.com' ||
    host.endsWith('.cdninstagram.com') ||
    host === 'fbcdn.net' ||
    host.endsWith('.fbcdn.net')
  );
}

async function downloadAndCacheInstagramImage(rawImgUrl: string): Promise<string | undefined> {
  if (!rawImgUrl) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(rawImgUrl);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' || !isAllowedInstagramMediaHost(parsed.hostname)) {
    return undefined;
  }
  if (/static\.cdninstagram\.com\/rsrc\.php/i.test(parsed.toString())) {
    return undefined;
  }

  try {
    const resp = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'curl/8.5.0',
      },
    });
    if (!resp.ok) return undefined;
    const contentType = (resp.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.startsWith('image/')) return undefined;

    const arrBuf = await resp.arrayBuffer();
    if (arrBuf.byteLength > 8 * 1024 * 1024) return undefined;
    const buf = Buffer.from(arrBuf);
    const ext = detectImageExtFromBuffer(buf);
    if (!ext) return undefined;

    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const filename = `${hash}.${ext}`;
    const destPath = path.resolve(MEDIA_DIR, filename);
    if (!destPath.startsWith(MEDIA_DIR + path.sep)) return undefined;
    fs.writeFileSync(destPath, buf);
    return `/api/media/${filename}`;
  } catch {
    return undefined;
  }
}

function validateSafeLocalEventImage(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  if (/^\/api\/media\/[a-f0-9]{16}\.(jpg|png|webp)$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

let cachedJwks: {keys: Array<Record<string, unknown> & {kid?: string}>; expiresAt: number} | null = null;

function readFirebaseProjectConfig(): FirebaseAppletConfig | null {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (!parsed.projectId) return null;
    return {
      projectId: parsed.projectId,
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    return null;
  }
}

async function fetchFirebaseJwks(): Promise<Array<Record<string, unknown> & {kid?: string}>> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
    {signal: AbortSignal.timeout(6000)}
  );
  if (!resp.ok) {
    throw new Error('Failed to load Firebase public signing keys.');
  }
  const body = (await resp.json()) as {keys?: Array<Record<string, unknown> & {kid?: string}>};
  const keys = body.keys ?? [];
  const cacheControl = resp.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(3600, Number(maxAgeMatch[1])) * 1000 : 1800 * 1000;
  cachedJwks = {keys, expiresAt: now + ttlMs};
  return keys;
}

async function verifyVerifiedAdminFromRequest(
  req: Request
): Promise<{ok: true; uid: string; email: string} | {ok: false; status: number; error: string}> {
  const cfg = readFirebaseProjectConfig();
  if (!cfg) {
    return {ok: false, status: 500, error: 'Konfigurasi Firebase server tidak ditemukan.'};
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return {ok: false, status: 401, error: 'Autentikasi admin diperlukan. Silakan masuk terlebih dahulu.'};
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return {ok: false, status: 401, error: 'Token autentikasi tidak valid.'};
  }

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) {
      return {ok: false, status: 401, error: 'Format tanda tangan token tidak valid.'};
    }

    const keys = await fetchFirebaseJwks();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      return {ok: false, status: 401, error: 'Kunci verifikasi token tidak ditemukan.'};
    }

    const pubKey = crypto.createPublicKey({key: jwk as crypto.JsonWebKey, format: 'jwk'});
    const verified = crypto
      .createVerify('RSA-SHA256')
      .update(`${headerB64}.${payloadB64}`)
      .verify(pubKey, Buffer.from(sigB64, 'base64url'));

    if (!verified) {
      return {ok: false, status: 401, error: 'Verifikasi token gagal.'};
    }

    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      iss?: string;
      aud?: string;
      exp?: number;
      iat?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      claims.aud !== cfg.projectId ||
      claims.iss !== `https://securetoken.google.com/${cfg.projectId}` ||
      !claims.sub ||
      typeof claims.exp !== 'number' ||
      claims.exp <= nowSec ||
      typeof claims.iat !== 'number' ||
      claims.iat > nowSec + 120
    ) {
      return {ok: false, status: 401, error: 'Sesi admin telah kedaluwarsa. Silakan masuk kembali.'};
    }

    if (claims.email_verified !== true || !claims.email) {
      return {ok: false, status: 403, error: 'Email akun Google belum terverifikasi.'};
    }

    if (claims.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
      return {ok: true, uid: claims.sub, email: claims.email};
    }

    // Check secondary admins collection via Firestore REST using user's Bearer token
    const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents/admins/${encodeURIComponent(claims.sub)}`;
    const fsResp = await fetch(docUrl, {
      headers: {Authorization: `Bearer ${token}`},
      signal: AbortSignal.timeout(5000),
    });
    if (fsResp.ok) {
      return {ok: true, uid: claims.sub, email: claims.email};
    }

    return {ok: false, status: 403, error: 'Akun Anda tidak memiliki akses admin.'};
  } catch {
    return {ok: false, status: 401, error: 'Gagal memverifikasi sesi admin.'};
  }
}

async function requireVerifiedAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const result = await verifyVerifiedAdminFromRequest(req);
  if (!result.ok) {
    res.status(result.status).json({error: result.error});
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  ensureDataFiles();

  const app = express();
  app.use(express.json({limit: '6mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true, timestamp: new Date().toISOString()});
  });

  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = typeof req.params.filename === 'string' ? req.params.filename : '';
    if (!/^[a-f0-9]{16}\.(jpg|png|webp)$/i.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(MEDIA_DIR, filename);
    if (!resolved.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  app.post('/api/events/upload-media', requireVerifiedAdmin, (req: Request, res: Response) => {
    const body = req.body as {dataUrl?: unknown};
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = dataUrl.match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match?.[1]) {
      res.status(400).json({error: 'Format gambar harus JPG, PNG, atau WebP.'});
      return;
    }
    const buf = Buffer.from(match[1], 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 4 * 1024 * 1024) {
      res.status(400).json({error: 'Ukuran gambar maksimal 4 MB.'});
      return;
    }
    const ext = detectImageExtFromBuffer(buf);
    if (!ext) {
      res.status(400).json({error: 'Berkas gambar tidak valid atau rusak.'});
      return;
    }
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const filename = `${hash}.${ext}`;
    const destPath = path.resolve(MEDIA_DIR, filename);
    if (!destPath.startsWith(MEDIA_DIR + path.sep)) {
      res.status(400).json({error: 'Lokasi penyimpanan tidak valid.'});
      return;
    }
    fs.writeFileSync(destPath, buf);
    res.status(201).json({imageUrl: `/api/media/${filename}`});
  });

  app.get('/api/reviews', (req: Request, res: Response) => {
    const placeId = typeof req.query.placeId === 'string' ? req.query.placeId.trim() : '';
    const all = readJson<CommunityReview[]>(REVIEWS_FILE, []);
    const filtered = placeId ? all.filter((r) => r.placeId === placeId) : all;
    filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({reviews: filtered});
  });

  app.post('/api/reviews', (req: Request, res: Response) => {
    const body = req.body as Partial<CommunityReview>;
    const placeId = typeof body.placeId === 'string' ? body.placeId.trim() : '';
    const placeName = typeof body.placeName === 'string' ? body.placeName.trim() : '';
    const authorName = typeof body.authorName === 'string' ? body.authorName.trim() : '';
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
    const rating = Number(body.rating);
    const visitMode = body.visitMode === 'olahraga' ? 'olahraga' : 'wisata';

    if (!placeId || !placeName || !authorName || !comment || !Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({error: 'Data ulasan tidak lengkap atau rating di luar rentang 1-5.'});
      return;
    }

    const newReview: CommunityReview = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      placeId: placeId.slice(0, 160),
      placeName: placeName.slice(0, 180),
      authorName: authorName.slice(0, 80),
      rating: Math.round(rating),
      comment: comment.slice(0, 1000),
      visitMode,
      createdAt: new Date().toISOString(),
    };

    const existing = readJson<CommunityReview[]>(REVIEWS_FILE, []);
    existing.unshift(newReview);
    writeJson(REVIEWS_FILE, existing);
    res.status(201).json({review: newReview});
  });

  app.put('/api/reviews/:id', requireVerifiedAdmin, (req: Request, res: Response) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const existing = readJson<CommunityReview[]>(REVIEWS_FILE, []);
    const idx = existing.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({error: 'Ulasan tidak ditemukan.'});
      return;
    }
    const body = req.body as Partial<CommunityReview>;
    const authorName = typeof body.authorName === 'string' ? body.authorName.trim() : existing[idx].authorName;
    const comment = typeof body.comment === 'string' ? body.comment.trim() : existing[idx].comment;
    const rating = body.rating !== undefined ? Number(body.rating) : existing[idx].rating;
    const visitMode =
      body.visitMode === 'olahraga' || body.visitMode === 'wisata'
        ? body.visitMode
        : existing[idx].visitMode;

    if (!authorName || !comment || !Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({error: 'Data ulasan tidak valid atau rating di luar rentang 1-5.'});
      return;
    }

    const updated: CommunityReview = {
      ...existing[idx],
      authorName: authorName.slice(0, 80),
      comment: comment.slice(0, 1000),
      rating: Math.round(rating),
      visitMode,
    };
    existing[idx] = updated;
    writeJson(REVIEWS_FILE, existing);
    res.json({review: updated});
  });

  app.delete('/api/reviews/:id', requireVerifiedAdmin, (req: Request, res: Response) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const existing = readJson<CommunityReview[]>(REVIEWS_FILE, []);
    const next = existing.filter((r) => r.id !== id);
    if (next.length === existing.length) {
      res.status(404).json({error: 'Ulasan tidak ditemukan.'});
      return;
    }
    writeJson(REVIEWS_FILE, next);
    res.json({deleted: true, id});
  });

  app.get('/api/events', (_req: Request, res: Response) => {
    const events = readJson<PeriodicEvent[]>(EVENTS_FILE, INITIAL_EVENTS);
    events.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
    res.json({events});
  });

  app.post('/api/events', requireVerifiedAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<PeriodicEvent>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const summaryRaw = typeof body.summary === 'string' ? body.summary.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const locationLabel = typeof body.locationLabel === 'string' ? body.locationLabel.trim() : '';
    const organizer = typeof body.organizer === 'string' ? body.organizer.trim() : '';
    const eventDate = typeof body.eventDate === 'string' ? body.eventDate.trim() : '';
    const participantsCount = Number(body.participantsCount ?? 0);

    const validCategories = ['Wisata', 'Olahraga Publik', 'Komunitas'] as const;
    const validFrequencies = ['Mingguan', 'Bulanan', 'Tahunan'] as const;
    const validDisplayModes = ['media-and-text', 'image-only', 'text-only'] as const;
    const category = validCategories.includes(body.category as PeriodicEvent['category'])
      ? (body.category as PeriodicEvent['category'])
      : 'Komunitas';
    const frequency = validFrequencies.includes(body.frequency as PeriodicEvent['frequency'])
      ? (body.frequency as PeriodicEvent['frequency'])
      : 'Bulanan';
    const displayMode = validDisplayModes.includes(body.displayMode as NonNullable<PeriodicEvent['displayMode']>)
      ? (body.displayMode as NonNullable<PeriodicEvent['displayMode']>)
      : 'media-and-text';

    const summary = summaryRaw || (displayMode === 'image-only' ? title : '');

    if (!title || !summary || !locationLabel || !organizer || !eventDate) {
      res.status(400).json({error: 'Mohon lengkapi judul, isi/ringkasan, lokasi, penyelenggara, dan tanggal kegiatan.'});
      return;
    }

    const fallbackImageByCategory: Record<PeriodicEvent['category'], string> = {
      Wisata: '/src/assets/images/event_festival_budaya_1796264324463.jpg',
      'Olahraga Publik': '/src/assets/images/event_lari_pagi_1796264323485.jpg',
      Komunitas: '/src/assets/images/event_desa_wisata_1796264325324.jpg',
    };

    const validatedUploadedOrLocalImg = validateSafeLocalEventImage(body.imageUrl);
    const resolvedImageUrl =
      displayMode === 'text-only'
        ? ''
        : validatedUploadedOrLocalImg ?? fallbackImageByCategory[category];

    const sourceUrl = validateSafeExternalUrl(body.sourceUrl);
    const sourceLabel =
      typeof body.sourceLabel === 'string' && body.sourceLabel.trim()
        ? body.sourceLabel.trim().slice(0, 80)
        : sourceUrl && sourceUrl.includes('instagram.com')
          ? 'Instagram @pariwisatahsu'
          : undefined;

    const newEvent: PeriodicEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.slice(0, 140),
      summary: summary.slice(0, 280),
      content: (content || summary).slice(0, 1600),
      category,
      frequency,
      eventDate: eventDate.slice(0, 20),
      locationLabel: locationLabel.slice(0, 120),
      participantsCount: Number.isFinite(participantsCount) && participantsCount >= 0 ? Math.round(participantsCount) : 50,
      organizer: organizer.slice(0, 100),
      imageUrl: resolvedImageUrl,
      highlights: Array.isArray(body.highlights)
        ? body.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 4)
        : ['Dokumentasi kegiatan dari rujukan berita resmi daerah'],
      sourceUrl,
      sourceLabel,
      displayMode,
    };

    const events = readJson<PeriodicEvent[]>(EVENTS_FILE, INITIAL_EVENTS);
    events.unshift(newEvent);
    writeJson(EVENTS_FILE, events);
    res.status(201).json({event: newEvent});
  });

  app.put('/api/events/:id', requireVerifiedAdmin, (req: Request, res: Response) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const events = readJson<PeriodicEvent[]>(EVENTS_FILE, INITIAL_EVENTS);
    const idx = events.findIndex((ev) => ev.id === id);
    if (idx === -1) {
      res.status(404).json({error: 'Berita tidak ditemukan.'});
      return;
    }

    const current = events[idx];
    const body = req.body as Partial<PeriodicEvent>;
    const title = typeof body.title === 'string' ? body.title.trim() : current.title;
    const summaryRaw = typeof body.summary === 'string' ? body.summary.trim() : current.summary;
    const content = typeof body.content === 'string' ? body.content.trim() : current.content;
    const locationLabel = typeof body.locationLabel === 'string' ? body.locationLabel.trim() : current.locationLabel;
    const organizer = typeof body.organizer === 'string' ? body.organizer.trim() : current.organizer;
    const eventDate = typeof body.eventDate === 'string' ? body.eventDate.trim() : current.eventDate;

    const validCategories = ['Wisata', 'Olahraga Publik', 'Komunitas'] as const;
    const validFrequencies = ['Mingguan', 'Bulanan', 'Tahunan'] as const;
    const validDisplayModes = ['media-and-text', 'image-only', 'text-only'] as const;

    const category = validCategories.includes(body.category as PeriodicEvent['category'])
      ? (body.category as PeriodicEvent['category'])
      : current.category;
    const frequency = validFrequencies.includes(body.frequency as PeriodicEvent['frequency'])
      ? (body.frequency as PeriodicEvent['frequency'])
      : current.frequency;
    const displayMode = validDisplayModes.includes(body.displayMode as NonNullable<PeriodicEvent['displayMode']>)
      ? (body.displayMode as NonNullable<PeriodicEvent['displayMode']>)
      : current.displayMode ?? 'media-and-text';

    const summary = summaryRaw || (displayMode === 'image-only' ? title : '');
    if (!title || !summary || !locationLabel || !organizer || !eventDate) {
      res.status(400).json({error: 'Mohon lengkapi judul, ringkasan, lokasi, penyelenggara, dan tanggal.'});
      return;
    }

    const validatedUploadedOrLocalImg = validateSafeLocalEventImage(body.imageUrl);
    const fallbackImageByCategory: Record<PeriodicEvent['category'], string> = {
      Wisata: '/src/assets/images/event_festival_budaya_1796264324463.jpg',
      'Olahraga Publik': '/src/assets/images/event_lari_pagi_1796264323485.jpg',
      Komunitas: '/src/assets/images/event_desa_wisata_1796264325324.jpg',
    };
    const resolvedImageUrl =
      displayMode === 'text-only'
        ? ''
        : validatedUploadedOrLocalImg ?? (body.imageUrl === '' ? '' : current.imageUrl || fallbackImageByCategory[category]);

    const sourceUrl =
      body.sourceUrl === ''
        ? undefined
        : validateSafeExternalUrl(body.sourceUrl) ?? current.sourceUrl;
    const sourceLabel =
      typeof body.sourceLabel === 'string' && body.sourceLabel.trim()
        ? body.sourceLabel.trim().slice(0, 80)
        : sourceUrl && sourceUrl.includes('instagram.com')
          ? 'Instagram @pariwisatahsu'
          : current.sourceLabel;

    const updatedEvent: PeriodicEvent = {
      ...current,
      title: title.slice(0, 140),
      summary: summary.slice(0, 280),
      content: (content || summary).slice(0, 1600),
      category,
      frequency,
      eventDate: eventDate.slice(0, 20),
      locationLabel: locationLabel.slice(0, 120),
      organizer: organizer.slice(0, 100),
      imageUrl: resolvedImageUrl,
      highlights: Array.isArray(body.highlights)
        ? body.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 4)
        : current.highlights,
      sourceUrl,
      sourceLabel,
      displayMode,
    };

    events[idx] = updatedEvent;
    writeJson(EVENTS_FILE, events);
    res.json({event: updatedEvent});
  });

  app.delete('/api/events/:id', requireVerifiedAdmin, (req: Request, res: Response) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const events = readJson<PeriodicEvent[]>(EVENTS_FILE, INITIAL_EVENTS);
    const next = events.filter((ev) => ev.id !== id);
    if (next.length === events.length) {
      res.status(404).json({error: 'Berita tidak ditemukan.'});
      return;
    }
    writeJson(EVENTS_FILE, next);
    res.json({deleted: true, id});
  });

  app.post('/api/events/import-instagram', requireVerifiedAdmin, async (req: Request, res: Response) => {
    const body = req.body as {url?: unknown};
    const check = validateInstagramImportUrl(body?.url ?? 'https://www.instagram.com/pariwisatahsu/');
    if (!check.ok) {
      res.status(400).json({error: check.error});
      return;
    }

    const canonicalUrl = check.url.toString();

    // Case A: Profile link (e.g. https://www.instagram.com/pariwisatahsu/) -> fetch embed feed contextJSON
    if (!check.isPost) {
      const profileRes = await safeInstagramFetch(`${canonicalUrl}embed/`, 'curl/8.5.0');
      const profileCtx = profileRes?.ok ? parseProfileContextJson(profileRes.html) : null;

      if (profileCtx && profileCtx.posts.length > 0) {
        const cachedPosts = await Promise.all(
          profileCtx.posts.map(async (p) => ({
            shortcode: p.shortcode,
            postUrl: p.postUrl,
            imageUrl: p.rawImageUrl ? await downloadAndCacheInstagramImage(p.rawImageUrl) : undefined,
            caption: p.caption,
            eventDate: p.eventDate,
            isVideo: p.isVideo,
          }))
        );

        const usablePosts = cachedPosts.filter((p) => p.imageUrl || p.caption);
        const primary = usablePosts.find((p) => p.caption && p.imageUrl) ?? usablePosts[0];

        if (primary) {
          const firstSentence = primary.caption
            ? (primary.caption.split(/[.!?\n]/)[0]?.trim() ?? '')
            : '';
          const suggestedTitle =
            (firstSentence.length >= 8 && firstSentence.length <= 120 ? firstSentence : '') ||
            `${profileCtx.fullName} — Dokumentasi Kegiatan (${primary.eventDate})`;
          const suggestedSummary = primary.caption
            ? primary.caption.slice(0, 240)
            : `Dokumentasi terbaru dari akun resmi ${profileCtx.fullName} (@${profileCtx.username}) pada ${primary.eventDate}.`;
          const suggestedContent = primary.caption
            ? primary.caption.slice(0, 1500)
            : `Publikasi kegiatan dari ${profileCtx.fullName} (@${profileCtx.username}) di Instagram.`;

          res.json({
            fetchedFromInstagram: true,
            requiresManualInput: false,
            sourceUrl: primary.postUrl,
            sourceLabel: `Instagram @${profileCtx.username}`,
            extracted: {
              title: suggestedTitle.slice(0, 140),
              summary: suggestedSummary,
              content: suggestedContent,
              category: inferEventCategory(`${suggestedTitle} ${suggestedSummary}`),
              organizer: `${profileCtx.fullName} (@${profileCtx.username})`,
              locationLabel: 'Kab. Hulu Sungai Utara',
              eventDate: primary.eventDate,
              imageUrl: primary.imageUrl,
            },
            recentPosts: usablePosts,
            message: primary.caption
              ? `Berhasil mengambil ${usablePosts.length} postingan terbaru dari @${profileCtx.username}. Pilih salah satu postingan di bawah jika ingin mengganti.`
              : `Berhasil mengambil ${usablePosts.length} foto postingan terbaru dari @${profileCtx.username}. Pilih postingan di bawah dan lengkapi judul/teks jika postingan asli hanya berupa gambar.`,
          });
          return;
        }
      }
    }

    // Case B: Specific Post / Reel link (or profile fallback)
    const shortcode = check.shortcode;
    const embedUrl = shortcode
      ? `https://www.instagram.com/p/${shortcode}/embed/captioned/`
      : `${canonicalUrl}embed/captioned/`;
    const postUrl = shortcode ? `https://www.instagram.com/p/${shortcode}/` : canonicalUrl;

    let extractedTitle = '';
    let extractedCaption = '';
    let extractedRawImage = '';
    let extractedDate: string | undefined;
    let extractedUsername = check.username ?? 'pariwisatahsu';
    let resolvedPostUrl = canonicalUrl;

    // 1. Fetch static SSR embed HTML with curl UA (contains EmbeddedMediaImage + Caption div)
    const embedRes = await safeInstagramFetch(embedUrl, 'curl/8.5.0');
    if (embedRes?.ok && embedRes.html) {
      const embedImg = extractEmbedImage(embedRes.html);
      if (embedImg) extractedRawImage = embedImg;

      const {caption, username} = extractEmbedCaption(embedRes.html);
      if (caption && !/welcome back to instagram|sign in/i.test(caption)) {
        extractedCaption = caption;
      }
      if (username) extractedUsername = username;
    }

    // 2. Fetch main post URL with facebookexternalhit/1.1 UA for og:image, og:title, og:description, date
    const fbRes = await safeInstagramFetch(postUrl, 'facebookexternalhit/1.1');
    if (fbRes?.ok && fbRes.html) {
      const ogTitle = extractMetaTag(fbRes.html, 'property', 'og:title');
      const ogDesc = extractMetaTag(fbRes.html, 'property', 'og:description');
      const metaDesc = extractMetaTag(fbRes.html, 'name', 'description');
      const ogImage = extractMetaTag(fbRes.html, 'property', 'og:image');
      const ogUrl = extractMetaTag(fbRes.html, 'property', 'og:url');

      if (ogUrl && /^https:\/\/www\.instagram\.com\//i.test(ogUrl)) {
        resolvedPostUrl = ogUrl;
      }
      if (!extractedRawImage && ogImage && !/static\.cdninstagram\.com\/rsrc\.php/i.test(ogImage)) {
        extractedRawImage = ogImage;
      }
      if (ogTitle && !/login|page not found/i.test(ogTitle)) {
        extractedTitle = ogTitle
          .replace(/\s*[•|·]\s*Instagram.*$/i, '')
          .replace(/\s*(?:on|di)\s+Instagram(?:\s*:[\s\S]*)?$/i, '')
          .trim();
      }

      const rawMetaDesc = ogDesc || metaDesc;
      if (rawMetaDesc) {
        const parsedDate = parseInstagramMonthDate(rawMetaDesc);
        if (parsedDate) extractedDate = parsedDate;

        const userFromDesc = rawMetaDesc.match(/(?:\d+\s+comments?\s*-\s*|-\s*)?([A-Za-z0-9_.]+)\s+on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}/i);
        if (userFromDesc?.[1]) extractedUsername = userFromDesc[1];

        // Extract quoted caption after "on Month Day, Year: " if embed caption wasn't found
        const colonIdx = rawMetaDesc.search(/on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}\s*:\s*/i);
        if (!extractedCaption && colonIdx >= 0) {
          const afterDate = rawMetaDesc
            .slice(colonIdx)
            .replace(/^on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}\s*:\s*/i, '')
            .replace(/^["'“]+|["'”]+$/g, '')
            .trim();
          if (afterDate.length > 3) {
            extractedCaption = afterDate;
          }
        }
      }
    }

    const cachedImageUrl = extractedRawImage
      ? await downloadAndCacheInstagramImage(extractedRawImage)
      : undefined;

    if (extractedCaption || cachedImageUrl) {
      const cleanLines = extractedCaption ? extractedCaption.trim() : '';
      const firstSentence = cleanLines ? (cleanLines.split(/[.!?\n]/)[0]?.trim() ?? '') : '';
      const dateSuffix = extractedDate ? ` (${extractedDate})` : '';
      const accountTitle = extractedTitle || `Bidang Pariwisata Kab. HSU (@${extractedUsername})`;
      const suggestedTitle =
        (firstSentence.length >= 10 && firstSentence.length <= 120 ? firstSentence : '') ||
        `${accountTitle}${dateSuffix}`;
      const suggestedSummary = cleanLines
        ? cleanLines.slice(0, 240)
        : `Dokumentasi kegiatan dari ${accountTitle}${dateSuffix}.`;
      const suggestedContent = cleanLines
        ? cleanLines.slice(0, 1500)
        : `Publikasi kegiatan dari ${accountTitle} di Instagram (${resolvedPostUrl}).`;
      const suggestedCategory = inferEventCategory(`${suggestedTitle} ${cleanLines}`);

      res.json({
        fetchedFromInstagram: true,
        requiresManualInput: false,
        sourceUrl: resolvedPostUrl,
        sourceLabel: `Instagram @${extractedUsername}`,
        extracted: {
          title: suggestedTitle.slice(0, 140),
          summary: suggestedSummary,
          content: suggestedContent,
          category: suggestedCategory,
          organizer: `${extractedTitle || 'Disporapar HSU'} (@${extractedUsername})`,
          locationLabel: 'Kab. Hulu Sungai Utara',
          eventDate: extractedDate,
          imageUrl: cachedImageUrl,
        },
        message: cleanLines && cachedImageUrl
          ? 'Foto dan teks berita dari tautan Instagram berhasil ditarik.'
          : cachedImageUrl
            ? 'Foto berhasil ditarik dari Instagram! Postingan tersebut tidak menyertakan teks caption panjang—Anda dapat langsung menerbitkan atau melengkapi judul dan ringkasannya.'
            : 'Data teks dari tautan Instagram berhasil ditarik.',
      });
      return;
    }

    res.json({
      fetchedFromInstagram: false,
      requiresManualInput: true,
      sourceUrl: canonicalUrl,
      sourceLabel: 'Instagram @pariwisatahsu',
      extracted: {
        organizer: 'Disporapar HSU (@pariwisatahsu)',
        locationLabel: 'Kab. Hulu Sungai Utara',
      },
      message:
        'Tautan tersebut belum dapat dibaca otomatis (akun privat atau tautan belum mengarah ke postingan publik). Anda tetap bisa menempel teks caption IG atau mengunggah gambar langsung di bawah.',
    });
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : {server: httpServer},
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`JelajahNusa server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
