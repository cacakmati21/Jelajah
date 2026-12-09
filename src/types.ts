export type AppTab = 'dashboard' | 'wisata' | 'olahraga' | 'offline';

export type TravelModeKey = 'DRIVING' | 'TWO_WHEELER' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface GooglePlaceReview {
  rating?: number;
  text?: string;
  relativePublishTimeDescription?: string;
  authorName: string;
  authorUri?: string;
  authorPhotoUri?: string;
}

export interface GooglePhotoAttribution {
  displayName: string;
  uri?: string;
}

export interface CachedPlace {
  id: string;
  name: string;
  address: string;
  location: LatLngPoint;
  category: 'wisata' | 'olahraga';
  subCategory: string;
  primaryType?: string;
  primaryTypeDisplayName?: string;
  businessStatus?: string;
  rating?: number;
  userRatingCount?: number;
  isOpenNow?: boolean | null;
  weekdayDescriptions?: string[];
  editorialSummary?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  photoUrl?: string;
  photoUrls?: string[];
  photoAttribution?: GooglePhotoAttribution | null;
  facilityHighlights?: string[];
  googleReviews?: GooglePlaceReview[];
  cachedAt: string;
  isAdminManaged?: boolean;
  kecamatanId?: string;
  kecamatanName?: string;
  villageLabel?: string;
  openingHoursSummary?: string;
}

export interface CustomPlaceInput {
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
}

export interface RouteStepRecord {
  index: number;
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  startLocation?: LatLngPoint;
  endLocation?: LatLngPoint;
}

export interface CachedRoute {
  id: string;
  placeId: string;
  destinationName: string;
  origin: LatLngPoint;
  destination: LatLngPoint;
  travelMode: TravelModeKey;
  distanceMeters: number;
  durationSeconds: number;
  path: LatLngPoint[];
  steps: RouteStepRecord[];
  cachedAt: string;
}

export interface CommunityReview {
  id: string;
  placeId: string;
  placeName: string;
  authorName: string;
  rating: number;
  comment: string;
  visitMode: 'wisata' | 'olahraga';
  createdAt: string;
  pendingSync?: boolean;
}

export type EventDisplayMode = 'media-and-text' | 'image-only' | 'text-only';

export interface PeriodicEvent {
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
  displayMode?: EventDisplayMode;
}

export interface VillageEntry {
  name: string;
  type: 'Desa' | 'Kelurahan';
}

export interface RegionHub {
  id: string;
  shortName: string;
  label: string;
  summaryLabel: string;
  province: string;
  center: LatLngPoint;
  resolveViaPlaces?: boolean;
  villages: VillageEntry[];
}

const toDesa = (names: string[]): VillageEntry[] =>
  names.map((name) => ({name, type: 'Desa'}));

const toKelurahan = (names: string[]): VillageEntry[] =>
  names.map((name) => ({name, type: 'Kelurahan'}));

const HSU_FALLBACK_CENTER: LatLngPoint = {lat: -2.4177, lng: 115.2494};

