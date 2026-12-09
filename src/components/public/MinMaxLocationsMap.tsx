import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  InfoWindow,
  Map as GoogleMapView,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Factory, Loader2, MapPin, Navigation, Route as RouteIcon, Search, X } from 'lucide-react';
import { CompanyProfileConfig, Language } from '../../core/types';
import { storageService } from '../../services/storageService';

export interface MinMaxLocationsMapProps {
  companyProfile: CompanyProfileConfig;
  language: Language;
  defaultFocus?: 'all' | 'hq' | 'factory';
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface ResolvedFacilityLocation {
  id: 'hq' | 'factory';
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  address: string;
  formattedAddress: string;
  position: LatLngPoint;
  pinColor: string;
  pinBorder: string;
}

interface CustomPlaceDestination {
  name: string;
  formattedAddress: string;
  position: LatLngPoint;
}

interface RouteSummaryDetails {
  distanceMeters: number;
  durationMillis: number;
}

interface GmpPolylineInstance {
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number; strokeOpacity?: number }) => void;
  setMap: (map: unknown | null) => void;
  getMap: () => unknown | null;
}

interface GmpRouteResult {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  createPolylines: () => GmpPolylineInstance[];
}

interface GmpRoutesLibrary {
  Route: {
    computeRoutes: (req: {
      origin: string | LatLngPoint;
      destination: string | LatLngPoint;
      travelMode: 'DRIVING' | 'WALKING';
      fields: string[];
    }) => Promise<{ routes?: GmpRouteResult[] }>;
  };
}

interface GmpPlaceSuggestion {
  placePrediction?: {
    placeId?: string;
    text: { text: string };
    toPlace: () => {
      fetchFields: (opts: { fields: string[] }) => Promise<void>;
      displayName?: string;
      formattedAddress?: string;
      location?: { lat: () => number; lng: () => number };
    };
  };
}

interface GmpPlacesLibrary {
  Place?: {
    searchByText: (req: {
      textQuery: string;
      fields: string[];
      maxResultCount: number;
    }) => Promise<{
      places?: Array<{
        location?: { lat: () => number; lng: () => number };
        formattedAddress?: string;
      }>;
    }>;
  };
  AutocompleteSessionToken?: new () => unknown;
  AutocompleteSuggestion?: {
    fetchAutocompleteSuggestions: (req: {
      input: string;
      sessionToken?: unknown;
      includedRegionCodes?: string[];
    }) => Promise<{ suggestions: GmpPlaceSuggestion[] }>;
  };
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /429|quota|OverQuota|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED/i.test(msg);
}

function serializeLatLngPoint(pt: LatLngPoint | null | undefined): string {
  if (!pt) return '';
  return `${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}`;
}

interface FacilityMarkerProps {
  facility: ResolvedFacilityLocation;
  isSelected: boolean;
  language: Language;
  onSelect: (id: 'hq' | 'factory') => void;
  onClose: () => void;
}

