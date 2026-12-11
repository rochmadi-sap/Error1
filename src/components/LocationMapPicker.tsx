import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertCircle,
  Check,
  Crosshair,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

export interface GeocodingSearchResult {
  place_id: string | number;
  display_name: string;
  short_name: string;
  lat: number;
  lng: number;
  type_label?: string;
}

export interface LocationMapPickerProps {
  latitude: string;
  longitude: string;
  radiusMeter: number;
  onCoordinatesChange: (payload: {
    lat: number;
    lng: number;
    suggestedName?: string;
    suggestedAddress?: string;
    source: 'search' | 'map_click' | 'marker_drag' | 'gps';
  }) => void;
  onApplyPlaceDetails?: (details: { name: string; address: string }) => void;
  onRadiusChange?: (radius: number) => void;
  accentColor?: 'blue' | 'amber';
  heightClassName?: string;
}

const DEFAULT_CENTER = { lat: -6.2088, lng: 106.8456 };
const QUICK_RADIUS_OPTIONS = [50, 100, 150, 250, 500];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseValidCoord(latRaw: string, lngRaw: string): { lat: number; lng: number } | null {
  const lat = parseFloat(latRaw.trim().replace(',', '.'));
  const lng = parseFloat(lngRaw.trim().replace(',', '.'));
  if (
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

function parseCoordinateQuery(query: string): { lat: number; lng: number } | null {
  const match = query
    .trim()
    .match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
  if (!match) return null;
  const lat = parseFloat(match[1].replace(',', '.'));
  const lng = parseFloat(match[2].replace(',', '.'));
  if (
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

// Web Mercator projection helpers for interactive SVG fallback
function lngToWorldX(lng: number): number {
  return ((lng + 180) / 360) * 256;
}

function latToWorldY(lat: number): number {
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
  return (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * 256;
}

function worldXToLng(worldX: number): number {
  const raw = (worldX / 256) * 360 - 180;
  return Math.max(-180, Math.min(180, raw));
}

function worldYToLat(worldY: number): number {
  const n = Math.PI - (2 * Math.PI * worldY) / 256;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return Math.max(-85, Math.min(85, lat));
}

function pixelsPerMeterAtLat(lat: number, zoom: number): number {
  const earthCircumference = 40075016.686;
  const metersPerPixel =
    (earthCircumference * Math.cos((lat * Math.PI) / 180)) /
    (256 * Math.pow(2, zoom));
  return 1 / Math.max(0.0001, metersPerPixel);
}

function pickNiceScaleMeters(metersFor100Px: number): number {
  const steps = [25, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000];
  for (const s of steps) {
    if (s >= metersFor100Px * 0.6) return s;
  }
  return 50000;
}

function formatTypeLabel(rawType?: string): string | undefined {
  if (!rawType) return undefined;
  return rawType.replace(/_/g, ' ');
}

export const LocationMapPicker: React.FC<LocationMapPickerProps> = ({
  latitude,
  longitude,
  radiusMeter,
  onCoordinatesChange,
  onApplyPlaceDetails,
  onRadiusChange,
  accentColor = 'blue',
  heightClassName = 'h-[250px] sm:h-[280px]',
}) => {
  const parsedCoords = useMemo(
    () => parseValidCoord(latitude, longitude),
    [latitude, longitude]
  );

  const safeRadius = useMemo(
    () => Math.max(10, Number.isFinite(radiusMeter) ? radiusMeter : 100),
    [radiusMeter]
  );

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodingSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchStatusMsg, setSearchStatusMsg] = useState<string | null>(null);
  const [searchStatusTone, setSearchStatusTone] = useState<'info' | 'warning' | 'error'>('info');

  // GPS secondary state
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);

  // Resolved place info (from search or reverse geocode)
  const [resolvedPlace, setResolvedPlace] = useState<{
    name: string;
    address: string;
    lat: number;
    lng: number;
  } | null>(null);
  const [isReversing, setIsReversing] = useState(false);

  // Map refs & state
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const leafletDivRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  const tileLoadedOnceRef = useRef(false);
  const tileErrorCountRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const lastProgrammaticCoordRef = useRef<string>('');

  const [engineMode, setEngineMode] = useState<'leaflet' | 'svg'>('leaflet');
  const [tileFallbackReason, setTileFallbackReason] = useState<string | null>(null);
  const [leafletRetryKey, setLeafletRetryKey] = useState(0);

  const [size, setSize] = useState({ width: 620, height: 260 });
  const [viewCenter, setViewCenter] = useState<{ lat: number; lng: number }>(
    () => parsedCoords || DEFAULT_CENTER
  );
  const [zoom, setZoom] = useState<number>(() => (parsedCoords ? 16 : 12));

  const svgDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startWorldX: 0,
    startWorldY: 0,
    moved: false,
  });

  const onCoordinatesChangeRef = useRef(onCoordinatesChange);
  useEffect(() => {
    onCoordinatesChangeRef.current = onCoordinatesChange;
  }, [onCoordinatesChange]);

  const themeStroke = accentColor === 'amber' ? '#d97706' : '#2563eb';
  const themePin = accentColor === 'amber' ? '#b45309' : '#1d4ed8';

  const runReverseGeocode = useCallback(async (lat: number, lng: number) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
    }
    const controller = new AbortController();
    reverseAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);

    setIsReversing(true);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat.toFixed(6)
      )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'id,en',
        },
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        name?: string;
        display_name?: string;
      };
      if (json?.display_name) {
        const shortName =
          json.name?.trim() || json.display_name.split(',')[0]?.trim() || 'Titik Terpilih';
        setResolvedPlace({
          name: shortName,
          address: json.display_name,
          lat,
          lng,
        });
      }
    } catch {
      // Reverse geocoding is optional enhancement; silent degradation keeps form smooth
    } finally {
      window.clearTimeout(timeoutId);
      setIsReversing(false);
    }
  }, []);

  const commitPoint = useCallback(
    (
      lat: number,
      lng: number,
      source: 'search' | 'map_click' | 'marker_drag' | 'gps',
      extra?: { suggestedName?: string; suggestedAddress?: string; targetZoom?: number }
    ) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));
      lastProgrammaticCoordRef.current = `${roundedLat.toFixed(6)},${roundedLng.toFixed(6)}`;

      onCoordinatesChangeRef.current({
        lat: roundedLat,
        lng: roundedLng,
        suggestedName: extra?.suggestedName,
        suggestedAddress: extra?.suggestedAddress,
        source,
      });

      const nextZoom = extra?.targetZoom;
      if (engineMode === 'leaflet' && mapInstanceRef.current) {
        const map = mapInstanceRef.current;
        if (typeof nextZoom === 'number') {
          map.setView([roundedLat, roundedLng], nextZoom, { animate: true });
        } else {
          map.panTo([roundedLat, roundedLng], { animate: true });
        }
      } else {
        setViewCenter({ lat: roundedLat, lng: roundedLng });
        if (typeof nextZoom === 'number') {
          setZoom(nextZoom);
        }
      }

      if (extra?.suggestedAddress) {
        setResolvedPlace({
          name:
            extra.suggestedName ||
            extra.suggestedAddress.split(',')[0]?.trim() ||
            'Lokasi Terpilih',
          address: extra.suggestedAddress,
          lat: roundedLat,
          lng: roundedLng,
        });
      } else {
        runReverseGeocode(roundedLat, roundedLng);
      }
    },
    [engineMode, runReverseGeocode]
  );

  // Measure container size & call invalidateSize whenever dimensions change
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize({ animate: false });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Initialize Leaflet map inside modal/panel
  useEffect(() => {
    if (engineMode !== 'leaflet') return;
    const container = leafletDivRef.current;
    if (!container) return;

    tileLoadedOnceRef.current = false;
    tileErrorCountRef.current = 0;

    const initialCenter = parsedCoords || viewCenter;
    const initialZoom = parsedCoords ? Math.max(15, Math.round(zoom)) : Math.round(zoom);

    const map = L.map(container, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: true,
    });

    const tileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }
    );

    tileLayer.on('tileload', () => {
      tileLoadedOnceRef.current = true;
      setTileFallbackReason(null);
    });

    tileLayer.on('tileerror', () => {
      tileErrorCountRef.current += 1;
      if (!tileLoadedOnceRef.current && tileErrorCountRef.current >= 3) {
        setTileFallbackReason(
          'Tile peta eksternal terhambat/dibatasi jaringan — beralih ke mode Peta Koordinat SVG. Anda tetap dapat klik peta atau input koordinat manual.'
        );
        setEngineMode('svg');
      }
    });

    tileLayer.addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      commitPoint(e.latlng.lat, e.latlng.lng, 'map_click');
    });

    map.on('moveend zoomend', () => {
      const c = map.getCenter();
      setViewCenter({ lat: c.lat, lng: c.lng });
      setZoom(map.getZoom());
    });

    mapInstanceRef.current = map;

    // Trigger invalidateSize multiple times so modal animation/mount never leaves clipped/blank tiles
    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    const t1 = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);
    const t2 = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 300);
    const t3 = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 550);

    const offlineTimer = window.setTimeout(() => {
      if (
        !tileLoadedOnceRef.current &&
        (navigator.onLine === false || tileErrorCountRef.current > 0)
      ) {
        setTileFallbackReason(
          'Koneksi tile peta lambat atau offline — beralih ke mode Peta Koordinat SVG.'
        );
        setEngineMode('svg');
      }
    }, 4500);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(offlineTimer);
      markerRef.current = null;
      circleRef.current = null;
      map.remove();
      mapInstanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineMode, leafletRetryKey]);

  // Ensure invalidateSize runs whenever container size changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || engineMode !== 'leaflet') return;
    const raf = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [size.width, size.height, engineMode]);

  // Keep Leaflet marker & geofence radius circle synced with parsedCoords & safeRadius
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || engineMode !== 'leaflet') return;

    if (!parsedCoords) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
      return;
    }

    const latLng: [number, number] = [parsedCoords.lat, parsedCoords.lng];

    if (!circleRef.current) {
      circleRef.current = L.circle(latLng, {
        radius: safeRadius,
        color: themeStroke,
        weight: 2,
        dashArray: '5 4',
        fillColor: themeStroke,
        fillOpacity: 0.14,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(latLng);
      circleRef.current.setRadius(safeRadius);
      circleRef.current.setStyle({
        color: themeStroke,
        fillColor: themeStroke,
      });
    }

    if (!markerRef.current) {
      const pinIcon = L.divIcon({
        className: '',
        iconSize: [28, 34],
        iconAnchor: [14, 32],
        html: `<div style="display:flex;flex-direction:column;align-items:center;cursor:grab;">
          <div style="width:24px;height:24px;border-radius:9999px;background:${themePin};border:3px solid #ffffff;box-shadow:0 3px 8px rgba(15,23,42,0.45);display:flex;align-items:center;justify-content:center;">
            <div style="width:6px;height:6px;border-radius:9999px;background:#ffffff;"></div>
          </div>
          <div style="width:2px;height:8px;background:${themePin};margin-top:-1px;"></div>
        </div>`,
      });

      const marker = L.marker(latLng, {
        icon: pinIcon,
        draggable: true,
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        commitPoint(pos.lat, pos.lng, 'marker_drag');
      });

      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(latLng);
    }

    markerRef.current.bindTooltip(
      `<span style="font-family:JetBrains Mono,monospace;font-size:11px;">${escapeHtml(
        `${parsedCoords.lat.toFixed(5)}, ${parsedCoords.lng.toFixed(5)}`
      )} · R ${safeRadius}m</span>`,
      { direction: 'top', offset: [0, -32] }
    );

    // If coordinates changed externally (user typed into Latitude/Longitude inputs), recenter map cleanly
    const coordKey = `${parsedCoords.lat.toFixed(6)},${parsedCoords.lng.toFixed(6)}`;
    if (lastProgrammaticCoordRef.current !== coordKey) {
      lastProgrammaticCoordRef.current = coordKey;
      map.panTo(latLng, { animate: true });
      setViewCenter(parsedCoords);
    }
  }, [parsedCoords, safeRadius, engineMode, themePin, themeStroke, commitPoint]);

  // Also keep SVG center synced when manual input changes in SVG fallback mode
  useEffect(() => {
    if (engineMode !== 'svg' || !parsedCoords) return;
    const coordKey = `${parsedCoords.lat.toFixed(6)},${parsedCoords.lng.toFixed(6)}`;
    if (lastProgrammaticCoordRef.current !== coordKey) {
      lastProgrammaticCoordRef.current = coordKey;
      setViewCenter(parsedCoords);
    }
  }, [engineMode, parsedCoords]);

  // Execute geocoding search (or instant local coordinate jump)
  const executeSearch = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        setSearchResults([]);
        setSearchOpen(false);
        setSearchStatusMsg(null);
        return;
      }

      // Check if user pasted coordinates directly (works offline!)
      const directCoords = parseCoordinateQuery(trimmed);
      if (directCoords) {
        setSearchResults([]);
        setSearchOpen(false);
        setSearchStatusMsg(
          `Koordinat ${directCoords.lat.toFixed(6)}, ${directCoords.lng.toFixed(6)} diterapkan pada peta.`
        );
        setSearchStatusTone('info');
        commitPoint(directCoords.lat, directCoords.lng, 'search', {
          targetZoom: 17,
        });
        return;
      }

      if (trimmed.length < 2) {
        setSearchStatusMsg('Masukkan minimal 2 karakter nama tempat, alamat, atau koordinat.');
        setSearchStatusTone('info');
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSearchResults([]);
        setSearchOpen(false);
        setSearchStatusMsg(
          'Perangkat sedang offline sehingga pencarian nama tempat tidak tersedia. Klik langsung peta atau masukkan koordinat Latitude/Longitude.'
        );
        setSearchStatusTone('warning');
        return;
      }

      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 7500);

      setIsSearching(true);
      setSearchStatusMsg(null);

      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(
          trimmed
        )}`;
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'Accept-Language': 'id,en',
          },
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const items = (await response.json()) as Array<{
          place_id: string | number;
          display_name: string;
          name?: string;
          lat: string;
          lon: string;
          type?: string;
        }>;

        const mapped: GeocodingSearchResult[] = items
          .map((item): GeocodingSearchResult | null => {
            const lat = parseFloat(item.lat);
            const lng = parseFloat(item.lon);
            if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
            const shortName =
              item.name?.trim() ||
              item.display_name.split(',')[0]?.trim() ||
              trimmed;
            return {
              place_id: item.place_id,
              display_name: item.display_name,
              short_name: shortName,
              lat,
              lng,
              type_label: formatTypeLabel(item.type),
            };
          })
          .filter((x): x is GeocodingSearchResult => x !== null);

        setSearchResults(mapped);
        setSearchOpen(true);

        if (mapped.length === 0) {
          setSearchStatusMsg(
            `Tidak ditemukan hasil untuk "${trimmed}". Coba kata kunci lebih umum, masukkan koordinat (mis. -6.2088, 106.8456), atau klik langsung pada peta.`
          );
          setSearchStatusTone('info');
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          setSearchStatusMsg(
            'Pencarian lokasi melebihi batas waktu (jaringan lambat). Anda tetap dapat mengklik titik pada peta atau mengisi koordinat secara manual.'
          );
        } else {
          setSearchStatusMsg(
            'Layanan pencarian alamat eksternal sedang terbatas/tidak dapat diakses. Anda tetap dapat menggeser & mengklik peta atau mengisi koordinat Latitude/Longitude manual.'
          );
        }
        setSearchStatusTone('warning');
        setSearchResults([]);
        setSearchOpen(false);
      } finally {
        window.clearTimeout(timeoutId);
        setIsSearching(false);
      }
    },
    [commitPoint]
  );

  // Cleanup pending network requests on unmount
  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      reverseAbortRef.current?.abort();
    };
  }, []);

  const handleSelectSearchResult = (item: GeocodingSearchResult) => {
    setSearchOpen(false);
    setSearchQuery(item.short_name);
    setSearchStatusMsg(null);
    commitPoint(item.lat, item.lng, 'search', {
      suggestedName: item.short_name,
      suggestedAddress: item.display_name,
      targetZoom: 17,
    });
  };

  // Secondary/supporting action: grab device GPS
  const handleGrabDeviceGps = () => {
    if (!navigator.geolocation) {
      setGpsFeedback('Browser tidak mendukung Geolocation.');
      return;
    }
    setLocatingGps(true);
    setGpsFeedback(null);

    const onSuccess = (pos: GeolocationPosition) => {
      setLocatingGps(false);
      setGpsFeedback(
        `GPS perangkat diambil (±${Math.round(pos.coords.accuracy)} m).`
      );
      commitPoint(pos.coords.latitude, pos.coords.longitude, 'gps', {
        targetZoom: 17,
      });
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code !== err.PERMISSION_DENIED) {
          navigator.geolocation.getCurrentPosition(
            onSuccess,
            () => {
              setLocatingGps(false);
              setGpsFeedback(
                'Gagal mengambil sinyal GPS perangkat. Gunakan pencarian peta atau klik langsung titik koordinat.'
              );
            },
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 }
          );
          return;
        }
        setLocatingGps(false);
        setGpsFeedback(
          'Izin akses lokasi ditolak browser. Gunakan pencarian lokasi atau klik langsung pada peta.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
    );
  };

  const handleZoomIn = () => {
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    } else {
      setZoom((z) => Math.min(19, z + 1));
    }
  };

  const handleZoomOut = () => {
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    } else {
      setZoom((z) => Math.max(3, z - 1));
    }
  };

  const handleRecenterMarker = () => {
    const target = parsedCoords || DEFAULT_CENTER;
    const targetZoom = parsedCoords ? 16 : 12;
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize({ animate: false });
      mapInstanceRef.current.setView([target.lat, target.lng], targetZoom, {
        animate: true,
      });
    } else {
      setViewCenter(target);
      setZoom(targetZoom);
    }
  };

  // SVG Fallback coordinate projections
  const scaleFactor = Math.pow(2, zoom);
  const centerWorldX = lngToWorldX(viewCenter.lng);
  const centerWorldY = latToWorldY(viewCenter.lat);

  const projectSvg = useCallback(
    (lat: number, lng: number) => {
      const wx = lngToWorldX(lng);
      const wy = latToWorldY(lat);
      return {
        x: size.width / 2 + (wx - centerWorldX) * scaleFactor,
        y: size.height / 2 + (wy - centerWorldY) * scaleFactor,
      };
    },
    [size.width, size.height, centerWorldX, centerWorldY, scaleFactor]
  );

  const pxPerMeter = useMemo(
    () => pixelsPerMeterAtLat(viewCenter.lat, zoom),
    [viewCenter.lat, zoom]
  );
  const scaleBarMeters = useMemo(
    () => pickNiceScaleMeters(100 / pxPerMeter),
    [pxPerMeter]
  );
  const scaleBarPx = Math.max(36, Math.min(160, scaleBarMeters * pxPerMeter));

  const svgGrid = useMemo(() => {
    const linesX: number[] = [];
    const linesY: number[] = [];
    const step = 64;
    for (let x = step / 2; x < size.width; x += step) linesX.push(x);
    for (let y = step / 2; y < size.height; y += step) linesY.push(y);
    return { linesX, linesY };
  }, [size.width, size.height]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    svgDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startWorldX: centerWorldX,
      startWorldY: centerWorldY,
      moved: false,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgDragRef.current.active) return;
    const dx = e.clientX - svgDragRef.current.startX;
    const dy = e.clientY - svgDragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      svgDragRef.current.moved = true;
    }
    if (!svgDragRef.current.moved) return;
    const nextWorldX = svgDragRef.current.startWorldX - dx / scaleFactor;
    const nextWorldY = svgDragRef.current.startWorldY - dy / scaleFactor;
    setViewCenter({
      lat: worldYToLat(nextWorldY),
      lng: worldXToLng(nextWorldX),
    });
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgDragRef.current.active) return;
    const wasMoved = svgDragRef.current.moved;
    svgDragRef.current.active = false;

    if (!wasMoved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const clickedWorldX = centerWorldX + (clickX - size.width / 2) / scaleFactor;
      const clickedWorldY = centerWorldY + (clickY - size.height / 2) / scaleFactor;
      commitPoint(
        worldYToLat(clickedWorldY),
        worldXToLng(clickedWorldX),
        'map_click'
      );
    }
  };

  const svgMarkerPos = parsedCoords
    ? projectSvg(parsedCoords.lat, parsedCoords.lng)
    : null;
  const svgRadiusPx = parsedCoords ? Math.max(8, safeRadius * pxPerMeter) : 0;

  return (
    <div className="space-y-2.5">
      {/* Header Label + Secondary Device GPS Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <MapPin className="w-3.5 h-3.5 text-slate-500" />
          <span>Pencarian Lokasi &amp; Titik Koordinat di Peta</span>
        </div>
        <button
          type="button"
          onClick={handleGrabDeviceGps}
          disabled={locatingGps}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          title="Ambil titik GPS langsung dari perangkat Anda saat ini"
        >
          {locatingGps ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Crosshair className="w-3 h-3" />
          )}
          <span>{locatingGps ? 'Mengambil GPS...' : 'Ambil GPS Saat Ini'}</span>
        </button>
      </div>

      {/* Search Bar & Search Results Dropdown */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setSearchResults([]);
                  setSearchOpen(false);
                  setSearchStatusMsg(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  executeSearch(searchQuery);
                }
              }}
              placeholder="Cari gedung, kawasan, jalan, kota, atau koordinat (-6.2088, 106.8456)..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              aria-label="Cari lokasi pada peta"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchOpen(false);
                  setSearchStatusMsg(null);
                }}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => executeSearch(searchQuery)}
            disabled={isSearching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isSearching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>{isSearching ? 'Mencari...' : 'Cari di Peta'}</span>
          </button>
        </div>

        {/* Clickable Search Results List */}
        {searchOpen && searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-[1100] bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
            {searchResults.map((item) => (
              <button
                key={item.place_id}
                type="button"
                onClick={() => handleSelectSearchResult(item)}
                className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/70 transition-colors flex items-start gap-2.5"
              >
                <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {item.short_name}
                    </span>
                    {item.type_label && (
                      <span className="text-[11px] text-slate-500 capitalize shrink-0">
                        {item.type_label}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                    {item.display_name}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {item.lat.toFixed(6)}, {item.lng.toFixed(6)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Status Messages for Search / GPS / Tile Fallback */}
      {searchStatusMsg && (
        <div
          className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-xs ${
            searchStatusTone === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : searchStatusTone === 'error'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{searchStatusMsg}</span>
        </div>
      )}

      {gpsFeedback && (
        <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
          {gpsFeedback}
        </div>
      )}

      {tileFallbackReason && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{tileFallbackReason}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTileFallbackReason(null);
              setEngineMode('leaflet');
              setLeafletRetryKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-900 bg-white border border-amber-300 rounded hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Coba Peta OSM</span>
          </button>
        </div>
      )}

      {/* Interactive Map Viewport */}
      <div
        ref={wrapperRef}
        className={`relative w-full ${heightClassName} rounded-lg border border-slate-200 overflow-hidden bg-slate-100 select-none`}
      >
        {engineMode === 'leaflet' ? (
          <div ref={leafletDivRef} className="w-full h-full z-0" />
        ) : (
          <svg
            width={size.width}
            height={size.height}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) =>
                Math.max(3, Math.min(19, z + (e.deltaY < 0 ? 0.8 : -0.8)))
              );
            }}
            className="w-full h-full cursor-crosshair touch-none"
          >
            <rect width={size.width} height={size.height} fill="#f1f5f9" />
            {svgGrid.linesX.map((x) => (
              <line
                key={`gx-${x}`}
                x1={x}
                y1={0}
                x2={x}
                y2={size.height}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
            ))}
            {svgGrid.linesY.map((y) => (
              <line
                key={`gy-${y}`}
                x1={0}
                y1={y}
                x2={size.width}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
            ))}

            {/* Geofence radius circle & target marker in SVG fallback */}
            {svgMarkerPos && parsedCoords && (
              <g>
                <circle
                  cx={svgMarkerPos.x}
                  cy={svgMarkerPos.y}
                  r={svgRadiusPx}
                  fill={themeStroke}
                  fillOpacity={0.14}
                  stroke={themeStroke}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
                <circle
                  cx={svgMarkerPos.x}
                  cy={svgMarkerPos.y}
                  r={9}
                  fill={themePin}
                  stroke="#ffffff"
                  strokeWidth={2.5}
                />
                <circle cx={svgMarkerPos.x} cy={svgMarkerPos.y} r={2.5} fill="#ffffff" />
              </g>
            )}

            {/* SVG Scale bar */}
            <g transform={`translate(14, ${size.height - 26})`}>
              <line x1={0} y1={10} x2={scaleBarPx} y2={10} stroke="#334155" strokeWidth={2} />
              <line x1={0} y1={5} x2={0} y2={10} stroke="#334155" strokeWidth={2} />
              <line x1={scaleBarPx} y1={5} x2={scaleBarPx} y2={10} stroke="#334155" strokeWidth={2} />
              <text
                x={0}
                y={2}
                fontSize={10}
                fill="#475569"
                fontFamily="JetBrains Mono, monospace"
              >
                {scaleBarMeters >= 1000
                  ? `${scaleBarMeters / 1000} km`
                  : `${scaleBarMeters} m`}
              </text>
            </g>
          </svg>
        )}

        {/* Map Controls Overlay (Zoom & Recenter) */}
        <div className="absolute top-2.5 right-2.5 z-[900] flex flex-col gap-1">
          <button
            type="button"
            onClick={handleZoomIn}
            title="Perbesar peta"
            aria-label="Perbesar peta"
            className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg shadow-sm text-slate-700 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="Perkecil peta"
            aria-label="Perkecil peta"
            className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg shadow-sm text-slate-700 hover:bg-slate-50"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRecenterMarker}
            title="Pusatkan ke titik lokasi"
            aria-label="Pusatkan ke titik lokasi"
            className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg shadow-sm text-slate-700 hover:bg-slate-50"
          >
            <Crosshair className="w-4 h-4" />
          </button>
        </div>

        {/* Instruction Overlay inside Map Top-Left */}
        <div className="absolute top-2.5 left-2.5 z-[900] pointer-events-none px-2.5 py-1 rounded bg-white/95 border border-slate-200 shadow-sm text-[11px] text-slate-700">
          {parsedCoords
            ? 'Klik peta atau geser marker untuk ubah titik'
            : 'Klik pada peta untuk menentukan titik lokasi'}
        </div>
      </div>

      {/* Quick Radius Controls & Selected Place / Coordinate Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-500">Radius cepat:</span>
          {onRadiusChange &&
            QUICK_RADIUS_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRadiusChange(r)}
                className={`px-2 py-0.5 font-mono tabular-nums rounded border transition-colors ${
                  safeRadius === r
                    ? accentColor === 'amber'
                      ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                      : 'bg-blue-50 border-blue-300 text-blue-700 font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {r}m
              </button>
            ))}
        </div>
        <span className="font-mono tabular-nums text-[11px] text-slate-500">
          {parsedCoords
            ? `${parsedCoords.lat.toFixed(6)}, ${parsedCoords.lng.toFixed(6)} · Radius ${safeRadius}m`
            : 'Belum ada titik terpilih'}
        </span>
      </div>

      {/* Resolved Address Preview & Optional One-Click Apply */}
      {(isReversing || resolvedPlace) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div className="min-w-0 flex-1">
            {isReversing ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Mengambil informasi alamat titik terpilih...</span>
              </span>
            ) : (
              resolvedPlace && (
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-900 truncate">
                    {resolvedPlace.name}
                  </div>
                  <div className="text-[11px] text-slate-600 line-clamp-2">
                    {resolvedPlace.address}
                  </div>
                </div>
              )
            )}
          </div>
          {!isReversing && resolvedPlace && onApplyPlaceDetails && (
            <button
              type="button"
              onClick={() =>
                onApplyPlaceDetails({
                  name: resolvedPlace.name,
                  address: resolvedPlace.address,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap shrink-0"
            >
              <Check className="w-3 h-3" />
              <span>Isikan ke Form</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