export const HSU_HUBS: RegionHub[] = [
  {
    id: 'amuntai-selatan',
    shortName: 'Amuntai Selatan',
    label: 'Amuntai Selatan (30 Desa)',
    summaryLabel: '30 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.4631, lng: 115.2442},
    villages: toDesa([
      'Bajawit',
      'Banyu Hirang',
      'Cangkering',
      'Cempaka',
      'Harusan Telaga',
      'Ilir Mesjid',
      'Jarang Kuantan',
      'Jumba',
      'Kayakah',
      'Keramat',
      'Kota Raja',
      'Kutai Kecil',
      'Mamar',
      'Murung Panggang',
      'Murung Sari',
      'Padang Darat',
      'Padang Tanggul',
      'Panyiuran',
      'Pulau Tambak',
      'Rukam Hilir',
      'Rukam Hulu',
      'Simpang Empat',
      'Simpang Tiga',
      'Telaga Hanyar',
      'Telaga Sari',
      'Telaga Silaba',
      'Teluk Baru',
      'Teluk Paring',
      'Teluk Sari',
      'Ujung Murung',
    ]),
  },
  {
    id: 'amuntai-tengah',
    shortName: 'Amuntai Tengah',
    label: 'Amuntai Tengah (5 Kel. & 24 Desa)',
    summaryLabel: '5 Kelurahan & 24 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.4177, lng: 115.2494},
    villages: [
      ...toKelurahan([
        'Antasari',
        'Kebun Sari',
        'Murung Sari',
        'Paliwara',
        'Sungai Malang',
      ]),
      ...toDesa([
        'Danau Ceramin',
        'Datu Kuning',
        'Harus',
        'Harusan',
        'Hulu Pasar',
        'Kandang Halang',
        'Kembang Kuning',
        'Kota Raden Hilir',
        'Kota Raden Hulu',
        'Mawar Sari',
        'Muara Tapus',
        'Palampitan Hilir',
        'Palampitan Hulu',
        'Pasar Senin',
        'Pinang Habang',
        'Pinang Kara',
        'Rantawan',
        'Sungai Baring',
        'Sungai Karias',
        'Tambalangan',
        'Tangga Ulin Hilir',
        'Tangga Ulin Hulu',
        'Tapus',
        'Tigarun',
      ]),
    ],
  },
  {
    id: 'amuntai-utara',
    shortName: 'Amuntai Utara',
    label: 'Amuntai Utara (26 Desa)',
    summaryLabel: '26 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.3694, lng: 115.2528},
    villages: toDesa([
      'Air Tawar',
      'Cakru',
      'Guntung',
      'Kamayahan',
      'Kuangan',
      'Muara Baruh',
      'Murung Karangan',
      'Padang Basar',
      'Padang Basar Hilir',
      'Padang Luar',
      'Pakacangan',
      'Pakapuran',
      'Pamintangan',
      'Panangian',
      'Panangkalaan',
      'Panangkalaan Hulu',
      'Pandawanan',
      'Panyaungan',
      'Pimping',
      'Sungai Turak',
      'Sungai Turak Dalam',
      'Tabalong Mati',
      'Tabing Liring',
      'Tayur',
      'Telaga Bamban',
      'Teluk Daun',
    ]),
  },
  {
    id: 'babirik',
    shortName: 'Babirik',
    label: 'Babirik (23 Desa)',
    summaryLabel: '23 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.5485, lng: 115.1415},
    villages: toDesa([
      'Babirik Hilir',
      'Babirik Hulu',
      'Hambuku Baru',
      'Hambuku Hilir',
      'Hambuku Lima',
      'Kalumpang Dalam',
      'Kalumpang Luar',
      'Murung Kupang',
      'Murung Panti Hilir',
      'Murung Panti Hulu',
      'Pajukungan Hilir',
      'Pajukungan Hulu',
      'Parupukan',
      'Sungai Dalam',
      'Sungai Durait Hilir',
      'Sungai Durait Hulu',
      'Sungai Durait Tengah',
      'Sungai Luang Hilir',
      'Sungai Luang Hulu',
      'Sungai Janjam',
      'Sungai Nyiur',
      'Sungai Papuyu',
      'Teluk Limbung',
    ]),
  },
  {
    id: 'banjang',
    shortName: 'Banjang',
    label: 'Banjang (20 Desa)',
    summaryLabel: '20 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: HSU_FALLBACK_CENTER,
    resolveViaPlaces: true,
    villages: toDesa([
      'Banjang',
      'Baruh Tabing',
      'Beringin',
      'Danau Terate',
      'Garunggang',
      'Kalintamui',
      'Kaludan Besar',
      'Kaludan Kecil',
      'Karias Dalam',
      'Lok Bangkai',
      'Murung Padang',
      'Palanjungan Sari',
      'Pandulangan',
      'Patarikan',
      'Pawalutan',
      'Pulau Damar',
      'Rantau Bujur',
      'Sungai Bahadangan',
      'Teluk Buluh',
      'Teluk Sarikat',
    ]),
  },
  {
    id: 'danau-panggang',
    shortName: 'Danau Panggang',
    label: 'Danau Panggang (16 Desa)',
    summaryLabel: '16 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.515, lng: 115.055},
    villages: toDesa([
      'Baru',
      'Bitin',
      'Danau Panggang',
      'Darussalam',
      'Longkong',
      'Manarap',
      'Manarap Hulu',
      'Palukahan',
      'Pandamaan',
      'Pararain',
      'Rintisan',
      'Sungai Namang',
      'Sungai Panangah',
      'Sarang Burung',
      'Telaga Mas',
      'Teluk Mesjid',
    ]),
  },
  {
    id: 'haur-gading',
    shortName: 'Haur Gading',
    label: 'Haur Gading (18 Desa)',
    summaryLabel: '18 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: HSU_FALLBACK_CENTER,
    resolveViaPlaces: true,
    villages: toDesa([
      'Bayur',
      'Haur Gading',
      'Jingah Bujur',
      'Keramat',
      'Lok Soga',
      'Palimbangan',
      'Palimbang Gusti',
      'Palimbang Sari',
      'Panawakan',
      'Pihaung',
      'Polantani',
      'Sungai Binuang',
      'Sungai Limas',
      'Tambak Sari Panji',
      'Tangkawang',
      'Teluk Haur',
      'Tuhuran',
      'Waringin',
    ]),
  },
  {
    id: 'paminggir',
    shortName: 'Paminggir',
    label: 'Paminggir (7 Desa)',
    summaryLabel: '7 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.441, lng: 115.012},
    villages: toDesa([
      'Ambahai',
      'Bararawa',
      'Pal Batu',
      'Paminggir',
      'Paminggir Seberang',
      'Sapala',
      'Tampakang',
    ]),
  },
  {
    id: 'sungai-pandan',
    shortName: 'Sungai Pandan',
    label: 'Sungai Pandan (33 Desa)',
    summaryLabel: '33 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: {lat: -2.4872, lng: 115.1978},
    villages: toDesa([
      'Banyu Tajun Dalam',
      'Banyu Tajun Hilir',
      'Banyu Tajun Hulu',
      'Banyu Tajun Pangkalan',
      'Hambuku Hulu',
      'Hambuku Pasar',
      'Hambuku Raya',
      'Hambuku Tengah',
      'Jalan Lurus',
      'Murung Asam',
      'Padang Bangkal',
      'Pandulangan',
      'Pangkalan Sari',
      'Pondok Babaris',
      'Putat Atas',
      'Rantau Karau Hilir',
      'Rantau Karau Hulu',
      'Rantau Karau Raya',
      'Rantau Karau Tengah',
      'Sungai Kuini',
      'Sungai Pandan Hilir',
      'Sungai Pandan Hulu',
      'Sungai Pandan Tengah',
      'Sungai Pinang',
      'Sungai Sandung',
      'Tambalangan',
      'Tambalangan Kecil',
      'Tambalangan Tengah',
      'Tapus Dalam',
      'Tatah Laban',
      'Teluk Betung',
      'Teluk Mesjid',
      'Teluk Sinar',
    ]),
  },
  {
    id: 'sungai-tabukan',
    shortName: 'Sungai Tabukan',
    label: 'Sungai Tabukan (17 Desa)',
    summaryLabel: '17 Desa',
    province: 'Kab. Hulu Sungai Utara',
    center: HSU_FALLBACK_CENTER,
    resolveViaPlaces: true,
    villages: toDesa([
      'Banua Hanyar',
      'Galagah',
      'Galagah Hulu',
      'Gampa Raya',
      'Hilir Mesjid',
      'Nelayan',
      'Pasar Sabtu',
      'Pematang Benteng',
      'Pematang Benteng Hilir',
      'Rantau Bujur Darat',
      'Rantau Bujur Hilir',
      'Rantau Bujur Hulu',
      'Rantau Bujur Tengah',
      'Sungai Haji',
      'Sungai Tabukan',
      'Tambalang Raya',
      'Teluk Cati',
    ]),
  },
];