const FacilityMarker: React.FC<FacilityMarkerProps> = ({
  facility,
  isSelected,
  language,
  onSelect,
  onClose,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isBn = language === 'bn';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={facility.position}
        title={isBn ? facility.titleBn : facility.titleEn}
        onClick={() => onSelect(facility.id)}
      >
        <Pin
          background={facility.pinColor}
          borderColor={facility.pinBorder}
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.2 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 space-y-1.5 text-xs">
            <div className="font-bold text-sm">
              {isBn ? facility.titleBn : facility.titleEn}
            </div>
            <div className="text-[11px] font-medium text-slate-600">{facility.subtitleEn}</div>
            <div className="text-[11px] text-slate-700 leading-snug">{facility.formattedAddress}</div>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(facility.address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline pt-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Navigation className="w-3 h-3" aria-hidden="true" />
              <span>{isBn ? 'গুগল ম্যাপে দিকনির্দেশনা' : 'Get Directions'}</span>
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface CustomPlaceMarkerProps {
  destination: CustomPlaceDestination;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
}

const CustomPlaceMarker: React.FC<CustomPlaceMarkerProps> = ({
  destination,
  isSelected,
  onSelect,
  onClose,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={destination.position}
        title={destination.name}
        onClick={onSelect}
      >
        <Pin background="#059669" borderColor="#065F46" glyphColor="#FFFFFF" scale={1.15} />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 space-y-1 text-xs">
            <div className="font-bold text-sm">{destination.name}</div>
            <div className="text-[11px] text-slate-700">{destination.formattedAddress}</div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface InnerLocationsMapProps {
  hqAddress: string;
  factoryAddress: string;
  language: Language;
  defaultFocus: 'all' | 'hq' | 'factory';
}

const InnerLocationsMap: React.FC<InnerLocationsMapProps> = ({
  hqAddress,
  factoryAddress,
  language,
  defaultFocus,
}) => {
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places') as GmpPlacesLibrary | null;
  const routesLib = useMapsLibrary('routes') as GmpRoutesLibrary | null;
  const map = useMap();

  const [locations, setLocations] = useState<ResolvedFacilityLocation[]>([]);
  const [resolving, setResolving] = useState<boolean>(true);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState<'all' | 'hq' | 'factory'>(defaultFocus);
  const [selectedMarkerId, setSelectedMarkerId] = useState<'hq' | 'factory' | 'custom' | null>(
    defaultFocus === 'all' ? 'hq' : defaultFocus
  );

  // Interactive Routing state (Route.computeRoutes via useMapsLibrary('routes'))
  const [showRoute, setShowRoute] = useState<boolean>(false);
  const [routeOriginId, setRouteOriginId] = useState<'hq' | 'factory'>('hq');
  const [routeDetails, setRouteDetails] = useState<RouteSummaryDetails | null>(null);
  const [routeLoading, setRouteLoading] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Real-World Place Search / Autocomplete state (AutocompleteSuggestion)
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GmpPlaceSuggestion[]>([]);
  const [customDestination, setCustomDestination] = useState<CustomPlaceDestination | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const sessionTokenRef = useRef<unknown>(null);
  const autocompleteLastKeyRef = useRef<string | null>(null);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<ResolvedFacilityLocation[]> } | null>(
    null
  );
  const requestIdRef = useRef(0);

  // Route rendering refs
  const polylinesRef = useRef<GmpPolylineInstance[]>([]);
  const routeLastFetchedKeyRef = useRef<string | null>(null);
  const routeInFlightRef = useRef<{
    key: string;
    promise: Promise<{ routes?: GmpRouteResult[] }>;
  } | null>(null);

  const resolveSingleAddress = useCallback(
    async (
      id: 'hq' | 'factory',
      titleEn: string,
      titleBn: string,
      subtitleEn: string,
      address: string,
      pinColor: string,
      pinBorder: string
    ): Promise<ResolvedFacilityLocation | null> => {
      if (placesLib?.Place?.searchByText) {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery: address,
            fields: ['location', 'formattedAddress'],
            maxResultCount: 1,
          });
          const match = places?.[0];
          if (match?.location) {
            return {
              id,
              titleEn,
              titleBn,
              subtitleEn,
              address,
              formattedAddress: match.formattedAddress || address,
              position: {
                lat: match.location.lat(),
                lng: match.location.lng(),
              },
              pinColor,
              pinBorder,
            };
          }
        } catch (err) {
          if (isQuotaError(err)) {
            throw err;
          }
        }
      }

      const res = await storageService.geocodeAddress(address);
      if (res.quotaExceeded) {
        throw new Error('429 Google Maps quota exceeded');
      }
      return {
        id,
        titleEn,
        titleBn,
        subtitleEn,
        address,
        formattedAddress: res.formattedAddress || address,
        position: { lat: res.lat, lng: res.lng },
        pinColor,
        pinBorder,
      };
    },
    [placesLib]
  );

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE || loadingStatus === APILoadingStatus.FAILED) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      setResolveError('Google Maps authentication or API loading failed.');
      setResolving(false);
      return;
    }
    if (!placesLib && loadingStatus !== APILoadingStatus.LOADED) {
      return;
    }

    const requestKey = `${hqAddress}::${factoryAddress}`;
    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    const reqId = ++requestIdRef.current;
    setResolving(true);
    setResolveError(null);

    const run = async (): Promise<ResolvedFacilityLocation[]> => {
      const results = await Promise.all([
        resolveSingleAddress(
          'hq',
          'MinMax Corporate HQ (Uttara)',
          'মিনম্যাক্স কর্পোরেট অফিস (উত্তরা)',
          'Engineering Sales & Group Head Office',
          hqAddress,
          '#2E3094',
          '#1D1E63'
        ),
        resolveSingleAddress(
          'factory',
          'MinMax Gazipur Manufacturing Plant',
          'মিনম্যাক্স গাজীপুর কারখানা',
          'Roll Forming, 7-Tank Pre-Treatment & Powder Coating',
          factoryAddress,
          '#EA580C',
          '#9A3412'
        ),
      ]);
      return results.filter((item): item is ResolvedFacilityLocation => item !== null);
    };

    const sharedPromise =
      inFlightRef.current && inFlightRef.current.key === requestKey
        ? inFlightRef.current.promise
        : run();

    inFlightRef.current = { key: requestKey, promise: sharedPromise };

    sharedPromise
      .then((resolved) => {
        if (cancelled || reqId !== requestIdRef.current) return;
        lastFetchedKeyRef.current = requestKey;
        if (resolved.length === 0) {
          setResolveError('Could not resolve MinMax facility locations on the map.');
        } else {
          setLocations(resolved);
        }
      })
      .catch((err: unknown) => {
        if (cancelled || reqId !== requestIdRef.current) return;
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setResolveError(err instanceof Error ? err.message : 'Unable to resolve locations.');
      })
      .finally(() => {
        if (!cancelled && reqId === requestIdRef.current) {
          setResolving(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hqAddress, factoryAddress, loadingStatus, placesLib, resolveSingleAddress]);

  // Fit bounds when mode buttons clicked (only when route isn't actively framed)
  useEffect(() => {
    if (!map || locations.length === 0 || showRoute) return;
    if (focusMode === 'all' && locations.length > 1) {
      const lats = locations.map((l) => l.position.lat);
      const lngs = locations.map((l) => l.position.lng);
      map.fitBounds(
        {
          north: Math.max(...lats),
          south: Math.min(...lats),
          east: Math.max(...lngs),
          west: Math.min(...lngs),
        },
        { top: 48, right: 48, bottom: 48, left: 48 }
      );
      return;
    }
    const target = locations.find((l) => l.id === focusMode) || locations[0];
    if (target) {
      map.panTo(target.position);
      map.setZoom(14);
      setSelectedMarkerId(target.id);
    }
  }, [map, locations, focusMode, showRoute]);

  // Debounced Places Autocomplete (New) via AutocompleteSuggestion + session token
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!placesLib?.AutocompleteSuggestion || !placesLib?.AutocompleteSessionToken) return;
    if (!trimmed || trimmed.length < 2) {
      autocompleteLastKeyRef.current = null;
      setSuggestions([]);
      setSearchError(null);
      return;
    }
    if (autocompleteLastKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      autocompleteLastKeyRef.current = trimmed;
      if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
      placesLib.AutocompleteSuggestion!.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['bd'],
      })
        .then((res) => {
          if (cancelled) return;
          setSearchError(null);
          setSuggestions(res.suggestions || []);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          setSearchError(err instanceof Error ? err.message : 'Autocomplete search unavailable.');
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, searchQuery]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: GmpPlaceSuggestion) => {
      if (!suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        sessionTokenRef.current = null;
        autocompleteLastKeyRef.current = null;
        setSuggestions([]);
        setSearchQuery('');

        if (place.location) {
          const picked: CustomPlaceDestination = {
            name: place.displayName || suggestion.placePrediction.text.text,
            formattedAddress: place.formattedAddress || suggestion.placePrediction.text.text,
            position: { lat: place.location.lat(), lng: place.location.lng() },
          };
          setCustomDestination(picked);
          setSelectedMarkerId('custom');
          setShowRoute(true);
          if (map && !showRoute) {
            map.panTo(picked.position);
            map.setZoom(13);
          }
        }
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : 'Could not load selected place details.');
      }
    },
    [map, showRoute]
  );

  // Route Computation using Routes JS SDK (routesLib.Route.computeRoutes)
  const hqPoint = locations.find((l) => l.id === 'hq')?.position ?? null;
  const factoryPoint = locations.find((l) => l.id === 'factory')?.position ?? null;
  const originPoint = routeOriginId === 'hq' ? hqPoint : factoryPoint;
  const destinationPoint = customDestination
    ? customDestination.position
    : routeOriginId === 'hq'
    ? factoryPoint
    : hqPoint;

  const originKey = serializeLatLngPoint(originPoint);
  const destinationKey = serializeLatLngPoint(destinationPoint);

  useEffect(() => {
    if (!showRoute || !originKey || !destinationKey || !originPoint || !destinationPoint) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      routeLastFetchedKeyRef.current = null;
      routeInFlightRef.current = null;
      setRouteDetails(null);
      setRouteError(null);
      setRouteLoading(false);
      return;
    }
    if (!routesLib || !map) return;

    const reqKey = `${originKey}->${destinationKey}:DRIVING`;
    if (routeLastFetchedKeyRef.current === reqKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      setRouteLoading(false);
      return;
    }

    let cancelled = false;
    const activePromise =
      routeInFlightRef.current?.key === reqKey
        ? routeInFlightRef.current.promise
        : (() => {
            polylinesRef.current.forEach((p) => p.setMap(null));
            polylinesRef.current = [];
            routeLastFetchedKeyRef.current = null;
            const p = routesLib.Route.computeRoutes({
              origin: originPoint,
              destination: destinationPoint,
              travelMode: 'DRIVING',
              fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
            });
            routeInFlightRef.current = { key: reqKey, promise: p };
            return p;
          })();

    setRouteError(null);
    setRouteLoading(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (routeInFlightRef.current?.key === reqKey) {
          routeInFlightRef.current = null;
        }
        routeLastFetchedKeyRef.current = reqKey;
        setRouteLoading(false);

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          setRouteDetails(null);
          setRouteError('No driving route returned.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#2E3094',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          (map as { fitBounds: (b: unknown) => void }).fitBounds(primaryRoute.viewport);
        }

        setRouteDetails({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (routeInFlightRef.current?.key === reqKey) {
          routeInFlightRef.current = null;
        }
        // Latch lastFetchedKeyRef on errors so failed requests never auto-retry
        routeLastFetchedKeyRef.current = reqKey;
        setRouteLoading(false);
        setRouteDetails(null);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setRouteError(err instanceof Error ? err.message : 'Unable to compute route.');
      });

    return () => {
      cancelled = true;
    };
  }, [showRoute, routesLib, map, originKey, destinationKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  const isBn = language === 'bn';
  const defaultFocusItem = locations.find((l) => l.id === defaultFocus) || locations[0];

  return (
    <div className="space-y-3">
      {/* Facility Focus + Route Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setShowRoute(false);
              setFocusMode('all');
            }}
            className={`px-3 py-1.5 rounded border font-medium transition-colors ${
              focusMode === 'all' && !showRoute
                ? 'bg-[var(--brand-primary)] text-white border-transparent'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]'
            }`}
          >
            {isBn ? 'সব লোকেশন' : 'Both Facilities'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowRoute(false);
              setFocusMode('hq');
            }}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded border font-medium transition-colors ${
              focusMode === 'hq' && !showRoute
                ? 'bg-[var(--brand-primary)] text-white border-transparent'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isBn ? 'উত্তরা হেড অফিস' : 'Uttara HQ'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowRoute(false);
              setFocusMode('factory');
            }}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded border font-medium transition-colors ${
              focusMode === 'factory' && !showRoute
                ? 'bg-[var(--brand-primary)] text-white border-transparent'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]'
            }`}
          >
            <Factory className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isBn ? 'গাজীপুর কারখানা' : 'Gazipur Factory'}</span>
          </button>
          <button
            type="button"
            disabled={locations.length < 2}
            onClick={() => setShowRoute((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded border font-medium transition-colors disabled:opacity-40 ${
              showRoute
                ? 'bg-[#2E3094] text-white border-transparent'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]'
            }`}
          >
            <RouteIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showRoute ? (isBn ? 'রুট লুকান' : 'Hide Dispatch Route') : isBn ? 'ডেলিভারি রুট' : 'Show Dispatch Route'}</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--text-secondary)]">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hqAddress)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[var(--brand-interactive)]"
          >
            <span>HQ Directions</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(factoryAddress)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[var(--brand-interactive)]"
          >
            <span>Plant Directions</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Places Search / Customer Delivery Destination Finder */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 items-start text-xs">
        <div className="relative">
          <div className="flex items-center border border-[var(--border-subtle)] rounded bg-[var(--surface-canvas)] px-2.5 py-1.5 gap-2">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search Bangladesh industrial site or delivery destination"
              placeholder={
                isBn
                  ? 'ডেলিভারি লোকেশন বা ইন্ডাস্ট্রিয়াল এলাকা খুঁজুন...'
                  : 'Search customer warehouse / industrial zone route...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent outline-none text-xs text-[var(--text-primary)]"
            />
            {customDestination && (
              <button
                type="button"
                aria-label="Clear custom delivery destination"
                onClick={() => {
                  setCustomDestination(null);
                  setSelectedMarkerId('hq');
                }}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {suggestions.length > 0 && (
            <ul className="absolute z-20 left-0 right-0 mt-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] divide-y divide-[var(--border-subtle)] max-h-48 overflow-y-auto">
              {suggestions.map((s, idx) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(s)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-[var(--surface-elevated)]"
                    >
                      {pred.text.text}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {searchError && <div className="text-[11px] text-amber-600 mt-1">{searchError}</div>}
        </div>

        {/* Route Origin Selector + Summary Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] min-h-[34px]">
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-secondary)]">From:</span>
            <select
              aria-label="Route dispatch origin"
              value={routeOriginId}
              onChange={(e) => {
                setRouteOriginId(e.target.value as 'hq' | 'factory');
                setShowRoute(true);
              }}
              className="bg-transparent font-medium text-[var(--text-primary)] outline-none"
            >
              <option value="hq">Uttara HQ</option>
              <option value="factory">Gazipur Plant</option>
            </select>
            <span className="text-[var(--text-secondary)]">
              → {customDestination ? customDestination.name : routeOriginId === 'hq' ? 'Gazipur Plant' : 'Uttara HQ'}
            </span>
          </div>
          <div className="font-mono text-[11px] text-[var(--brand-interactive)]">
            {routeLoading
              ? 'Computing route...'
              : routeError
              ? routeError
              : routeDetails
              ? `${(routeDetails.distanceMeters / 1000).toFixed(1)} km · ${Math.round(routeDetails.durationMillis / 60000)} mins`
              : showRoute
              ? 'Ready'
              : 'Click Show Route'}
          </div>
        </div>
      </div>

      {resolving && locations.length === 0 ? (
        <div
          data-testid="minmax-map-loading"
          className="h-[400px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-secondary)]"
        >
          <Loader2 className="w-5 h-5 animate-spin text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Resolving Uttara HQ &amp; Gazipur Factory on Google Maps...</span>
        </div>
      ) : resolveError && locations.length === 0 ? (
        <div
          role="alert"
          data-testid="minmax-map-fallback"
          className="h-[400px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-6 flex flex-col justify-center items-center text-center gap-3 text-xs"
        >
          <MapPin className="w-6 h-6 text-[var(--brand-interactive)]" aria-hidden="true" />
          <div className="font-semibold text-[var(--text-primary)]">
            Interactive Map Temporarily Unavailable
          </div>
          <p className="text-[var(--text-secondary)] max-w-md">{resolveError}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hqAddress)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[var(--border-subtle)] font-semibold hover:bg-[var(--surface-elevated)]"
            >
              <span>Open Uttara HQ in Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(factoryAddress)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[var(--border-subtle)] font-semibold hover:bg-[var(--surface-elevated)]"
            >
              <span>Open Gazipur Plant in Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        <div
          data-testid="minmax-google-map"
          className="h-[400px] w-full rounded-md overflow-hidden border border-[var(--border-subtle)]"
        >
          <GoogleMapView
            mapId="DEMO_MAP_ID"
            defaultCenter={defaultFocusItem.position}
            defaultZoom={defaultFocus === 'all' ? 11 : 14}
            gestureHandling="cooperative"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            {locations.map((facility) => (
              <FacilityMarker
                key={facility.id}
                facility={facility}
                isSelected={selectedMarkerId === facility.id}
                language={language}
                onSelect={(id) => setSelectedMarkerId(id)}
                onClose={() => setSelectedMarkerId(null)}
              />
            ))}
            {customDestination && (
              <CustomPlaceMarker
                destination={customDestination}
                isSelected={selectedMarkerId === 'custom'}
                onSelect={() => setSelectedMarkerId('custom')}
                onClose={() => setSelectedMarkerId(null)}
              />
            )}
          </GoogleMapView>
        </div>
      )}
    </div>
  );
};

export const MinMaxLocationsMap: React.FC<MinMaxLocationsMapProps> = ({
  companyProfile,
  language,
  defaultFocus = 'all',
}) => {
  const isBn = language === 'bn';

  return (
    <section
      aria-label={isBn ? 'মিনম্যাক্স অফিস ও কারখানা লোকেশন ম্যাপ' : 'MinMax HQ and Gazipur Plant Map'}
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h2 className="text-base font-display font-bold text-[var(--text-primary)]">
            {isBn
              ? 'উত্তরা কর্পোরেট অফিস, গাজীপুর কারখানা ও ডেলিভারি রুট ম্যাপ'
              : 'Interactive Facility, Routes & Delivery Search — Uttara HQ & Gazipur Plant'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {companyProfile.hqAddress} · {companyProfile.factoryAddress}
          </p>
        </div>
        <span className="text-[11px] font-mono text-[var(--text-secondary)] shrink-0">
          Google Maps Platform
        </span>
      </div>

      {!MAPS_API_KEY ? (
        <div className="p-6 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs space-y-2">
          <div className="font-semibold text-[var(--text-primary)]">
            Google Maps API key not configured in environment (`VITE_GOOGLE_MAPS_API_KEY`).
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(companyProfile.hqAddress)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline font-semibold"
            >
              <span>Uttara HQ on Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(companyProfile.factoryAddress)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline font-semibold"
            >
              <span>Gazipur Plant on Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        <APIProvider
          apiKey={MAPS_API_KEY}
          libraries={['marker', 'places', 'routes']}
          language={language === 'bn' ? 'bn' : 'en'}
          region="BD"
        >
          <InnerLocationsMap
            hqAddress={companyProfile.hqAddress}
            factoryAddress={companyProfile.factoryAddress}
            language={language}
            defaultFocus={defaultFocus}
          />
        </APIProvider>
      )}
    </section>
  );
};
