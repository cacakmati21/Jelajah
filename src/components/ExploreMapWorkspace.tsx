import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  BookmarkCheck,
  BookmarkPlus,
  Clock,
  Compass,
  ExternalLink,
  Globe,
  ImageOff,
  Info,
  LocateFixed,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  Star,
  UserCheck,
} from 'lucide-react';
import type {
  CachedPlace,
  CachedRoute,
  CommunityReview,
  GooglePlaceReview,
  LatLngPoint,
  TravelModeKey,
} from '../types';
import {HSU_HUBS} from '../types';
import {
  formatDistance,
  formatDuration,
  formatIndonesianDate,
  haversineDistanceMeters,
  isQuotaError,
} from '../lib/geo';
import {sanitizeCustomPlaceId} from '../lib/customPlacesService';
import {
  getOfflinePlaces,
  getOfflineRoutes,
  getPendingReviews,
  queuePendingReview,
  savePlaceOffline,
  saveRouteOffline,
} from '../lib/offlineDb';
import {OfflineVectorNavigator} from './OfflineVectorNavigator';

interface ExploreMapWorkspaceProps {
  mode: 'wisata' | 'olahraga';
  isOffline: boolean;
  onOfflineDataChanged: () => void;
  customPlaces?: CachedPlace[];
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onEditPlace?: (place: CachedPlace) => void;
  focusedPlace?: CachedPlace | null;
  onFocusedPlaceHandled?: () => void;
}

interface FilterOption {
  id: string;
  label: string;
  includedPrimaryTypes: string[];
  textHint: string;
}

const WISATA_FILTERS: FilterOption[] = [
  {
    id: 'all-wisata',
    label: 'Semua Wisata',
    includedPrimaryTypes: ['tourist_attraction', 'park', 'museum'],
    textHint: 'destinasi wisata alam budaya',
  },
  {
    id: 'alam',
    label: 'Alam & Taman',
    includedPrimaryTypes: ['park', 'national_park', 'campground'],
    textHint: 'wisata alam pantai taman nasional',
  },
  {
    id: 'budaya',
    label: 'Budaya & Sejarah',
    includedPrimaryTypes: ['museum', 'historical_landmark', 'art_gallery'],
    textHint: 'museum cagar budaya sejarah',
  },
  {
    id: 'rekreasi',
    label: 'Rekreasi Keluarga',
    includedPrimaryTypes: ['amusement_park', 'zoo', 'aquarium'],
    textHint: 'taman rekreasi keluarga',
  },
];

const OLAHRAGA_FILTERS: FilterOption[] = [
  {
    id: 'all-olahraga',
    label: 'Semua Sarana',
    includedPrimaryTypes: ['sports_complex', 'stadium', 'fitness_center', 'park'],
    textHint: 'sarana olahraga publik lapangan GOR pusat kebugaran',
  },
  {
    id: 'lapangan',
    label: 'Lapangan & GOR',
    includedPrimaryTypes: ['stadium', 'sports_complex', 'sports_club'],
    textHint: 'lapangan olahraga GOR stadion futsal basket',
  },
  {
    id: 'gym',
    label: 'Pusat Kebugaran',
    includedPrimaryTypes: ['fitness_center', 'gym'],
    textHint: 'pusat kebugaran gym fitness',
  },
  {
    id: 'outdoor',
    label: 'Lintasan & Taman',
    includedPrimaryTypes: ['park', 'swimming_pool'],
    textHint: 'taman olahraga jogging track kolam renang umum',
  },
];

const TRAVEL_MODES: Array<{key: TravelModeKey; label: string}> = [
  {key: 'DRIVING', label: 'Mobil'},
  {key: 'TWO_WHEELER', label: 'Motor'},
  {key: 'WALKING', label: 'Jalan Kaki'},
  {key: 'BICYCLING', label: 'Sepeda'},
  {key: 'TRANSIT', label: 'Transit'},
];

function extractLatLng(loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined): LatLngPoint | null {
  if (!loc) return null;
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    return {
      lat: (loc as google.maps.LatLng).lat(),
      lng: (loc as google.maps.LatLng).lng(),
    };
  }
  const lit = loc as google.maps.LatLngLiteral;
  if (typeof lit.lat === 'number' && typeof lit.lng === 'number') {
    return {lat: lit.lat, lng: lit.lng};
  }
  return null;
}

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

function formatBusinessStatusLabel(status?: string | null): string | null {
  if (!status) return null;
  switch (status) {
    case 'OPERATIONAL':
      return 'Beroperasi Normal';
    case 'CLOSED_TEMPORARILY':
      return 'Tutup Sementara';
    case 'CLOSED_PERMANENTLY':
      return 'Tutup Permanen';
    default:
      return null;
  }
}

function mapPlaceToRecord(
  place: google.maps.places.Place,
  mode: 'wisata' | 'olahraga',
  subCategory: string,
  isOpenNow: boolean | null = null
): CachedPlace | null {
  const pt = extractLatLng(place.location);
  if (!pt || !place.id) return null;

  const photoUrls: string[] = [];
  let photoAttribution: CachedPlace['photoAttribution'] = null;
  if (place.photos && place.photos.length > 0) {
    for (const ph of place.photos.slice(0, 4)) {
      try {
        const uri = ph.getURI({maxWidth: 800, maxHeight: 520});
        if (uri) photoUrls.push(uri);
      } catch {
        // Ignore individual photo URI failure
      }
    }
    const attr = place.photos[0].authorAttributions?.[0];
    if (attr?.displayName) {
      photoAttribution = {displayName: attr.displayName, uri: attr.uri ?? undefined};
    }
  }

  const facilityHighlights: string[] = [];
  if (place.parkingOptions?.hasFreeParkingLot === true) {
    facilityHighlights.push('Area parkir gratis');
  }
  if (place.parkingOptions?.hasFreeStreetParking === true) {
    facilityHighlights.push('Parkir tepi jalan gratis');
  }
  if (place.parkingOptions?.hasFreeGarageParking === true) {
    facilityHighlights.push('Parkir gedung gratis');
  }
  if (place.accessibilityOptions?.hasWheelchairAccessibleEntrance === true) {
    facilityHighlights.push('Akses pintu kursi roda');
  }
  if (place.accessibilityOptions?.hasWheelchairAccessibleParking === true) {
    facilityHighlights.push('Parkir ramah kursi roda');
  }
  if (place.accessibilityOptions?.hasWheelchairAccessibleRestroom === true) {
    facilityHighlights.push('Toilet ramah kursi roda');
  }

  const googleReviews: GooglePlaceReview[] = (place.reviews ?? []).map((rev) => ({
    rating: rev.rating ?? undefined,
    text: rev.text ?? undefined,
    relativePublishTimeDescription: rev.relativePublishTimeDescription ?? undefined,
    authorName: rev.authorAttribution?.displayName ?? 'Pengguna Google Maps',
    authorUri: rev.authorAttribution?.uri ?? undefined,
    authorPhotoUri: rev.authorAttribution?.photoURI ?? undefined,
  }));

  return {
    id: place.id,
    name: place.displayName ?? 'Lokasi Tanpa Nama',
    address: place.formattedAddress ?? 'Alamat belum tersedia',
    location: pt,
    category: mode,
    subCategory,
    primaryType: place.primaryType ?? undefined,
    primaryTypeDisplayName: place.primaryTypeDisplayName ?? undefined,
    businessStatus: place.businessStatus ?? undefined,
    rating: typeof place.rating === 'number' ? place.rating : undefined,
    userRatingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
    isOpenNow,
    weekdayDescriptions: place.regularOpeningHours?.weekdayDescriptions ?? undefined,
    editorialSummary: place.editorialSummary ?? undefined,
    nationalPhoneNumber: place.nationalPhoneNumber ?? undefined,
    websiteUri: place.websiteURI ?? undefined,
    googleMapsUri: place.googleMapsURI ?? undefined,
    photoUrl: photoUrls[0],
    photoUrls: photoUrls.length > 0 ? photoUrls : undefined,
    photoAttribution,
    facilityHighlights: facilityHighlights.length > 0 ? facilityHighlights : undefined,
    googleReviews: googleReviews.length > 0 ? googleReviews : undefined,
    cachedAt: new Date().toISOString(),
  };
}

