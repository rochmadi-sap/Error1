import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Layers,
  LocateFixed,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  CompanyEvent,
  GpsTrackPoint,
  LocationPoint,
  RadiusStatus,
} from '../types/attendance';
import { formatDistanceMeters } from '../utils/attendanceUtils';

export type MemberTrackingStatus = 'Online / Tracking' | 'Diam' | 'Offline';

export interface MapMemberMarker {
  employeeId: string;
  nama: string;
  jabatan: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  waktu: string;
  tanggal: string;
  status: MemberTrackingStatus;
  distanceM?: number;
  radiusStatus?: RadiusStatus;
  locationLabel?: string;
  sourceLabel?: string;
  scheduleLabel?: 'Sesuai Jadwal' | 'Di Luar Jadwal';
  markerColor?: string;
  checkInTime?: string;
}

export interface SnapshotTrailItem {
  employeeId: string;
  nama: string;
  color: string;
  points: GpsTrackPoint[];
}

export interface MapFocusTarget {
  lat: number;
  lng: number;
  zoom?: number;
  nonce: number;
}

interface InteractiveGpsMapProps {
  locations: LocationPoint[];
  events: CompanyEvent[];
  markers: MapMemberMarker[];
  historyTrail?: GpsTrackPoint[];
  snapshotPriorTrails?: SnapshotTrailItem[];
  selectedEmployeeId?: string | null;
  highlightedWaypointId?: string | null;
  focusTarget?: MapFocusTarget | null;
  onSelectMarker?: (employeeId: string) => void;
  onSelectWaypoint?: (point: GpsTrackPoint) => void;
  mode: 'realtime' | 'history' | 'snapshot';
  isFullscreen?: boolean;
  isMapOnly?: boolean;
  className?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Web Mercator helpers for interactive SVG coordinate fallback
function lngToWorldX(lng: number): number {
  return ((lng + 180) / 360) * 256;
}

function latToWorldY(lat: number): number {
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
  return (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * 256;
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const InteractiveGpsMap: React.FC<InteractiveGpsMapProps> = ({
  locations,
  events,
  markers,
  historyTrail = [],
  snapshotPriorTrails = [],
  selectedEmployeeId,
  highlightedWaypointId,
  focusTarget,
  onSelectMarker,
  onSelectWaypoint,
  mode,
  isFullscreen = false,
  isMapOnly = false,
  className = '',
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const leafletDivRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const geofenceLayerRef = useRef<L.LayerGroup | null>(null);
  const dynamicLayerRef = useRef<L.LayerGroup | null>(null);

  const tileLoadedOnceRef = useRef(false);
  const tileErrorCountRef = useRef(0);

  const [engineMode, setEngineMode] = useState<'leaflet' | 'svg'>('leaflet');
  const [tileFallbackReason, setTileFallbackReason] = useState<string | null>(
    null
  );
  const [leafletRetryKey, setLeafletRetryKey] = useState(0);

  // Shared center & zoom readout + SVG fallback state
  const [size, setSize] = useState({ width: 900, height: 560 });
  const [center, setCenter] = useState<{ lat: number; lng: number }>({
    lat: -6.225014,
    lng: 106.809641,
  });
  const [zoom, setZoom] = useState<number>(15);

  const onSelectMarkerRef = useRef(onSelectMarker);
  const onSelectWaypointRef = useRef(onSelectWaypoint);
  useEffect(() => {
    onSelectMarkerRef.current = onSelectMarker;
  }, [onSelectMarker]);
  useEffect(() => {
    onSelectWaypointRef.current = onSelectWaypoint;
  }, [onSelectWaypoint]);

  const draggingRef = useRef<{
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

  // Collect active coordinates for bounding box fit
  const activeBoundsPoints = useMemo(() => {
    const pts: [number, number][] = [];
    if (mode === 'history' && historyTrail.length > 0) {
      historyTrail.forEach((p) => pts.push([p.latitude, p.longitude]));
    } else if (mode === 'snapshot') {
      markers.forEach((m) => pts.push([m.latitude, m.longitude]));
      snapshotPriorTrails.forEach((tr) =>
        tr.points.forEach((p) => pts.push([p.latitude, p.longitude]))
      );
    } else {
      markers.forEach((m) => pts.push([m.latitude, m.longitude]));
    }
    if (pts.length === 0) {
      locations.forEach((l) => pts.push([l.latitude, l.longitude]));
    }
    return pts;
  }, [mode, historyTrail, snapshotPriorTrails, markers, locations]);

  // Measure wrapper container size and call invalidateSize on Leaflet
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

  // Initialize Leaflet map when engineMode === 'leaflet'
  useEffect(() => {
    if (engineMode !== 'leaflet') return;
    const container = leafletDivRef.current;
    if (!container) return;

    tileLoadedOnceRef.current = false;
    tileErrorCountRef.current = 0;

    const map = L.map(container, {
      center: [center.lat, center.lng],
      zoom: Math.round(zoom),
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
          'Tile peta eksternal tidak dapat dimuat — beralih otomatis ke Peta Koordinat SVG.'
        );
        setEngineMode('svg');
      }
    });

    tileLayer.addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    const geofenceGroup = L.layerGroup().addTo(map);
    const dynamicGroup = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    geofenceLayerRef.current = geofenceGroup;
    dynamicLayerRef.current = dynamicGroup;

    map.on('moveend zoomend', () => {
      const c = map.getCenter();
      setCenter({ lat: c.lat, lng: c.lng });
      setZoom(map.getZoom());
    });

    // Trigger invalidateSize after layout settles
    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    const tId = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 180);

    // Watchdog if offline or network blocks tile servers silently
    const offlineTimer = window.setTimeout(() => {
      if (
        !tileLoadedOnceRef.current &&
        (navigator.onLine === false || tileErrorCountRef.current > 0)
      ) {
        setTileFallbackReason(
          'Koneksi tile peta terhambat/offline — beralih ke Peta Koordinat SVG.'
        );
        setEngineMode('svg');
      }
    }, 4500);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tId);
      window.clearTimeout(offlineTimer);
      map.remove();
      mapInstanceRef.current = null;
      geofenceLayerRef.current = null;
      dynamicLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineMode, leafletRetryKey]);

  // Call invalidateSize whenever mode, fullscreen, map-only, or container dimensions change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || engineMode !== 'leaflet') return;
    const raf = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 220);
    const timer2 = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 400);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(timer2);
    };
  }, [mode, isFullscreen, isMapOnly, engineMode, size.width, size.height]);

  // Fit bounds helper for both Leaflet and SVG fallback
  const fitAllPoints = useCallback(() => {
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      const map = mapInstanceRef.current;
      map.invalidateSize({ animate: false });
      if (activeBoundsPoints.length === 0) {
        map.setView([-6.225014, 106.809641], 15);
        return;
      }
      if (activeBoundsPoints.length === 1) {
        map.setView(activeBoundsPoints[0], 16);
        return;
      }
      const bounds = L.latLngBounds(activeBoundsPoints);
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
      return;
    }

    // SVG Fallback bounding fit
    if (activeBoundsPoints.length === 0) {
      setCenter({ lat: -6.225014, lng: 106.809641 });
      setZoom(15.2);
      return;
    }

    let minLat = activeBoundsPoints[0][0];
    let maxLat = activeBoundsPoints[0][0];
    let minLng = activeBoundsPoints[0][1];
    let maxLng = activeBoundsPoints[0][1];
    for (const [lat, lng] of activeBoundsPoints) {
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
    }

    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    setCenter({ lat: midLat, lng: midLng });

    const dxWorld = Math.abs(lngToWorldX(maxLng) - lngToWorldX(minLng));
    const dyWorld = Math.abs(latToWorldY(maxLat) - latToWorldY(minLat));

    if (dxWorld < 0.00005 && dyWorld < 0.00005) {
      setZoom(16.2);
      return;
    }

    const padW = Math.max(240, size.width * 0.65);
    const padH = Math.max(200, size.height * 0.65);
    const zX = dxWorld > 0 ? Math.log2(padW / dxWorld) : 18;
    const zY = dyWorld > 0 ? Math.log2(padH / dyWorld) : 18;
    const computedZoom = Math.max(10.5, Math.min(17.5, Math.min(zX, zY)));
    setZoom(computedZoom);
  }, [engineMode, activeBoundsPoints, size.width, size.height]);

  // Fit automatically when switching modes or dataset changes cleanly
  useEffect(() => {
    fitAllPoints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, engineMode, historyTrail.length, markers.length]);

  // Focus when parent passes explicit focusTarget
  useEffect(() => {
    if (!focusTarget) return;
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(
        [focusTarget.lat, focusTarget.lng],
        Math.round(focusTarget.zoom ?? 16),
        { duration: 0.45 }
      );
    } else {
      setCenter({ lat: focusTarget.lat, lng: focusTarget.lng });
      if (focusTarget.zoom) {
        setZoom(focusTarget.zoom);
      } else {
        setZoom((prev) => Math.max(prev, 16.5));
      }
    }
  }, [focusTarget, engineMode]);

  // Sync Leaflet Geofence Layer (Offices + Active Events)
  useEffect(() => {
    const group = geofenceLayerRef.current;
    if (!group || engineMode !== 'leaflet') return;
    group.clearLayers();

    locations.forEach((loc) => {
      L.circle([loc.latitude, loc.longitude], {
        radius: loc.radius_meter,
        color: '#2563eb',
        weight: 1.5,
        dashArray: '5 4',
        fillColor: '#2563eb',
        fillOpacity: 0.08,
      })
        .bindPopup(
          `<div style="font-family:Plus Jakarta Sans,sans-serif;font-size:12px;">
            <strong>${escapeHtml(loc.nama_lokasi)}</strong><br/>
            <span>Radius absen: ${loc.radius_meter} m</span><br/>
            <span style="color:#64748b;">${escapeHtml(loc.alamat)}</span>
          </div>`
        )
        .addTo(group);

      const officeIcon = L.divIcon({
        className: '',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        html: `<div style="width:14px;height:14px;border-radius:3px;background:#1d4ed8;border:2px solid #ffffff;box-shadow:0 1px 3px rgba(15,23,42,0.35);"></div>`,
      });
      L.marker([loc.latitude, loc.longitude], { icon: officeIcon })
        .bindTooltip(`${escapeHtml(loc.nama_lokasi)} (${loc.radius_meter}m)`, {
          direction: 'top',
          offset: [0, -8],
        })
        .addTo(group);
    });

    events
      .filter((ev) => ev.status_event === 'Aktif')
      .forEach((ev) => {
        L.circle([ev.latitude, ev.longitude], {
          radius: ev.radius_meter,
          color: '#d97706',
          weight: 1.5,
          dashArray: '6 3',
          fillColor: '#d97706',
          fillOpacity: 0.08,
        })
          .bindPopup(
            `<div style="font-family:Plus Jakarta Sans,sans-serif;font-size:12px;">
              <strong>Event: ${escapeHtml(ev.nama_event)}</strong><br/>
              <span>${escapeHtml(ev.nama_lokasi_event)} · Radius ${ev.radius_meter} m</span>
            </div>`
          )
          .addTo(group);

        const eventIcon = L.divIcon({
          className: '',
          iconSize: [14, 14],
          iconAnchor: [7, 7],
          html: `<div style="width:14px;height:14px;border-radius:9999px;background:#d97706;border:2px solid #ffffff;box-shadow:0 1px 3px rgba(15,23,42,0.35);"></div>`,
        });
        L.marker([ev.latitude, ev.longitude], { icon: eventIcon })
          .bindTooltip(`Event: ${escapeHtml(ev.nama_event)}`, {
            direction: 'top',
            offset: [0, -8],
          })
          .addTo(group);
      });
  }, [locations, events, engineMode, leafletRetryKey]);

  // Sync Leaflet Dynamic Layer (Real-Time Member Markers or Historical Trail)
  useEffect(() => {
    const group = dynamicLayerRef.current;
    if (!group || engineMode !== 'leaflet') return;
    group.clearLayers();

    if (mode === 'realtime' || mode === 'snapshot') {
      if (mode === 'snapshot' && snapshotPriorTrails.length > 0) {
        snapshotPriorTrails.forEach((trail) => {
          if (trail.points.length === 0) return;
          const latLngs: [number, number][] = trail.points.map((pt) => [
            pt.latitude,
            pt.longitude,
          ]);
          if (latLngs.length > 1) {
            L.polyline(latLngs, {
              color: '#ffffff',
              weight: 5,
              opacity: 0.85,
              lineCap: 'round',
              lineJoin: 'round',
            }).addTo(group);
            L.polyline(latLngs, {
              color: trail.color,
              weight: 3,
              opacity: 0.9,
              dashArray: '6 4',
              lineCap: 'round',
              lineJoin: 'round',
            }).addTo(group);
          }
          trail.points.slice(0, -1).forEach((pt) => {
            L.circleMarker([pt.latitude, pt.longitude], {
              radius: 4,
              color: '#ffffff',
              weight: 1.5,
              fillColor: trail.color,
              fillOpacity: 0.9,
            })
              .bindTooltip(`${escapeHtml(trail.nama)} · ${pt.waktu}`, {
                direction: 'top',
              })
              .addTo(group);
          });
        });
      }

      markers.forEach((m) => {
        const isSelected = m.employeeId === selectedEmployeeId;
        const fillColor =
          mode === 'snapshot' && m.markerColor
            ? m.markerColor
            : m.status === 'Online / Tracking'
              ? '#059669'
              : m.status === 'Diam'
                ? '#d97706'
                : '#64748b';
        const borderColor = isSelected
          ? '#0f172a'
          : m.radiusStatus === 'Di Luar Radius'
            ? '#dc2626'
            : '#ffffff';

        // Accuracy radius circle
        L.circle([m.latitude, m.longitude], {
          radius: Math.max(12, m.accuracy),
          color: isSelected ? '#0f172a' : fillColor,
          weight: isSelected ? 1.5 : 1,
          dashArray: isSelected ? undefined : '3 3',
          fillColor,
          fillOpacity: m.status === 'Online / Tracking' ? 0.12 : 0.08,
        }).addTo(group);

        const initials = escapeHtml(getInitials(m.nama));
        const safeName = escapeHtml(m.nama);
        const safeSub = `${escapeHtml(m.waktu)} · ${
          m.distanceM !== undefined ? formatDistanceMeters(m.distanceM) : 'GPS'
        }`;
        const labelBorder = isSelected
          ? '#0f172a'
          : m.radiusStatus === 'Di Luar Radius'
            ? '#fca5a5'
            : '#cbd5e1';
        const subColor =
          m.radiusStatus === 'Di Luar Radius' ? '#dc2626' : '#475569';

        const icon = L.divIcon({
          className: '',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          html: `
            <div style="position:relative;display:flex;align-items:center;">
              <div style="width:${isSelected ? 32 : 28}px;height:${
                isSelected ? 32 : 28
              }px;border-radius:9999px;background:${fillColor};border:2.5px solid ${borderColor};color:#ffffff;font-family:Plus Jakarta Sans,sans-serif;font-weight:700;font-size:${
                isSelected ? 11 : 10
              }px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.3);flex-shrink:0;">
                ${initials}
              </div>
              <div style="margin-left:6px;padding:3px 8px;border-radius:6px;background:${
                m.radiusStatus === 'Di Luar Radius' ? '#fef2f2' : '#ffffff'
              };border:1px solid ${labelBorder};box-shadow:0 1px 4px rgba(15,23,42,0.12);white-space:nowrap;line-height:1.2;">
                <div style="font-family:Plus Jakarta Sans,sans-serif;font-size:11px;font-weight:700;color:#0f172a;">${safeName}</div>
                <div style="font-family:JetBrains Mono,monospace;font-size:9.5px;color:${subColor};">${safeSub}</div>
              </div>
            </div>
          `,
        });

        const marker = L.marker([m.latitude, m.longitude], {
          icon,
          zIndexOffset: isSelected ? 500 : 100,
        });

        const checkInLine = m.checkInTime
          ? `<div>Absen Masuk: <strong style="font-family:JetBrains Mono,monospace;">${escapeHtml(m.checkInTime)}</strong></div>`
          : '';
        const gpsTimeLine =
          mode === 'snapshot'
            ? `<div>Titik GPS Tercatat: <strong style="font-family:JetBrains Mono,monospace;">${escapeHtml(m.waktu)}</strong></div>`
            : `<div>Status: <strong>${escapeHtml(m.status)}</strong></div>`;
        const schedLine =
          m.scheduleLabel === 'Di Luar Jadwal'
            ? `<div style="color:#b45309;font-weight:600;margin-top:2px;">Jadwal: Di Luar Jadwal</div>`
            : '';
        const radiusLine = m.radiusStatus
          ? `<div>Radius: <strong>${escapeHtml(m.radiusStatus)}</strong></div>`
          : '';

        marker.bindPopup(
          `<div style="font-family:Plus Jakarta Sans,sans-serif;font-size:12px;min-width:190px;">
            <div style="font-weight:700;color:#0f172a;">${safeName}</div>
            <div style="color:#64748b;font-size:11px;margin-bottom:4px;">${escapeHtml(m.jabatan)}</div>
            ${checkInLine}
            ${gpsTimeLine}
            <div>Lokasi: ${escapeHtml(m.locationLabel || '-')} (${
              m.distanceM !== undefined ? formatDistanceMeters(m.distanceM) : '-'
            })</div>
            ${radiusLine}
            ${schedLine}
            <div style="font-family:JetBrains Mono,monospace;font-size:11px;color:#475569;margin-top:4px;">
              ${m.latitude.toFixed(5)}, ${m.longitude.toFixed(5)} · ±${m.accuracy}m
            </div>
          </div>`
        );

        marker.on('click', () => {
          onSelectMarkerRef.current?.(m.employeeId);
        });

        marker.addTo(group);
      });
    } else if (mode === 'history' && historyTrail.length > 0) {
      const latLngs: [number, number][] = historyTrail.map((pt) => [
        pt.latitude,
        pt.longitude,
      ]);

      if (latLngs.length > 1) {
        L.polyline(latLngs, {
          color: '#ffffff',
          weight: 7,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);

        L.polyline(latLngs, {
          color: '#2563eb',
          weight: 4,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);
      }

      historyTrail.forEach((pt, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === historyTrail.length - 1;
        const isHighlighted = pt.id === highlightedWaypointId;
        const fill = isHighlighted
          ? '#0f172a'
          : isFirst
            ? '#059669'
            : isLast
              ? '#dc2626'
              : '#2563eb';
        const sizePx = isHighlighted ? 26 : isFirst || isLast ? 22 : 18;

        const wpIcon = L.divIcon({
          className: '',
          iconSize: [sizePx, sizePx],
          iconAnchor: [sizePx / 2, sizePx / 2],
          html: `<div style="width:${sizePx}px;height:${sizePx}px;border-radius:9999px;background:${fill};border:2px solid #ffffff;color:#ffffff;font-family:JetBrains Mono,monospace;font-weight:700;font-size:10px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(15,23,42,0.32);">${
            idx + 1
          }</div>`,
        });

        const wpMarker = L.marker([pt.latitude, pt.longitude], {
          icon: wpIcon,
          zIndexOffset: isHighlighted ? 500 : isFirst || isLast ? 200 : 50,
        });

        const wpSched =
          pt.schedule_label === 'Di Luar Jadwal' || pt.out_of_schedule
            ? `<br/><span style="color:#b45309;font-weight:600;">Di Luar Jadwal</span>`
            : '';

        wpMarker.bindPopup(
          `<div style="font-family:Plus Jakarta Sans,sans-serif;font-size:12px;">
            <strong>Titik #${idx + 1} (${escapeHtml(pt.waktu)})</strong><br/>
            <span>${
              pt.source === 'event' ? 'Kehadiran Event' : 'Absensi Reguler'
            }</span>${wpSched}<br/>
            <span style="font-family:JetBrains Mono,monospace;font-size:11px;color:#475569;">
              ${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)} (±${pt.accuracy}m)
            </span>
          </div>`
        );

        wpMarker.on('click', () => {
          onSelectWaypointRef.current?.(pt);
        });

        wpMarker.addTo(group);
      });
    }
  }, [
    engineMode,
    mode,
    markers,
    historyTrail,
    snapshotPriorTrails,
    selectedEmployeeId,
    highlightedWaypointId,
    leafletRetryKey,
  ]);

  // SVG Fallback Projection Math
  const scale = Math.pow(2, zoom);
  const centerWorldX = lngToWorldX(center.lng);
  const centerWorldY = latToWorldY(center.lat);

  const project = (lat: number, lng: number) => {
    const wx = lngToWorldX(lng);
    const wy = latToWorldY(lat);
    return {
      x: size.width / 2 + (wx - centerWorldX) * scale,
      y: size.height / 2 + (wy - centerWorldY) * scale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startWorldX: centerWorldX,
      startWorldY: centerWorldY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      draggingRef.current.moved = true;
    }

    const nextWorldX = draggingRef.current.startWorldX - dx / scale;
    const nextWorldY = draggingRef.current.startWorldY - dy / scale;

    const nextLng = (nextWorldX / 256) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * nextWorldY) / 256;
    const nextLat =
      (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));

    setCenter({
      lat: Math.max(-85, Math.min(85, nextLat)),
      lng: Math.max(-180, Math.min(180, nextLng)),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (engineMode !== 'svg') return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.55 : -0.55;
    setZoom((z) => Math.max(9, Math.min(19.5, z + delta)));
  };

  const pxPerMeter = pixelsPerMeterAtLat(center.lat, zoom);
  const scaleMeters = pickNiceScaleMeters(110 / pxPerMeter);
  const scaleBarPx = Math.max(40, Math.min(160, scaleMeters * pxPerMeter));

  const gridLines = useMemo(() => {
    if (engineMode !== 'svg') return { horizontals: [], verticals: [] };
    const stepDeg = zoom >= 16 ? 0.002 : zoom >= 14 ? 0.005 : 0.02;
    const latSpan = (size.height / scale / 256) * 180 * 0.65;
    const lngSpan = (size.width / scale / 256) * 360 * 0.65;
    const startLat = Math.floor((center.lat - latSpan) / stepDeg) * stepDeg;
    const endLat = center.lat + latSpan;
    const startLng = Math.floor((center.lng - lngSpan) / stepDeg) * stepDeg;
    const endLng = center.lng + lngSpan;

    const horizontals: { y: number; label: string }[] = [];
    const verticals: { x: number; label: string }[] = [];

    for (let lat = startLat; lat <= endLat; lat += stepDeg) {
      const p = project(lat, center.lng);
      if (p.y >= -20 && p.y <= size.height + 20) {
        horizontals.push({ y: p.y, label: lat.toFixed(3) });
      }
    }
    for (let lng = startLng; lng <= endLng; lng += stepDeg) {
      const p = project(center.lat, lng);
      if (p.x >= -20 && p.x <= size.width + 20) {
        verticals.push({ x: p.x, label: lng.toFixed(3) });
      }
    }
    return { horizontals, verticals };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineMode, center.lat, center.lng, zoom, size.width, size.height]);

  const historyPolylinePoints = useMemo(() => {
    if (engineMode !== 'svg' || mode !== 'history' || historyTrail.length === 0)
      return '';
    return historyTrail
      .map((pt) => {
        const p = project(pt.latitude, pt.longitude);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    engineMode,
    mode,
    historyTrail,
    center.lat,
    center.lng,
    zoom,
    size.width,
    size.height,
  ]);

  const handleZoomIn = () => {
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    } else {
      setZoom((z) => Math.min(19.5, z + 0.8));
    }
  };

  const handleZoomOut = () => {
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    } else {
      setZoom((z) => Math.max(9, z - 0.8));
    }
  };

  const handleResetHQ = () => {
    const baseLat = locations[0]?.latitude ?? -6.225014;
    const baseLng = locations[0]?.longitude ?? 106.809641;
    if (engineMode === 'leaflet' && mapInstanceRef.current) {
      mapInstanceRef.current.setView([baseLat, baseLng], 14);
    } else {
      setCenter({ lat: baseLat, lng: baseLng });
      setZoom(14.5);
    }
  };

  const switchToLeaflet = () => {
    setTileFallbackReason(null);
    setEngineMode('leaflet');
    setLeafletRetryKey((k) => k + 1);
  };

  return (
    <div
      ref={wrapperRef}
      onWheel={handleWheel}
      style={{ isolation: 'isolate' }}
      className={`relative w-full h-full min-h-[480px] bg-[#eef2f6] overflow-hidden select-none ${className}`}
    >
      {/* Primary Engine: Leaflet Tile Map */}
      {engineMode === 'leaflet' && (
        <div
          ref={leafletDivRef}
          className="w-full h-full min-h-[480px] z-0"
          aria-label="Peta interaktif Leaflet pemantauan GPS"
        />
      )}

      {/* Fallback / Alternate Engine: Interactive SVG Coordinate Canvas */}
      {engineMode === 'svg' && (
        <svg
          width={size.width}
          height={size.height}
          className="w-full h-full min-h-[480px] cursor-grab active:cursor-grabbing block"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label="Peta koordinat SVG interaktif"
        >
          <defs>
            <pattern
              id="map-subgrid"
              width="32"
              height="32"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
            </pattern>
          </defs>

          <rect width={size.width} height={size.height} fill="#f1f5f9" />
          <rect
            width={size.width}
            height={size.height}
            fill="url(#map-subgrid)"
          />

          {/* Coordinate grid lines */}
          {gridLines.horizontals.map((h, idx) => (
            <g key={`h-${idx}`}>
              <line
                x1={0}
                y1={h.y}
                x2={size.width}
                y2={h.y}
                stroke="#cbd5e1"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={8}
                y={h.y - 4}
                fill="#64748b"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {h.label}°
              </text>
            </g>
          ))}

          {gridLines.verticals.map((v, idx) => (
            <g key={`v-${idx}`}>
              <line
                x1={v.x}
                y1={0}
                x2={v.x}
                y2={size.height}
                stroke="#cbd5e1"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={v.x + 4}
                y={14}
                fill="#64748b"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {v.label}°
              </text>
            </g>
          ))}

          {/* Office Geofence Radius Circles */}
          {locations.map((loc) => {
            const p = project(loc.latitude, loc.longitude);
            const rPx = Math.max(8, loc.radius_meter * pxPerMeter);
            if (
              p.x < -rPx - 100 ||
              p.x > size.width + rPx + 100 ||
              p.y < -rPx - 100 ||
              p.y > size.height + rPx + 100
            ) {
              return null;
            }
            return (
              <g key={loc.id}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={rPx}
                  fill="rgba(37, 99, 235, 0.08)"
                  stroke="#2563eb"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
                <rect
                  x={p.x - 4}
                  y={p.y - 4}
                  width={8}
                  height={8}
                  rx={2}
                  fill="#1d4ed8"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <text
                  x={p.x + 8}
                  y={p.y - 6}
                  fill="#1e3a8a"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {loc.nama_lokasi} ({loc.radius_meter}m)
                </text>
              </g>
            );
          })}

          {/* Active Event Geofence Radius Circles */}
          {events
            .filter((ev) => ev.status_event === 'Aktif')
            .map((ev) => {
              const p = project(ev.latitude, ev.longitude);
              const rPx = Math.max(8, ev.radius_meter * pxPerMeter);
              if (
                p.x < -rPx - 100 ||
                p.x > size.width + rPx + 100 ||
                p.y < -rPx - 100 ||
                p.y > size.height + rPx + 100
              ) {
                return null;
              }
              return (
                <g key={ev.id}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={rPx}
                    fill="rgba(217, 119, 6, 0.08)"
                    stroke="#d97706"
                    strokeWidth="1.5"
                    strokeDasharray="6 3"
                  />
                  <polygon
                    points={`${p.x},${p.y - 6} ${p.x + 6},${p.y + 4} ${p.x - 6},${p.y + 4}`}
                    fill="#d97706"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <text
                    x={p.x + 9}
                    y={p.y + 14}
                    fill="#92400e"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Event: {ev.nama_event} ({ev.radius_meter}m)
                  </text>
                </g>
              );
            })}

          {/* Historical Mode: Polyline & Waypoints */}
          {mode === 'history' && historyTrail.length > 0 && (
            <g>
              {historyTrail.length > 1 && (
                <>
                  <polyline
                    points={historyPolylinePoints}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.85"
                  />
                  <polyline
                    points={historyPolylinePoints}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              )}

              {historyTrail.map((pt, idx) => {
                const p = project(pt.latitude, pt.longitude);
                const isFirst = idx === 0;
                const isLast = idx === historyTrail.length - 1;
                const isHighlighted = pt.id === highlightedWaypointId;
                const fill = isHighlighted
                  ? '#0f172a'
                  : isFirst
                    ? '#059669'
                    : isLast
                      ? '#dc2626'
                      : '#2563eb';
                const radius = isHighlighted ? 12 : isFirst || isLast ? 10 : 8;

                return (
                  <g
                    key={pt.id}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!draggingRef.current.moved && onSelectWaypoint) {
                        onSelectWaypoint(pt);
                      }
                    }}
                  >
                    {isHighlighted && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={20}
                        fill="rgba(37, 99, 235, 0.16)"
                        stroke="#2563eb"
                        strokeWidth="1.5"
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={radius}
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={p.x}
                      y={p.y + 3.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {idx + 1}
                    </text>
                    {(isFirst || isLast || isHighlighted || zoom >= 16) && (
                      <g transform={`translate(${p.x + 12}, ${p.y - 8})`}>
                        <rect
                          x={0}
                          y={-10}
                          width={68}
                          height={18}
                          rx={4}
                          fill="#0f172a"
                          opacity={0.9}
                        />
                        <text
                          x={6}
                          y={3}
                          fill="#ffffff"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {pt.waktu}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Snapshot Mode: 30-Minute Prior Trails */}
          {mode === 'snapshot' &&
            snapshotPriorTrails.map((trail) => {
              if (trail.points.length === 0) return null;
              const pts = trail.points
                .map((pt) => {
                  const p = project(pt.latitude, pt.longitude);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <g key={`snap-trail-${trail.employeeId}`}>
                  {trail.points.length > 1 && (
                    <>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity="0.85"
                      />
                      <polyline
                        points={pts}
                        fill="none"
                        stroke={trail.color}
                        strokeWidth="2.8"
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </>
                  )}
                  {trail.points.slice(0, -1).map((pt) => {
                    const p = project(pt.latitude, pt.longitude);
                    return (
                      <circle
                        key={pt.id}
                        cx={p.x}
                        cy={p.y}
                        r={4}
                        fill={trail.color}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    );
                  })}
                </g>
              );
            })}

          {/* Real-Time & Snapshot Mode: Member Markers */}
          {(mode === 'realtime' || mode === 'snapshot') &&
            markers.map((m) => {
              const p = project(m.latitude, m.longitude);
              const isSelected = m.employeeId === selectedEmployeeId;
              const accPx = Math.max(12, Math.min(60, m.accuracy * pxPerMeter));

              const fillColor =
                mode === 'snapshot' && m.markerColor
                  ? m.markerColor
                  : m.status === 'Online / Tracking'
                    ? '#059669'
                    : m.status === 'Diam'
                      ? '#d97706'
                      : '#64748b';

              const badgeBg =
                m.radiusStatus === 'Di Luar Radius' ? '#fef2f2' : '#ffffff';
              const badgeBorder = isSelected
                ? '#0f172a'
                : m.radiusStatus === 'Di Luar Radius'
                  ? '#fca5a5'
                  : '#cbd5e1';

              return (
                <g
                  key={m.employeeId}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!draggingRef.current.moved && onSelectMarker) {
                      onSelectMarker(m.employeeId);
                    }
                  }}
                >
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? Math.max(26, accPx) : accPx}
                    fill={
                      m.status === 'Online / Tracking'
                        ? 'rgba(5, 150, 105, 0.12)'
                        : 'rgba(100, 116, 139, 0.1)'
                    }
                    stroke={isSelected ? '#0f172a' : fillColor}
                    strokeWidth={isSelected ? 1.5 : 1}
                    strokeDasharray={isSelected ? undefined : '2 2'}
                  />

                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? 16 : 13}
                    fill={fillColor}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                  />
                  <text
                    x={p.x}
                    y={p.y + 4}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={isSelected ? '11' : '10'}
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {getInitials(m.nama)}
                  </text>

                  <g transform={`translate(${p.x + 17}, ${p.y - 16})`}>
                    <rect
                      x={0}
                      y={0}
                      width={Math.max(108, m.nama.length * 6.8 + 18)}
                      height={32}
                      rx={6}
                      fill={badgeBg}
                      stroke={badgeBorder}
                      strokeWidth={isSelected ? 1.8 : 1}
                    />
                    <text
                      x={8}
                      y={13}
                      fill="#0f172a"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {m.nama}
                    </text>
                    <text
                      x={8}
                      y={25}
                      fill={
                        m.radiusStatus === 'Di Luar Radius'
                          ? '#dc2626'
                          : '#475569'
                      }
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {m.waktu} ·{' '}
                      {m.distanceM !== undefined
                        ? formatDistanceMeters(m.distanceM)
                        : 'GPS'}
                    </text>
                  </g>
                </g>
              );
            })}
        </svg>
      )}

      {/* Legend Overlay (shifts to bottom-left in Map-Only mode to clear top floating HUD) */}
      <div
        className={`absolute left-3 z-[400] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-3 py-2 text-[11px] text-slate-700 shadow-xs flex flex-wrap items-center gap-x-3 gap-y-1 ${
          isMapOnly
            ? engineMode === 'leaflet'
              ? 'bottom-8 max-w-[62%]'
              : 'bottom-12 max-w-[62%]'
            : 'top-3 max-w-[72%]'
        }`}
      >
        {mode === 'realtime' ? (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
              Online / Tracking
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
              Diam (&ge;5 mnt)
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" />
              Offline
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full border border-blue-600 border-dashed bg-blue-100 inline-block" />
              Radius Kantor / Event
            </span>
          </>
        ) : mode === 'snapshot' ? (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
              Posisi Karyawan Hadir (Warna Unik)
            </span>
            {snapshotPriorTrails.length > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-4 border-t-2 border-dashed border-slate-700 inline-block" />
                Jejak 30 Menit Sebelumnya
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full border border-blue-600 border-dashed bg-blue-100 inline-block" />
              Radius Kantor / Event
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
              Titik Awal
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
              Waypoint Rute
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
              Titik Akhir
            </span>
          </>
        )}
      </div>

      {/* Engine Toggle + Zoom & Fit Controls (shifts to bottom-right in Map-Only mode) */}
      <div
        className={`absolute right-3 z-[400] flex flex-col items-end gap-2 ${
          isMapOnly
            ? engineMode === 'leaflet'
              ? 'bottom-16'
              : 'bottom-3'
            : 'top-3'
        }`}
      >
        <div className="inline-flex items-center gap-0.5 p-0.5 bg-white/95 border border-slate-200 rounded-lg shadow-xs text-[11px]">
          <button
            type="button"
            onClick={switchToLeaflet}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
              engineMode === 'leaflet'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Peta jalan interaktif Leaflet"
          >
            <Layers className="w-3 h-3" />
            <span>Peta Jalan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTileFallbackReason(null);
              setEngineMode('svg');
            }}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
              engineMode === 'svg'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Peta koordinat SVG offline"
          >
            <span>Koordinat SVG</span>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={handleZoomIn}
            className="w-9 h-9 bg-white border border-slate-200 rounded-lg shadow-xs flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Perbesar peta"
            aria-label="Perbesar peta"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="w-9 h-9 bg-white border border-slate-200 rounded-lg shadow-xs flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Perkecil peta"
            aria-label="Perkecil peta"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={fitAllPoints}
            className="w-9 h-9 bg-white border border-slate-200 rounded-lg shadow-xs flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Sesuaikan tampilan ke semua titik"
            aria-label="Sesuaikan tampilan ke semua titik"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetHQ}
            className="w-9 h-9 bg-white border border-slate-200 rounded-lg shadow-xs flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Reset ke Kantor Pusat"
            aria-label="Reset ke Kantor Pusat"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Fallback Banner when external map tiles fail to load */}
      {engineMode === 'svg' && tileFallbackReason && (
        <div
          className={`absolute left-3 right-3 sm:right-auto z-[400] bg-amber-50/95 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900 shadow-xs flex flex-wrap items-center gap-2.5 max-w-md ${
            isMapOnly ? 'bottom-24' : 'bottom-14'
          }`}
        >
          <span className="flex-1">{tileFallbackReason}</span>
          <button
            type="button"
            onClick={switchToLeaflet}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-amber-300 rounded text-amber-900 hover:bg-amber-100 whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Coba Peta Jalan</span>
          </button>
        </div>
      )}

      {/* Bottom-Left Scale Bar & Center Coordinate Readout (SVG mode; Leaflet uses native scale control) */}
      {engineMode === 'svg' && (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-3 py-1.5 text-[11px] text-slate-700 shadow-xs flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div
              style={{ width: `${scaleBarPx}px` }}
              className="h-1.5 border-b-2 border-l-2 border-r-2 border-slate-700"
            />
            <span className="font-mono font-semibold tabular-nums">
              {scaleMeters >= 1000
                ? `${(scaleMeters / 1000).toFixed(scaleMeters % 1000 === 0 ? 0 : 1)} km`
                : `${scaleMeters} m`}
            </span>
          </div>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span className="hidden sm:inline font-mono text-slate-500 tabular-nums">
            {center.lat.toFixed(5)}, {center.lng.toFixed(5)} · Zoom{' '}
            {zoom.toFixed(1)}
          </span>
        </div>
      )}

      {/* Bottom-Right Coordinate Readout in Leaflet Mode */}
      {engineMode === 'leaflet' && (
        <div className="absolute bottom-7 right-3 z-[400] bg-white/90 backdrop-blur-xs border border-slate-200 rounded-md px-2.5 py-1 text-[11px] font-mono text-slate-600 tabular-nums shadow-xs hidden sm:block">
          {center.lat.toFixed(5)}, {center.lng.toFixed(5)} · Zoom{' '}
          {Math.round(zoom)}
        </div>
      )}
    </div>
  );
};