export const ExploreMapWorkspace: React.FC<ExploreMapWorkspaceProps> = ({
  mode,
  isOffline,
  onOfflineDataChanged,
  customPlaces = [],
  isAdmin = false,
  onOpenAdmin,
  onEditPlace,
  focusedPlace = null,
  onFocusedPlaceHandled,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const filterOptions = mode === 'wisata' ? WISATA_FILTERS : OLAHRAGA_FILTERS;
  const [selectedHubId, setSelectedHubId] = useState<string>('amuntai-tengah');
  const [selectedVillageKey, setSelectedVillageKey] = useState<string>('');
  const [resolvedAreaCenter, setResolvedAreaCenter] = useState<LatLngPoint | null>(null);
  const [showVillageDirectory, setShowVillageDirectory] = useState<boolean>(false);
  const [activeFilterId, setActiveFilterId] = useState<string>(filterOptions[0].id);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [places, setPlaces] = useState<CachedPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<CachedPlace | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Offline saved IDs lookup (plain Record, never `new Map()` due to shadowing)
  const [savedPlaceIds, setSavedPlaceIds] = useState<Record<string, boolean>>({});
  const [savedRoutes, setSavedRoutes] = useState<CachedRoute[]>([]);
  const [savingOfflineId, setSavingOfflineId] = useState<string | null>(null);

  // Real-time location & navigation state
  const [userPosition, setUserPosition] = useState<LatLngPoint | null>(null);
  const [gpsActive, setGpsActive] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const [travelMode, setTravelMode] = useState<TravelModeKey>('DRIVING');
  const [activeRoute, setActiveRoute] = useState<CachedRoute | null>(null);
  const [computingRoute, setComputingRoute] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  // Live navigation simulation along computed route
  const [navSimRunning, setNavSimRunning] = useState<boolean>(false);
  const [navSimIndex, setNavSimIndex] = useState<number>(0);

  // Reviews state (Google + Community)
  const [communityReviews, setCommunityReviews] = useState<CommunityReview[]>([]);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [reviewAuthor, setReviewAuthor] = useState<string>('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  const [markerRef, selectedMarker] = useAdvancedMarkerRef();
  const [infoWindowOpen, setInfoWindowOpen] = useState<boolean>(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [brokenProfilePhotos, setBrokenProfilePhotos] = useState<Record<string, boolean>>({});
  const profileSectionRef = useRef<HTMLDivElement | null>(null);

  // Reset filter when mode switches between wisata <-> olahraga
  useEffect(() => {
    setActiveFilterId(mode === 'wisata' ? WISATA_FILTERS[0].id : OLAHRAGA_FILTERS[0].id);
    setSearchQuery('');
    setSelectedPlace(null);
    setInfoWindowOpen(false);
    setActivePhotoIndex(0);
  }, [mode]);

  const refreshSavedCacheLookup = useCallback(async () => {
    const [cachedPlaces, cachedRoutes] = await Promise.all([
      getOfflinePlaces(),
      getOfflineRoutes(),
    ]);
    const mapLookup: Record<string, boolean> = {};
    for (const p of cachedPlaces) {
      mapLookup[p.id] = true;
    }
    setSavedPlaceIds(mapLookup);
    setSavedRoutes(cachedRoutes);
    if (isOffline) {
      const modeFiltered = cachedPlaces.filter((p) => p.category === mode);
      setPlaces(modeFiltered);
      if (modeFiltered.length > 0 && !selectedPlace) {
        setSelectedPlace(modeFiltered[0]);
      }
      if (cachedRoutes.length > 0 && !activeRoute) {
        setActiveRoute(cachedRoutes[0]);
      }
    }
  }, [isOffline, mode, selectedPlace, activeRoute]);

  useEffect(() => {
    void refreshSavedCacheLookup();
  }, [refreshSavedCacheLookup]);

  const activeHub = useMemo(
    () => HSU_HUBS.find((h) => h.id === selectedHubId) ?? HSU_HUBS[0],
    [selectedHubId]
  );

  const selectedVillage = useMemo(() => {
    if (!selectedVillageKey) return null;
    const [vType, ...rest] = selectedVillageKey.split('::');
    const vName = rest.join('::');
    return activeHub.villages.find((v) => v.type === vType && v.name === vName) ?? null;
  }, [activeHub, selectedVillageKey]);

  const currentCenter = useMemo<LatLngPoint>(() => {
    if (userPosition) return userPosition;
    if (resolvedAreaCenter) return resolvedAreaCenter;
    return activeHub.center;
  }, [activeHub, resolvedAreaCenter, userPosition]);

  const matchingCustomPlaces = useMemo(() => {
    const activeFilter =
      filterOptions.find((f) => f.id === activeFilterId) ?? filterOptions[0];
    const isAllFilter = activeFilterId === 'all-wisata' || activeFilterId === 'all-olahraga';
    const q = searchQuery.trim().toLowerCase();

    return customPlaces.filter((cp) => {
      if (cp.category !== mode) return false;
      if (cp.kecamatanId && cp.kecamatanId !== selectedHubId && !q) {
        return false;
      }
      if (
        selectedVillage &&
        cp.villageLabel &&
        !cp.villageLabel.toLowerCase().includes(selectedVillage.name.toLowerCase())
      ) {
        return false;
      }
      if (
        !isAllFilter &&
        cp.subCategory !== activeFilter.label &&
        cp.subCategory !== 'Semua Wisata' &&
        cp.subCategory !== 'Semua Sarana'
      ) {
        return false;
      }
      if (q) {
        const hay = `${cp.name} ${cp.address} ${cp.kecamatanName ?? ''} ${cp.villageLabel ?? ''} ${cp.editorialSummary ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customPlaces, mode, selectedHubId, selectedVillage, activeFilterId, filterOptions, searchQuery]);

  const displayedPlaces = useMemo(() => {
    const seen: Record<string, boolean> = {};
    const merged: CachedPlace[] = [];
    for (const cp of matchingCustomPlaces) {
      seen[cp.id] = true;
      merged.push(cp);
    }
    for (const gp of places) {
      const sanitizedId = sanitizeCustomPlaceId(gp.id);
      if (!seen[gp.id] && !seen[sanitizedId]) {
        seen[gp.id] = true;
        merged.push(gp);
      }
    }
    if (mode === 'olahraga') {
      merged.sort(
        (a, b) =>
          haversineDistanceMeters(currentCenter, a.location) -
          haversineDistanceMeters(currentCenter, b.location)
      );
    }
    return merged;
  }, [matchingCustomPlaces, places, mode, currentCenter]);

  useEffect(() => {
    if (!map || isOffline) return;
    if (!selectedVillage && !activeHub.resolveViaPlaces) {
      map.panTo(activeHub.center);
      map.setZoom(13);
    }
  }, [activeHub, selectedVillage, map, isOffline]);

  // Clear polylines helper
  const clearPolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearPolylines();
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [clearPolylines]);

  // Real-time GPS toggle
  const toggleLiveGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Perangkat tidak mendukung geolokasi GPS.');
      return;
    }
    if (gpsActive && watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setGpsActive(false);
      return;
    }
    setGpsError(null);
    setGpsActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const pt = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        setUserPosition(pt);
        if (map) {
          map.panTo(pt);
        }
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Izin lokasi ditolak. Menggunakan titik kota terpilih.'
            : 'Sinyal GPS lemah, menggunakan koordinat wilayah.'
        );
        setGpsActive(false);
      },
      {enableHighAccuracy: true, maximumAge: 5000, timeout: 10000}
    );
  }, [gpsActive, map]);

  // Search places via Google Places API (New)
  const fetchPlaces = useCallback(
    async (customQuery?: string) => {
      if (isOffline) {
        const cached = (await getOfflinePlaces()).filter((p) => p.category === mode);
        setPlaces(cached);
        return;
      }
      if (!placesLib) return;

      setLoadingPlaces(true);
      setSearchError(null);

      const filterObj =
        filterOptions.find((f) => f.id === activeFilterId) ?? filterOptions[0];
      const hub = HSU_HUBS.find((h) => h.id === selectedHubId) ?? HSU_HUBS[0];

      try {
        let areaCenter: LatLngPoint = hub.center;

        // Resolve real coordinates via Google Places when selecting a Desa/Kelurahan or a Kecamatan without fixed center
        if (selectedVillage || hub.resolveViaPlaces) {
          try {
            const areaQuery = selectedVillage
              ? `${selectedVillage.type} ${selectedVillage.name}, Kecamatan ${hub.shortName}, Kabupaten Hulu Sungai Utara, Kalimantan Selatan`
              : `Kecamatan ${hub.shortName}, Kabupaten Hulu Sungai Utara, Kalimantan Selatan`;
            const {places: areaHits} = await placesLib.Place.searchByText({
              textQuery: areaQuery,
              fields: ['location', 'displayName'],
              maxResultCount: 1,
              language: 'id',
              region: 'id',
            });
            const areaLoc = extractLatLng(areaHits?.[0]?.location);
            if (areaLoc) {
              areaCenter = areaLoc;
              setResolvedAreaCenter(areaLoc);
              if (map && !userPosition) {
                map.panTo(areaLoc);
                map.setZoom(selectedVillage ? 14 : 13);
              }
            }
          } catch (geoErr) {
            if (isQuotaError(geoErr)) throw geoErr;
          }
        } else {
          setResolvedAreaCenter(null);
        }

        const searchCenter = userPosition ?? areaCenter;
        const areaText = selectedVillage
          ? `${selectedVillage.type} ${selectedVillage.name}, Kecamatan ${hub.shortName}, Hulu Sungai Utara`
          : `Kecamatan ${hub.shortName}, Hulu Sungai Utara`;

        const fields = [
          'id',
          'displayName',
          'location',
          'formattedAddress',
          'primaryType',
          'rating',
          'userRatingCount',
          'googleMapsURI',
        ];

        const queryText = (customQuery ?? searchQuery).trim();
        let fetchedPlaces: google.maps.places.Place[] = [];

        if (queryText.length > 0) {
          const {places: textResults} = await placesLib.Place.searchByText({
            textQuery: `${queryText} ${mode === 'olahraga' ? 'olahraga ' : ''}${areaText}`.trim(),
            fields,
            locationBias: {center: searchCenter, radius: 22000},
            maxResultCount: 12,
            language: 'id',
            region: 'id',
          });
          fetchedPlaces = textResults ?? [];
        } else if (selectedVillage) {
          const {places: villageResults} = await placesLib.Place.searchByText({
            textQuery: `${filterObj.textHint} di ${areaText}`,
            fields,
            locationBias: {center: searchCenter, radius: 15000},
            maxResultCount: 12,
            language: 'id',
            region: 'id',
          });
          fetchedPlaces = villageResults ?? [];
          if (fetchedPlaces.length < 3) {
            const {places: districtResults} = await placesLib.Place.searchByText({
              textQuery: `${filterObj.textHint} Kecamatan ${hub.shortName} Hulu Sungai Utara`,
              fields,
              locationBias: {center: searchCenter, radius: 18000},
              maxResultCount: 12,
              language: 'id',
              region: 'id',
            });
            const seen: Record<string, boolean> = {};
            for (const p of fetchedPlaces) {
              if (p.id) seen[p.id] = true;
            }
            for (const p of districtResults ?? []) {
              if (p.id && !seen[p.id]) {
                seen[p.id] = true;
                fetchedPlaces.push(p);
              }
            }
          }
        } else {
          try {
            const {places: nearbyResults} = await placesLib.Place.searchNearby({
              fields,
              locationRestriction: {
                center: searchCenter,
                radius: mode === 'olahraga' ? 10000 : 20000,
              },
              includedPrimaryTypes: filterObj.includedPrimaryTypes,
              maxResultCount: 12,
              rankPreference:
                mode === 'olahraga'
                  ? placesLib.SearchNearbyRankPreference.DISTANCE
                  : placesLib.SearchNearbyRankPreference.POPULARITY,
              language: 'id',
              region: 'id',
            });
            fetchedPlaces = nearbyResults ?? [];
          } catch (nearbyErr) {
            if (isQuotaError(nearbyErr)) throw nearbyErr;
            fetchedPlaces = [];
          }

          if (fetchedPlaces.length < 3) {
            const {places: fallbackResults} = await placesLib.Place.searchByText({
              textQuery: `${filterObj.textHint} Kecamatan ${hub.shortName} Hulu Sungai Utara`,
              fields,
              locationBias: {center: searchCenter, radius: 22000},
              maxResultCount: 12,
              language: 'id',
              region: 'id',
            });
            const seen: Record<string, boolean> = {};
            for (const p of fetchedPlaces) {
              if (p.id) seen[p.id] = true;
            }
            for (const p of fallbackResults ?? []) {
              if (p.id && !seen[p.id]) {
                seen[p.id] = true;
                fetchedPlaces.push(p);
              }
            }
          }
        }

        const mapped = fetchedPlaces
          .map((p) => mapPlaceToRecord(p, mode, filterObj.label))
          .filter((p): p is CachedPlace => p !== null);

        // Sort sports facilities strictly by distance from user/center
        if (mode === 'olahraga') {
          mapped.sort(
            (a, b) =>
              haversineDistanceMeters(searchCenter, a.location) -
              haversineDistanceMeters(searchCenter, b.location)
          );
        }

        setPlaces(mapped);
        if (map && mapped.length > 0 && !selectedVillage) {
          map.panTo(mapped[0].location);
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSearchError(
          'Tidak dapat memuat daftar lokasi saat ini. Periksa koneksi atau gunakan data tersimpan offline.'
        );
      } finally {
        setLoadingPlaces(false);
      }
    },
    [
      isOffline,
      placesLib,
      filterOptions,
      activeFilterId,
      selectedHubId,
      selectedVillage,
      userPosition,
      searchQuery,
      mode,
      map,
    ]
  );

  useEffect(() => {
    if (placesLib || isOffline) {
      void fetchPlaces();
    }
  }, [placesLib, isOffline, mode, activeFilterId, selectedHubId, selectedVillageKey]);

  // Load place details (reviews, photos, hours, contact, facilities) & community reviews when selecting a place
  const handleSelectPlace = useCallback(
    async (place: CachedPlace) => {
      setSelectedPlace(place);
      setActivePhotoIndex(0);
      setInfoWindowOpen(true);
      setReviewFeedback(null);
      if (map && !isOffline) {
        map.panTo(place.location);
        map.setZoom(15);
      }

      // Fetch community reviews from Express API + pending offline queue
      try {
        const pending = (await getPendingReviews()).filter((r) => r.placeId === place.id);
        if (!isOffline) {
          const res = await fetch(`/api/reviews?placeId=${encodeURIComponent(place.id)}`);
          if (res.ok) {
            const data = (await res.json()) as {reviews?: CommunityReview[]};
            setCommunityReviews([...pending, ...(data.reviews ?? [])]);
          } else {
            setCommunityReviews(pending);
          }
        } else {
          setCommunityReviews(pending);
        }
      } catch {
        const pending = (await getPendingReviews()).filter((r) => r.placeId === place.id);
        setCommunityReviews(pending);
      }

      // Fetch rich Google Place fields if online (skip for admin-managed custom entries)
      if (!isOffline && placesLib && !place.isAdminManaged) {
        setLoadingDetails(true);
        try {
          const gPlace = new placesLib.Place({id: place.id});
          await gPlace.fetchFields({
            fields: [
              'displayName',
              'formattedAddress',
              'location',
              'primaryType',
              'primaryTypeDisplayName',
              'businessStatus',
              'rating',
              'userRatingCount',
              'reviews',
              'photos',
              'regularOpeningHours',
              'nationalPhoneNumber',
              'websiteURI',
              'editorialSummary',
              'googleMapsURI',
              'accessibilityOptions',
              'parkingOptions',
            ],
          });
          let openNow: boolean | null = null;
          try {
            const openResult = await gPlace.isOpen();
            if (typeof openResult === 'boolean') {
              openNow = openResult;
            }
          } catch {
            openNow = null;
          }
          const enriched = mapPlaceToRecord(gPlace, place.category, place.subCategory, openNow);
          if (enriched) {
            setSelectedPlace(enriched);
            setPlaces((prev) => prev.map((item) => (item.id === enriched.id ? enriched : item)));
          }
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        } finally {
          setLoadingDetails(false);
        }
      }
    },
    [map, isOffline, placesLib]
  );

  // Select place requested from Admin modal ("Lihat di Peta")
  useEffect(() => {
    if (!focusedPlace) return;
    if (focusedPlace.kecamatanId && HSU_HUBS.some((h) => h.id === focusedPlace.kecamatanId)) {
      setSelectedHubId(focusedPlace.kecamatanId);
      setSelectedVillageKey('');
      setResolvedAreaCenter(null);
    }
    void handleSelectPlace(focusedPlace);
    onFocusedPlaceHandled?.();
  }, [focusedPlace, handleSelectPlace, onFocusedPlaceHandled]);

  // Keep selectedPlace synchronized if added, edited, or removed by admin
  useEffect(() => {
    if (!selectedPlace) return;
    const sanitizedId = sanitizeCustomPlaceId(selectedPlace.id);
    const latest = customPlaces.find(
      (cp) => cp.id === selectedPlace.id || cp.id === sanitizedId
    );
    if (selectedPlace.isAdminManaged && !latest) {
      setSelectedPlace(null);
      setInfoWindowOpen(false);
    } else if (
      latest &&
      (latest.cachedAt !== selectedPlace.cachedAt ||
        latest.name !== selectedPlace.name ||
        !selectedPlace.isAdminManaged)
    ) {
      setSelectedPlace(latest);
    }
  }, [customPlaces, selectedPlace]);

  // Compute real-time route using modern Routes API SDK wrapper
  const handleComputeRoute = useCallback(
    async (destinationPlace: CachedPlace, modeOverride?: TravelModeKey) => {
      const targetMode = modeOverride ?? travelMode;
      const origin = currentCenter;

      if (isOffline) {
        const cached = savedRoutes.find((r) => r.placeId === destinationPlace.id) ?? null;
        if (cached) {
          setActiveRoute(cached);
          setRouteError(null);
        } else {
          setRouteError('Rute untuk lokasi ini belum disimpan. Gunakan kompas peta vektor offline.');
        }
        return;
      }

      if (!routesLib || !map) {
        setRouteError('Layanan rute sedang dimuat.');
        return;
      }

      setComputingRoute(true);
      setRouteError(null);
      setNavSimRunning(false);
      setNavSimIndex(0);
      clearPolylines();

      try {
        const request = {
          origin,
          destination: destinationPlace.location,
          travelMode: targetMode,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
        };

        const response = await (routesLib.Route as unknown as {
          computeRoutes: (req: unknown) => Promise<{routes?: any[]}>;
        }).computeRoutes(request);

        const primaryRoute = response.routes?.[0];
        if (!primaryRoute) {
          setRouteError('Rute tidak ditemukan untuk moda perjalanan ini.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines() as google.maps.Polyline[];
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#0F766E',
            strokeWeight: 6,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        const pathPoints: LatLngPoint[] = [];
        if (Array.isArray(primaryRoute.path)) {
          for (const pt of primaryRoute.path) {
            const extracted = extractLatLng(pt);
            if (extracted) pathPoints.push(extracted);
          }
        }
        if (pathPoints.length === 0 && newPolylines[0]) {
          const p = newPolylines[0].getPath();
          for (let i = 0; i < p.getLength(); i++) {
            const pt = extractLatLng(p.getAt(i));
            if (pt) pathPoints.push(pt);
          }
        }

        const extractedSteps: CachedRoute['steps'] = [];
        const legs = primaryRoute.legs ?? [];
        let stepCounter = 1;
        for (const leg of legs) {
          for (const st of leg.steps ?? []) {
            const instructionText =
              st.instructions ||
              st.navigationInstruction?.instructions ||
              st.maneuver ||
              `Lanjutkan perjalanan langkah ${stepCounter}`;
            extractedSteps.push({
              index: stepCounter++,
              instruction: String(instructionText).replace(/<[^>]+>/g, ''),
              distanceMeters: Number(st.distanceMeters ?? 0),
              durationSeconds: Math.round(Number(st.staticDurationMillis ?? st.durationMillis ?? 60000) / 1000),
              startLocation: extractLatLng(st.startLocation) ?? undefined,
              endLocation: extractLatLng(st.endLocation) ?? undefined,
            });
          }
        }

        const routeRecord: CachedRoute = {
          id: `route-${destinationPlace.id}-${targetMode}`,
          placeId: destinationPlace.id,
          destinationName: destinationPlace.name,
          origin,
          destination: destinationPlace.location,
          travelMode: targetMode,
          distanceMeters: Number(primaryRoute.distanceMeters ?? haversineDistanceMeters(origin, destinationPlace.location)),
          durationSeconds: Math.round(Number(primaryRoute.durationMillis ?? 600000) / 1000),
          path: pathPoints.length > 0 ? pathPoints : [origin, destinationPlace.location],
          steps: extractedSteps,
          cachedAt: new Date().toISOString(),
        };

        setActiveRoute(routeRecord);
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setRouteError('Gagal menghitung rute. Silakan coba moda transportasi lain.');
      } finally {
        setComputingRoute(false);
      }
    },
    [travelMode, currentCenter, isOffline, savedRoutes, routesLib, map, clearPolylines]
  );

  // Live simulation ticker for real-time navigation progress
  useEffect(() => {
    if (!navSimRunning || !activeRoute || activeRoute.path.length < 2) return;
    const timer = window.setInterval(() => {
      setNavSimIndex((prev) => {
        if (prev >= activeRoute.path.length - 1) {
          setNavSimRunning(false);
          return prev;
        }
        return prev + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [navSimRunning, activeRoute]);

  const simulatedPosition = useMemo<LatLngPoint | null>(() => {
    if (!activeRoute || activeRoute.path.length === 0) return null;
    if (!navSimRunning && navSimIndex === 0) return null;
    return activeRoute.path[Math.min(navSimIndex, activeRoute.path.length - 1)] ?? null;
  }, [activeRoute, navSimRunning, navSimIndex]);

  const liveNavProgress = useMemo(() => {
    if (!activeRoute) return null;
    const pos = simulatedPosition ?? userPosition ?? activeRoute.origin;
    const remainingMeters = haversineDistanceMeters(pos, activeRoute.destination);
    const ratio = activeRoute.path.length > 1 ? navSimIndex / (activeRoute.path.length - 1) : 0;
    const remainingSeconds = Math.max(30, Math.round(activeRoute.durationSeconds * (1 - ratio)));
    const stepIndex =
      activeRoute.steps.length > 0
        ? Math.min(activeRoute.steps.length - 1, Math.floor(ratio * activeRoute.steps.length))
        : 0;
    return {
      remainingMeters,
      remainingSeconds,
      currentStep: activeRoute.steps[stepIndex] ?? null,
      percent: Math.round(ratio * 100),
    };
  }, [activeRoute, simulatedPosition, userPosition, navSimIndex]);

  const handleSavePlaceOffline = async (place: CachedPlace) => {
    setSavingOfflineId(place.id);
    try {
      await savePlaceOffline(place);
      if (activeRoute && activeRoute.placeId === place.id) {
        await saveRouteOffline(activeRoute);
      }
      await refreshSavedCacheLookup();
      onOfflineDataChanged();
    } finally {
      setSavingOfflineId(null);
    }
  };

  const handleSaveRouteOffline = async () => {
    if (!activeRoute) return;
    setSavingOfflineId(activeRoute.id);
    try {
      await saveRouteOffline(activeRoute);
      if (selectedPlace && selectedPlace.id === activeRoute.placeId) {
        await savePlaceOffline(selectedPlace);
      }
      await refreshSavedCacheLookup();
      onOfflineDataChanged();
    } finally {
      setSavingOfflineId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlace) return;
    if (!reviewAuthor.trim() || !reviewComment.trim()) {
      setReviewFeedback('Nama dan ulasan wajib diisi.');
      return;
    }

    setSubmittingReview(true);
    setReviewFeedback(null);

    const payload: CommunityReview = {
      id: `local-${Date.now()}`,
      placeId: selectedPlace.id,
      placeName: selectedPlace.name,
      authorName: reviewAuthor.trim(),
      rating: reviewRating,
      comment: reviewComment.trim(),
      visitMode: mode,
      createdAt: new Date().toISOString(),
    };

    try {
      if (isOffline) {
        await queuePendingReview(payload);
        setCommunityReviews((prev) => [{...payload, pendingSync: true}, ...prev]);
        setReviewFeedback('Ulasan disimpan di antrean offline dan akan otomatis terkirim saat terhubung.');
      } else {
        const res = await fetch('/api/reviews', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = (await res.json()) as {review: CommunityReview};
          setCommunityReviews((prev) => [data.review, ...prev]);
          setReviewFeedback('Terima kasih! Ulasan Anda berhasil diterbitkan.');
        } else {
          await queuePendingReview(payload);
          setCommunityReviews((prev) => [{...payload, pendingSync: true}, ...prev]);
          setReviewFeedback('Server sedang sibuk, ulasan disimpan ke antrean offline.');
        }
      }
      setReviewAuthor('');
      setReviewComment('');
      setReviewRating(5);
      onOfflineDataChanged();
    } catch {
      await queuePendingReview(payload);
      setCommunityReviews((prev) => [{...payload, pendingSync: true}, ...prev]);
      setReviewFeedback('Koneksi terputus — ulasan disimpan ke antrean offline.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Workspace Header & Search Toolbar */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-800">
              {mode === 'wisata'
                ? 'Kabupaten Hulu Sungai Utara · Navigasi Real-Time'
                : 'Kabupaten Hulu Sungai Utara · Sarana & Prasarana Olahraga Publik'}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {mode === 'wisata'
                ? 'Peta Destinasi Wisata Hulu Sungai Utara'
                : 'Lapangan & Pusat Kebugaran di Hulu Sungai Utara'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              {mode === 'wisata'
                ? 'Jelajahi wisata di Amuntai hingga kawasan rawa Danau Panggang dan Paminggir, lihat ulasan pengunjung, serta simpan rute offline.'
                : 'Temukan lapangan olahraga, GOR, stadion, dan pusat kebugaran terdekat di kecamatan wilayah Kabupaten Hulu Sungai Utara.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedHubId}
              onChange={(e) => {
                setSelectedHubId(e.target.value);
                setSelectedVillageKey('');
                setResolvedAreaCenter(null);
              }}
              disabled={isOffline}
              aria-label="Pilih kecamatan di Hulu Sungai Utara"
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700 disabled:opacity-50"
            >
              {HSU_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  Kec. {hub.label}
                </option>
              ))}
            </select>

            <select
              value={selectedVillageKey}
              onChange={(e) => setSelectedVillageKey(e.target.value)}
              disabled={isOffline}
              aria-label="Pilih desa atau kelurahan"
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700 disabled:opacity-50"
            >
              <option value="">Semua Desa / Kelurahan ({activeHub.villages.length})</option>
              {activeHub.villages.map((v) => {
                const key = `${v.type}::${v.name}`;
                return (
                  <option key={key} value={key}>
                    {v.type === 'Kelurahan' ? 'Kel.' : 'Desa'} {v.name}
                  </option>
                );
              })}
            </select>

            <button
              type="button"
              onClick={toggleLiveGps}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                gpsActive
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-stone-300 bg-white text-slate-800 hover:bg-stone-100'
              }`}
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              {gpsActive ? 'GPS Live Aktif' : 'Aktifkan GPS Live'}
            </button>

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                disabled={isOffline}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {mode === 'wisata' ? 'Tambah Wisata' : 'Tambah Sarana Olahraga'}
              </button>
            )}
          </div>
        </div>

        {/* Search + Segmented Category Filter */}
        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-t border-stone-200 pt-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchPlaces(searchQuery);
            }}
            className="flex flex-1 max-w-md items-center gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                disabled={isOffline}
                placeholder={
                  mode === 'wisata'
                    ? 'Cari wisata di Amuntai, Alabio, Paminggir...'
                    : 'Cari GOR, stadion, lapangan, gym di HSU...'
                }
                className="w-full rounded-lg border border-stone-300 bg-stone-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:outline-none disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={isOffline || loadingPlaces}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cari
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 p-1">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActiveFilterId(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFilterId === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Administrative Coverage Strip: 10 Kecamatan & Desa/Kelurahan Directory */}
        <div className="mt-3 border-t border-stone-100 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-slate-600">
              Cakupan aktif:{' '}
              <span className="font-semibold text-slate-900">
                Kecamatan {activeHub.shortName}
              </span>{' '}
              ({activeHub.summaryLabel})
              {selectedVillage && (
                <>
                  {' · '}
                  <span className="font-semibold text-emerald-800">
                    {selectedVillage.type} {selectedVillage.name}
                  </span>
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowVillageDirectory((prev) => !prev)}
              className="font-semibold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
            >
              {showVillageDirectory
                ? 'Tutup Daftar Desa & Kelurahan'
                : `Lihat Daftar ${activeHub.villages.length} Desa/Kelurahan`}
            </button>
          </div>

          {showVillageDirectory && (
            <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-slate-700">
                  Pilih Desa / Kelurahan di Kec. {activeHub.shortName} untuk memfilter{' '}
                  {mode === 'wisata' ? 'destinasi wisata' : 'sarana olahraga'}:
                </p>
                {selectedVillageKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedVillageKey('')}
                    className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
                  >
                    Tampilkan Satu Kecamatan
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5">
                {activeHub.villages.map((v) => {
                  const key = `${v.type}::${v.name}`;
                  const isActive = selectedVillageKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={isOffline}
                      onClick={() => setSelectedVillageKey(isActive ? '' : key)}
                      className={`rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors truncate cursor-pointer disabled:opacity-50 ${
                        isActive
                          ? 'border-emerald-700 bg-emerald-700 text-white font-semibold'
                          : 'border-stone-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-900'
                      }`}
                    >
                      {v.type === 'Kelurahan' ? `Kel. ${v.name}` : v.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {gpsError && <p className="mt-2 text-xs text-amber-700">{gpsError}</p>}
        {searchError && <p className="mt-2 text-xs text-red-700">{searchError}</p>}
      </div>

      {/* Main Split Grid: Map / Offline Navigator + Places Directory */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left/Top: Places List */}
        <div className="lg:col-span-4 rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">
              {mode === 'wisata' ? 'Daftar Destinasi' : 'Sarana Olahraga Terdekat'}
              <span className="ml-2 text-xs font-normal text-slate-500 tabular-nums">
                ({displayedPlaces.length})
              </span>
            </h3>
            <button
              type="button"
              onClick={() => void fetchPlaces()}
              disabled={loadingPlaces}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingPlaces ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Muat Ulang
            </button>
          </div>

          <div className="max-h-[540px] divide-y divide-stone-100 overflow-y-auto">
            {loadingPlaces && displayedPlaces.length === 0 ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3, 4].map((skeleton) => (
                  <div key={skeleton} className="h-20 animate-pulse rounded-lg bg-stone-100" />
                ))}
              </div>
            ) : displayedPlaces.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-slate-800">
                  {isOffline
                    ? 'Belum ada lokasi tersimpan di mode luring untuk kategori ini.'
                    : 'Belum ada lokasi ditemukan untuk kata kunci tersebut.'}
                </p>
                {!isOffline && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      void fetchPlaces('');
                    }}
                    className="mt-3 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-stone-100 cursor-pointer"
                  >
                    Reset Pencarian
                  </button>
                )}
              </div>
            ) : (
              displayedPlaces.map((place) => {
                const distMeters = haversineDistanceMeters(currentCenter, place.location);
                const isSelected = selectedPlace?.id === place.id;
                const isSaved = !!savedPlaceIds[place.id];
                return (
                  <div
                    key={place.id}
                    onClick={() => void handleSelectPlace(place)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void handleSelectPlace(place);
                      }
                    }}
                    className={`p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 line-clamp-1">
                        {place.name}
                      </h4>
                      <span className="shrink-0 font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                        {formatDistance(distMeters)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{place.address}</p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span>{place.subCategory}</span>
                        {place.rating && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-slate-800 tabular-nums">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                              {place.rating.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                      {isSaved && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Offline
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Interactive Google Map OR Offline Vector Navigator + Live Navigation HUD */}
        <div className="lg:col-span-8 space-y-5">
          {isOffline ? (
            <OfflineVectorNavigator
              places={displayedPlaces}
              selectedPlace={selectedPlace}
              onSelectPlace={(p) => void handleSelectPlace(p)}
              activeRoute={activeRoute}
              userPosition={userPosition}
              onRequestGps={toggleLiveGps}
            />
          ) : (
            <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
              <div className="h-[460px] lg:h-[520px] w-full relative">
                <GoogleMap
                  defaultCenter={currentCenter}
                  defaultZoom={13}
                  gestureHandling="greedy"
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="gm-map-shell"
                >
                  {/* User Live GPS or Simulated Navigation Marker */}
                  {(simulatedPosition ?? userPosition) && (
                    <AdvancedMarker
                      position={(simulatedPosition ?? userPosition)!}
                      title="Posisi Anda Saat Ini"
                    >
                      <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-amber-500 shadow-md">
                        <div className="h-2 w-2 rounded-full bg-white" />
                      </div>
                    </AdvancedMarker>
                  )}

                  {/* Destination / Sports Facility Markers */}
                  {displayedPlaces.map((place) => {
                    const isSelected = selectedPlace?.id === place.id;
                    return (
                      <AdvancedMarker
                        key={place.id}
                        ref={isSelected ? markerRef : undefined}
                        position={place.location}
                        title={place.name}
                        onClick={() => void handleSelectPlace(place)}
                      >
                        <Pin
                          background={
                            isSelected
                              ? '#0F766E'
                              : mode === 'olahraga'
                                ? '#2563EB'
                                : '#059669'
                          }
                          borderColor="#FFFFFF"
                          glyphColor="#FFFFFF"
                          scale={isSelected ? 1.2 : 1.0}
                        />
                      </AdvancedMarker>
                    );
                  })}

                  {infoWindowOpen && selectedPlace && selectedMarker && (
                    <InfoWindow
                      anchor={selectedMarker}
                      onCloseClick={() => setInfoWindowOpen(false)}
                      maxWidth={260}
                    >
                      <div className="p-1 text-slate-900">
                        <p className="text-sm font-bold">{selectedPlace.name}</p>
                        <p className="mt-1 text-xs text-slate-600">{selectedPlace.address}</p>
                        <button
                          type="button"
                          onClick={() => void handleComputeRoute(selectedPlace)}
                          className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <Navigation className="h-3 w-3" aria-hidden="true" />
                          Arahkan ke Sini
                        </button>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </div>
            </div>
          )}

          {/* Destination Profile Info Directly Below Map */}
          <div ref={profileSectionRef}>
            {!selectedPlace ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                      <Info className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-neutral-950">
                        Profil Info {mode === 'wisata' ? 'Destinasi Wisata' : 'Sarana Olahraga'}
                      </h3>
                      <p className="mt-1 text-sm text-neutral-600 leading-relaxed">
                        Pilih salah satu pin pada peta atau lokasi di daftar untuk menampilkan profil lengkap destinasi, galeri foto, jam operasional, kontak, fasilitas, dan ulasan pengunjung.
                      </p>
                    </div>
                  </div>
                </div>

                {displayedPlaces.length > 0 && (
                  <div className="mt-4 border-t border-neutral-100 pt-4">
                    <p className="text-xs font-medium text-neutral-500">
                      Pilihan cepat {mode === 'wisata' ? 'wisata' : 'lokasi'} di Kec. {activeHub.shortName}:
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {displayedPlaces.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void handleSelectPlace(p)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-800 transition-colors hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-950 cursor-pointer"
                        >
                          <MapPin className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                          <span className="truncate max-w-[200px]">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              (() => {
                const gallery =
                  selectedPlace.photoUrls && selectedPlace.photoUrls.length > 0
                    ? selectedPlace.photoUrls
                    : selectedPlace.photoUrl
                      ? [selectedPlace.photoUrl]
                      : [];
                const activePhoto = gallery[Math.min(activePhotoIndex, Math.max(0, gallery.length - 1))];
                const statusText = formatBusinessStatusLabel(selectedPlace.businessStatus);
                const websiteSafe = safeExternalUrl(selectedPlace.websiteUri);
                const mapsSafe = safeExternalUrl(selectedPlace.googleMapsUri);
                const distToPlace = haversineDistanceMeters(currentCenter, selectedPlace.location);

                return (
                  <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                    {/* Top Profile Header Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50/80 px-5 py-3.5 sm:px-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                        <span className="font-semibold text-emerald-800">
                          Profil Info {mode === 'wisata' ? 'Wisata' : 'Sarana Olahraga'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedPlace.primaryTypeDisplayName ?? selectedPlace.subCategory}</span>
                        {selectedPlace.isOpenNow === true && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-800">Buka Sekarang</span>
                          </>
                        )}
                        {selectedPlace.isOpenNow === false && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-800">Sedang Tutup</span>
                          </>
                        )}
                        {selectedPlace.isOpenNow == null && statusText && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-neutral-700">{statusText}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-xs text-neutral-500">
                        {loadingDetails && <span>Memuat detail…</span>}
                        <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                          {formatDistance(distToPlace)}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 sm:p-6 space-y-6">
                      {/* Identity & Photo Showcase */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
                        {gallery.length > 0 && (
                          <div className="md:col-span-5 space-y-2">
                            <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
                              {activePhoto && !brokenProfilePhotos[activePhoto] ? (
                                <img
                                  src={activePhoto}
                                  alt={selectedPlace.name}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenProfilePhotos((prev) => ({...prev, [activePhoto]: true}))
                                  }
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex flex-col items-center justify-center gap-1.5 text-neutral-400">
                                  <ImageOff className="h-6 w-6" aria-hidden="true" />
                                  <span className="text-xs">Foto tidak tersedia</span>
                                </div>
                              )}
                            </div>

                            {gallery.length > 1 && (
                              <div className="grid grid-cols-4 gap-1.5">
                                {gallery.map((photoSrc, idx) => (
                                  <button
                                    key={`${selectedPlace.id}-ph-${idx}`}
                                    type="button"
                                    onClick={() => setActivePhotoIndex(idx)}
                                    aria-label={`Lihat foto ${idx + 1} ${selectedPlace.name}`}
                                    className={`aspect-[4/3] overflow-hidden rounded-lg border transition-all cursor-pointer ${
                                      activePhotoIndex === idx
                                        ? 'border-emerald-700 ring-2 ring-emerald-700/30'
                                        : 'border-neutral-200 opacity-80 hover:opacity-100'
                                    }`}
                                  >
                                    <img
                                      src={photoSrc}
                                      alt={`${selectedPlace.name} ${idx + 1}`}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}

                            {selectedPlace.photoAttribution && (
                              <p className="text-[11px] text-neutral-500">
                                Foto oleh{' '}
                                {safeExternalUrl(selectedPlace.photoAttribution.uri) ? (
                                  <a
                                    href={safeExternalUrl(selectedPlace.photoAttribution.uri)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline hover:text-neutral-800"
                                  >
                                    {selectedPlace.photoAttribution.displayName}
                                  </a>
                                ) : (
                                  selectedPlace.photoAttribution.displayName
                                )}
                              </p>
                            )}
                          </div>
                        )}

                        <div
                          className={`min-w-0 space-y-3.5 ${
                            gallery.length > 0 ? 'md:col-span-7' : 'md:col-span-12'
                          }`}
                        >
                          <div>
                            {selectedPlace.rating && (
                              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-neutral-800 tabular-nums">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                                <span>{selectedPlace.rating.toFixed(1)}</span>
                                <span className="font-normal text-neutral-500">
                                  ({selectedPlace.userRatingCount ?? 0} ulasan Google)
                                </span>
                              </div>
                            )}
                            <h3 className="font-display text-xl sm:text-2xl font-bold text-neutral-950 leading-snug">
                              {selectedPlace.name}
                            </h3>
                            <p className="mt-1.5 flex items-start gap-1.5 text-sm text-neutral-600 leading-relaxed">
                              <MapPin className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                              <span>{selectedPlace.address}</span>
                            </p>
                          </div>

                          {selectedPlace.editorialSummary && (
                            <p className="rounded-xl bg-neutral-50 p-3.5 text-sm text-neutral-700 leading-relaxed">
                              {selectedPlace.editorialSummary}
                            </p>
                          )}

                          {/* Quick Action Controls */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {!isOffline && (
                              <button
                                type="button"
                                onClick={() => void handleComputeRoute(selectedPlace)}
                                disabled={computingRoute}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                                {computingRoute ? 'Menghitung Rute...' : 'Arahkan Rute'}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleSavePlaceOffline(selectedPlace)}
                              disabled={savingOfflineId === selectedPlace.id}
                              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                savedPlaceIds[selectedPlace.id]
                                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                                  : 'border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'
                              }`}
                            >
                              {savedPlaceIds[selectedPlace.id] ? (
                                <>
                                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  Tersimpan Offline
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Simpan untuk Offline
                                </>
                              )}
                            </button>

                            {mapsSafe && (
                              <a
                                href={mapsSafe}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 whitespace-nowrap shrink-0"
                              >
                                Google Maps
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            )}

                            {isAdmin && onEditPlace && !isOffline && (
                              <button
                                type="button"
                                onClick={() => onEditPlace(selectedPlace)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-950 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                                Edit Data (Admin)
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Structured Facts & Contact Profile Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-neutral-200 pt-5">
                        <div className="rounded-xl bg-neutral-50 p-3.5">
                          <p className="text-[11px] font-medium text-neutral-500">Kategori Lokasi</p>
                          <p className="mt-1 text-xs sm:text-sm font-semibold text-neutral-900">
                            {selectedPlace.primaryTypeDisplayName ?? selectedPlace.subCategory}
                          </p>
                        </div>

                        <div className="rounded-xl bg-neutral-50 p-3.5">
                          <p className="text-[11px] font-medium text-neutral-500">Koordinat Peta</p>
                          <p className="mt-1 font-mono text-xs sm:text-sm font-semibold text-neutral-900 tabular-nums">
                            {selectedPlace.location.lat.toFixed(5)}, {selectedPlace.location.lng.toFixed(5)}
                          </p>
                        </div>

                        <div className="rounded-xl bg-neutral-50 p-3.5">
                          <p className="text-[11px] font-medium text-neutral-500">Status &amp; Operasional</p>
                          <p className="mt-1 text-xs sm:text-sm font-semibold text-neutral-900">
                            {selectedPlace.isOpenNow === true
                              ? 'Sedang Buka'
                              : selectedPlace.isOpenNow === false
                                ? 'Sedang Tutup'
                                : statusText ?? 'Informasi jam tersedia di bawah'}
                          </p>
                        </div>

                        {selectedPlace.nationalPhoneNumber && (
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="text-[11px] font-medium text-neutral-500">Telepon</p>
                            <a
                              href={`tel:${selectedPlace.nationalPhoneNumber.replace(/[^+\d]/g, '')}`}
                              className="mt-1 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {selectedPlace.nationalPhoneNumber}
                            </a>
                          </div>
                        )}

                        {websiteSafe && (
                          <div className="rounded-xl bg-neutral-50 p-3.5">
                            <p className="text-[11px] font-medium text-neutral-500">Situs Resmi</p>
                            <a
                              href={websiteSafe}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:underline truncate max-w-full"
                            >
                              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {websiteSafe.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                              </span>
                            </a>
                          </div>
                        )}

                        {selectedPlace.facilityHighlights && selectedPlace.facilityHighlights.length > 0 && (
                          <div className="rounded-xl bg-neutral-50 p-3.5 sm:col-span-2 lg:col-span-1">
                            <p className="text-[11px] font-medium text-neutral-500">Fasilitas &amp; Akses</p>
                            <p className="mt-1 text-xs sm:text-sm font-medium text-neutral-800 leading-snug">
                              {selectedPlace.facilityHighlights.join(' · ')}
                            </p>
                          </div>
                        )}
                      </div>

                      {selectedPlace.weekdayDescriptions && selectedPlace.weekdayDescriptions.length > 0 && (
                        <details className="rounded-xl border border-neutral-200 px-4 py-3">
                          <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-neutral-800">
                            <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                            Jam Operasional Lokasi
                          </summary>
                          <ul className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 border-t border-neutral-100 pt-2.5 text-xs text-neutral-600">
                            {selectedPlace.weekdayDescriptions.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        </details>
                      )}

                      {/* Reviews Grid: Google Maps Reviews + Community Reviews */}
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 border-t border-neutral-200 pt-5">
                        <div>
                          <h4 className="font-display text-sm font-bold text-neutral-950">
                            Ulasan Pengunjung
                            {loadingDetails && (
                              <span className="ml-2 text-xs font-normal text-neutral-500">Memuat…</span>
                            )}
                          </h4>

                          <div className="mt-3 space-y-3 max-h-[340px] overflow-y-auto pr-1">
                            {communityReviews.map((rev) => (
                              <div
                                key={rev.id}
                                className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-neutral-900 flex items-center gap-1.5">
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                    {rev.authorName}
                                  </span>
                                  <span className="font-mono font-semibold text-amber-600 tabular-nums">
                                    ★ {rev.rating}/5
                                  </span>
                                </div>
                                <p className="mt-1.5 text-xs text-neutral-700 leading-relaxed">{rev.comment}</p>
                                <p className="mt-1.5 text-[11px] text-neutral-500">
                                  {formatIndonesianDate(rev.createdAt)}
                                  {rev.pendingSync ? ' · Menunggu sinkronisasi online' : ' · Ulasan Warga'}
                                </p>
                              </div>
                            ))}

                            {(selectedPlace.googleReviews ?? []).map((gRev, idx) => (
                              <div
                                key={`${gRev.authorName}-${idx}`}
                                className="rounded-xl border border-neutral-200 bg-white p-3.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  {safeExternalUrl(gRev.authorUri) ? (
                                    <a
                                      href={safeExternalUrl(gRev.authorUri)!}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-semibold text-neutral-900 underline decoration-neutral-300 hover:decoration-neutral-700"
                                    >
                                      {gRev.authorName}
                                    </a>
                                  ) : (
                                    <span className="font-semibold text-neutral-900">{gRev.authorName}</span>
                                  )}
                                  {typeof gRev.rating === 'number' && (
                                    <span className="font-mono font-semibold text-amber-600 tabular-nums">
                                      ★ {gRev.rating}/5
                                    </span>
                                  )}
                                </div>
                                {gRev.text && (
                                  <p className="mt-1.5 text-xs text-neutral-700 leading-relaxed">{gRev.text}</p>
                                )}
                                {gRev.relativePublishTimeDescription && (
                                  <p className="mt-1.5 text-[11px] text-neutral-500">
                                    {gRev.relativePublishTimeDescription} · Google Maps
                                  </p>
                                )}
                              </div>
                            ))}

                            {communityReviews.length === 0 &&
                              (!selectedPlace.googleReviews || selectedPlace.googleReviews.length === 0) && (
                                <p className="text-xs text-neutral-500 py-3">
                                  Belum ada ulasan tertulis. Jadilah yang pertama membagikan pengalaman di lokasi ini.
                                </p>
                              )}
                          </div>
                        </div>

                        {/* Add Community Review Form */}
                        <form
                          onSubmit={(e) => void handleSubmitReview(e)}
                          className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3"
                        >
                          <h4 className="font-display text-sm font-bold text-neutral-950">
                            Tulis Ulasan Pengalaman
                          </h4>
                          <div>
                            <label className="block text-xs font-medium text-neutral-700" htmlFor="rev-author">
                              Nama Pengunjung
                            </label>
                            <input
                              id="rev-author"
                              type="text"
                              value={reviewAuthor}
                              onChange={(e) => setReviewAuthor(e.target.value)}
                              placeholder="Contoh: Raka Pratama"
                              className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                            />
                          </div>
                          <div>
                            <span className="block text-xs font-medium text-neutral-700">Penilaian</span>
                            <div className="mt-1 flex items-center gap-1.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setReviewRating(star)}
                                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums cursor-pointer ${
                                    reviewRating >= star
                                      ? 'border-amber-400 bg-amber-50 text-amber-800'
                                      : 'border-neutral-300 bg-white text-neutral-500'
                                  }`}
                                >
                                  ★ {star}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-neutral-700" htmlFor="rev-comment">
                              Ulasan Kondisi Lokasi &amp; Akses
                            </label>
                            <textarea
                              id="rev-comment"
                              rows={3}
                              value={reviewComment}
                              onChange={(e) => setReviewComment(e.target.value)}
                              placeholder="Bagikan kondisi jalan, kebersihan, atau fasilitas yang tersedia..."
                              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none"
                            />
                          </div>
                          {reviewFeedback && (
                            <p className="text-xs font-medium text-emerald-800">{reviewFeedback}</p>
                          )}
                          <button
                            type="submit"
                            disabled={submittingReview}
                            className="min-h-[42px] w-full rounded-xl bg-neutral-950 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                          >
                            {submittingReview
                              ? 'Mengirim...'
                              : isOffline
                                ? 'Simpan Ulasan ke Antrean Offline'
                                : 'Kirim Ulasan'}
                          </button>
                        </form>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          {/* Real-Time Navigation Control Panel */}
          {(activeRoute || selectedPlace) && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-neutral-200 pb-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-800">
                    Navigasi Real-Time &amp; Estimasi Rute
                  </p>
                  <h3 className="mt-0.5 font-display text-base font-bold text-neutral-950">
                    {selectedPlace?.name ?? activeRoute?.destinationName}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-neutral-100 p-1">
                  {TRAVEL_MODES.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        setTravelMode(m.key);
                        if (selectedPlace && !isOffline) {
                          void handleComputeRoute(selectedPlace, m.key);
                        }
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        travelMode === m.key
                          ? 'bg-white text-neutral-900 shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                {selectedPlace && !isOffline && (
                  <button
                    type="button"
                    onClick={() => void handleComputeRoute(selectedPlace)}
                    disabled={computingRoute}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    {computingRoute ? 'Menghitung Rute...' : 'Mulai Navigasi Rute'}
                  </button>
                )}

                {activeRoute && !isOffline && activeRoute.path.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (navSimRunning) {
                        setNavSimRunning(false);
                      } else {
                        if (navSimIndex >= activeRoute.path.length - 1) setNavSimIndex(0);
                        setNavSimRunning(true);
                      }
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {navSimRunning ? (
                      <>
                        <Square className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                        Hentikan Simulasi
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        Simulasi Navigasi Real-Time
                      </>
                    )}
                  </button>
                )}

                {activeRoute && (
                  <button
                    type="button"
                    onClick={() => void handleSaveRouteOffline()}
                    disabled={savingOfflineId === activeRoute.id}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    Simpan Rute Offline
                  </button>
                )}
              </div>

              {routeError && <p className="mt-3 text-xs text-red-700">{routeError}</p>}

              {activeRoute && liveNavProgress && (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                    <div>
                      <p className="text-xs text-neutral-500">Total Jarak</p>
                      <p className="mt-0.5 text-lg font-bold text-neutral-900 tabular-nums">
                        {formatDistance(activeRoute.distanceMeters)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500">Sisa Jarak</p>
                      <p className="mt-0.5 text-lg font-bold text-emerald-800 tabular-nums">
                        {formatDistance(liveNavProgress.remainingMeters)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500">Estimasi Waktu</p>
                      <p className="mt-0.5 text-lg font-bold text-neutral-900 tabular-nums">
                        {formatDuration(liveNavProgress.remainingSeconds)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500">Progres Perjalanan</p>
                      <p className="mt-0.5 text-lg font-bold text-neutral-900 tabular-nums">
                        {liveNavProgress.percent}%
                      </p>
                    </div>
                  </div>

                  {liveNavProgress.currentStep && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-center gap-3">
                      <Compass className="h-5 w-5 text-emerald-800 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-[11px] font-semibold text-emerald-900">
                          Instruksi Berikutnya (Langkah {liveNavProgress.currentStep.index})
                        </p>
                        <p className="text-sm font-bold text-neutral-900">
                          {liveNavProgress.currentStep.instruction}
                        </p>
                      </div>
                    </div>
                  )}

                  {activeRoute.steps.length > 0 && (
                    <details className="rounded-xl border border-neutral-200 px-4 py-2.5">
                      <summary className="cursor-pointer text-xs font-semibold text-neutral-800">
                        Lihat Semua Langkah Rute ({activeRoute.steps.length} langkah)
                      </summary>
                      <ol className="mt-3 space-y-2 border-t border-neutral-200 pt-3">
                        {activeRoute.steps.map((st) => (
                          <li key={st.index} className="flex items-start justify-between gap-4 text-xs">
                            <span className="text-neutral-700">
                              <strong className="tabular-nums mr-1.5">{st.index}.</strong>
                              {st.instruction}
                            </span>
                            <span className="shrink-0 font-mono text-neutral-500 tabular-nums">
                              {formatDistance(st.distanceMeters)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
