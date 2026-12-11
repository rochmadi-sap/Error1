import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Download,
  ExternalLink,
  History,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Radio,
  RefreshCw,
  Route,
  Users,
  X,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { GpsTrackPoint, GpsTrackSource, RadiusStatus } from '../types/attendance';
import {
  calculateHaversineDistanceMeters,
  evaluateEmployeeTrackingSchedule,
  evaluateGroupTimeSnapshot,
  evaluateTrackingGroupSchedule,
  exportToCSV,
  findNearestAllowedLocation,
  formatDistanceMeters,
  formatScheduleWindowSummary,
  formatTanggalID,
  formatTimeHHMMSS,
  getAccessibleTrackingGroups,
  getOffsetDateKey,
  getTodayDateKey,
  minutesToHHMM,
  parseHHMMToMinutes,
  SnapshotMemberStatus,
} from '../utils/attendanceUtils';
import {
  InteractiveGpsMap,
  MapFocusTarget,
  MapMemberMarker,
  MemberTrackingStatus,
  SnapshotTrailItem,
} from './InteractiveGpsMap';
import { getRadiusStatusTone, StatusIndicator } from './StatusText';

export const LiveGpsMonitorPage: React.FC = () => {
  const {
    data,
    currentUser,
    currentAdmin,
    activeRole,
  } = useAttendance();
  const wallboardRef = useRef<HTMLDivElement | null>(null);

  const accessibleGroups = useMemo(
    () =>
      getAccessibleTrackingGroups(
        currentUser,
        activeRole,
        data.trackingGroups,
        currentAdmin
      ),
    [currentUser, currentAdmin, activeRole, data.trackingGroups]
  );

  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(() =>
    accessibleGroups.map((g) => g.id)
  );

  // Sync selected groups when accessibleGroups changes
  useEffect(() => {
    setSelectedGroupIds((prev) => {
      const valid = prev.filter((id) =>
        accessibleGroups.some((g) => g.id === id)
      );
      return valid.length > 0 ? valid : accessibleGroups.map((g) => g.id);
    });
  }, [accessibleGroups]);

  const [mode, setMode] = useState<'realtime' | 'history' | 'snapshot'>('realtime');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMapOnly, setIsMapOnly] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdownSec, setCountdownSec] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);
  const [lastRefreshedTime, setLastRefreshedTime] = useState(() =>
    formatTimeHHMMSS(new Date())
  );

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    null
  );
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const [realtimeStatusFilter, setRealtimeStatusFilter] = useState<
    'Semua' | MemberTrackingStatus | 'Di Luar Radius'
  >('Semua');

  // Historical filters
  const todayKey = getTodayDateKey();
  const yesterdayKey = getOffsetDateKey(-1);
  const snapshotQuickTimes = [
    '07:20',
    '07:45',
    '09:45',
    '10:00',
    '11:30',
    '13:30',
    '16:00',
  ];

  const [historyEmployeeId, setHistoryEmployeeId] = useState<string>('');
  const [historyDate, setHistoryDate] = useState<string>(() => todayKey);
  const [historySource, setHistorySource] = useState<'Semua' | GpsTrackSource>(
    'Semua'
  );
  const [highlightedWaypointId, setHighlightedWaypointId] = useState<
    string | null
  >(null);

  // Snapshot Waktu filters
  const [snapshotDate, setSnapshotDate] = useState<string>(() => todayKey);
  const [snapshotTime, setSnapshotTime] = useState<string>('09:00');
  const [snapshotStatusFilter, setSnapshotStatusFilter] = useState<
    'Semua' | SnapshotMemberStatus
  >('Semua');
  const [showSnapshotPriorTrail, setShowSnapshotPriorTrail] =
    useState<boolean>(true);

  const effectiveNow = new Date();

  // Listen to native fullscreen exit (Esc key)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Listen to Esc key & lock background scroll when Map-Only mode is active
  useEffect(() => {
    if (!isMapOnly) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMapOnly(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMapOnly]);

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (wallboardRef.current?.requestFullscreen) {
          await wallboardRef.current.requestFullscreen();
        }
      } catch {
        // Fallback: fixed viewport CSS wallboard already active via isFullscreen state
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
    }
  };

  // Auto-refresh interval every 10s in Real-Time mode
  useEffect(() => {
    if (mode !== 'realtime' || !autoRefresh) return;
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          setRefreshTick((t) => t + 1);
          setLastRefreshedTime(formatTimeHHMMSS(new Date()));
          return 10;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, autoRefresh]);

  const handleManualRefresh = () => {
    setRefreshTick((t) => t + 1);
    setCountdownSec(10);
    setLastRefreshedTime(formatTimeHHMMSS(new Date()));
  };

  const activeGroups = useMemo(
    () => accessibleGroups.filter((g) => selectedGroupIds.includes(g.id)),
    [accessibleGroups, selectedGroupIds]
  );

  // Unique employee IDs belonging to selected groups
  const groupMemberIds = useMemo(() => {
    const set = new Set<string>();
    activeGroups.forEach((g) => g.member_ids.forEach((id) => set.add(id)));
    return Array.from(set);
  }, [activeGroups]);

  const groupMembers = useMemo(
    () =>
      data.employees.filter((emp) => groupMemberIds.includes(emp.id_karyawan)),
    [data.employees, groupMemberIds]
  );

  // Default history employee selection & reset stale selection when group changes
  useEffect(() => {
    if (
      selectedEmployeeId &&
      !groupMembers.some((m) => m.id_karyawan === selectedEmployeeId)
    ) {
      setSelectedEmployeeId(null);
    }

    if (groupMembers.length === 0) {
      if (historyEmployeeId !== '') setHistoryEmployeeId('');
      return;
    }

    if (groupMembers.some((m) => m.id_karyawan === historyEmployeeId)) {
      return;
    }
    if (groupMembers[0]) {
      setHistoryEmployeeId(groupMembers[0].id_karyawan);
    }
  }, [groupMembers, historyEmployeeId, selectedEmployeeId]);

  // Compute Real-Time status & latest position for every member in selected groups
  const realtimeMemberRows = useMemo(() => {
    const nowMs = Date.now();
    return groupMembers.map((emp) => {
      const empTracks = data.gpsTracks
        .filter((t) => t.employee_id === emp.id_karyawan)
        .sort(
          (a, b) =>
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );

      const todayTracks = empTracks.filter((t) => t.tanggal === todayKey);
      const todayTracksUpToNow = todayTracks.filter(
        (t) => new Date(t.timestamp).getTime() <= nowMs + 60_000
      );
      const latestTrack =
        todayTracksUpToNow[todayTracksUpToNow.length - 1] ||
        todayTracks[todayTracks.length - 1] ||
        empTracks[empTracks.length - 1];

      // Determine active check-in / event presence today
      const regToday = data.regularAttendances.find(
        (r) => r.employee_id === emp.id_karyawan && r.tanggal === todayKey
      );
      const isCheckedInRegular = Boolean(
        regToday?.check_in_time && !regToday?.check_out_time
      );

      const activeEventLog = data.eventAttendances.find((ea) => {
        if (ea.employee_id !== emp.id_karyawan || ea.tanggal !== todayKey) {
          return false;
        }
        const ev = data.events.find((e) => e.id === ea.event_id);
        return ev?.status_event === 'Aktif';
      });

      const isGpsTracked = Boolean(emp.is_gps_tracked);
      const isCurrentlyActive =
        isGpsTracked && (isCheckedInRegular || Boolean(activeEventLog));

      const activeCtx = activeEventLog
        ? { source: 'event' as const, eventId: activeEventLog.event_id }
        : isCheckedInRegular
          ? { source: 'attendance' as const }
          : null;

      const scheduleEval = isGpsTracked
        ? evaluateEmployeeTrackingSchedule(
            emp.id_karyawan,
            activeGroups.length > 0 ? activeGroups : data.trackingGroups,
            activeCtx,
            effectiveNow
          )
        : null;

      const isPausedBySchedule =
        isCurrentlyActive && scheduleEval?.status === 'paused_out_of_schedule';

      let status: MemberTrackingStatus = 'Offline';
      if (
        isCurrentlyActive &&
        !isPausedBySchedule &&
        latestTrack &&
        latestTrack.tanggal === todayKey
      ) {
        const diffMin =
          (nowMs - new Date(latestTrack.timestamp).getTime()) / 60000;
        status = diffMin <= 5 ? 'Online / Tracking' : 'Diam';
      } else if (isCurrentlyActive && !isPausedBySchedule) {
        status = 'Diam';
      }

      // Evaluate distance to event (if active event group/source) or nearest allowed location
      let distanceM: number | undefined;
      let radiusStatus: RadiusStatus | undefined;
      let locationLabel = '-';

      if (latestTrack) {
        if (latestTrack.source === 'event' && latestTrack.event_id) {
          const ev = data.events.find((e) => e.id === latestTrack.event_id);
          if (ev) {
            distanceM = calculateHaversineDistanceMeters(
              latestTrack.latitude,
              latestTrack.longitude,
              ev.latitude,
              ev.longitude
            );
            radiusStatus =
              distanceM <= ev.radius_meter ? 'Dalam Radius' : 'Di Luar Radius';
            locationLabel = ev.nama_lokasi_event;
          }
        }
        if (distanceM === undefined) {
          const nearest = findNearestAllowedLocation(
            latestTrack.latitude,
            latestTrack.longitude,
            emp.allowed_location_ids,
            data.locations
          );
          if (nearest) {
            distanceM = nearest.distance_m;
            radiusStatus = nearest.radius_status;
            locationLabel = nearest.location.nama_lokasi;
          }
        }
      }

      const scheduleLabel: 'Sesuai Jadwal' | 'Di Luar Jadwal' | undefined =
        latestTrack?.schedule_label ||
        (scheduleEval?.isOutOfSchedule ? 'Di Luar Jadwal' : 'Sesuai Jadwal');

      const marker: MapMemberMarker | null =
        isGpsTracked && latestTrack
          ? {
              employeeId: emp.id_karyawan,
              nama: emp.nama,
              jabatan: emp.jabatan,
              latitude: latestTrack.latitude,
              longitude: latestTrack.longitude,
              accuracy: latestTrack.accuracy,
              waktu: latestTrack.waktu,
              tanggal: latestTrack.tanggal,
              status,
              distanceM,
              radiusStatus,
              locationLabel,
              sourceLabel:
                latestTrack.source === 'event' ? 'Kehadiran Event' : 'Reguler',
              scheduleLabel,
            }
          : null;

      return {
        employee: emp,
        isGpsTracked,
        status,
        isPausedBySchedule,
        scheduleEval,
        latestTrack: isGpsTracked ? latestTrack : undefined,
        distanceM,
        radiusStatus,
        locationLabel,
        marker,
        isCurrentlyActive,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    groupMembers,
    activeGroups,
    data.trackingGroups,
    data.gpsTracks,
    data.regularAttendances,
    data.eventAttendances,
    data.events,
    data.locations,
    todayKey,
    refreshTick,
  ]);

  const filteredRealtimeRows = useMemo(() => {
    return realtimeMemberRows.filter((row) => {
      if (realtimeStatusFilter === 'Semua') return true;
      if (realtimeStatusFilter === 'Di Luar Radius') {
        return row.isGpsTracked && row.radiusStatus === 'Di Luar Radius';
      }
      if (realtimeStatusFilter === 'Offline') {
        return row.isGpsTracked && row.status === 'Offline';
      }
      return row.isGpsTracked && row.status === realtimeStatusFilter;
    });
  }, [realtimeMemberRows, realtimeStatusFilter]);

  const visibleMarkers = useMemo(
    () =>
      filteredRealtimeRows
        .map((r) => r.marker)
        .filter((m): m is MapMemberMarker => m !== null),
    [filteredRealtimeRows]
  );

  // Real-time counts
  const onlineCount = realtimeMemberRows.filter(
    (r) => r.isGpsTracked && r.status === 'Online / Tracking'
  ).length;
  const idleCount = realtimeMemberRows.filter(
    (r) => r.isGpsTracked && r.status === 'Diam'
  ).length;
  const offlineCount = realtimeMemberRows.filter(
    (r) => r.isGpsTracked && r.status === 'Offline'
  ).length;
  const outOfRadiusCount = realtimeMemberRows.filter(
    (r) => r.isGpsTracked && r.radiusStatus === 'Di Luar Radius'
  ).length;

  // Historical mode trail (filtered by employee, date, and source)
  const historyTrail = useMemo(() => {
    if (!historyEmployeeId) return [];
    return data.gpsTracks
      .filter((t) => {
        if (t.employee_id !== historyEmployeeId) return false;
        if (historyDate && t.tanggal !== historyDate) return false;
        if (historySource !== 'Semua' && t.source !== historySource) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.waktu.localeCompare(b.waktu));
  }, [data.gpsTracks, historyEmployeeId, historyDate, historySource]);

  const availableDatesForHistoryEmployee = useMemo(() => {
    if (!historyEmployeeId) return [todayKey, yesterdayKey];
    const dates = Array.from(
      new Set(
        data.gpsTracks
          .filter((t) => t.employee_id === historyEmployeeId)
          .map((t) => t.tanggal)
      )
    ).sort((a, b) => b.localeCompare(a));
    return dates.length > 0 ? dates : [todayKey, yesterdayKey];
  }, [data.gpsTracks, historyEmployeeId, todayKey, yesterdayKey]);

  const totalTrailDistanceMeters = useMemo(() => {
    if (historyTrail.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < historyTrail.length; i++) {
      total += calculateHaversineDistanceMeters(
        historyTrail[i - 1].latitude,
        historyTrail[i - 1].longitude,
        historyTrail[i].latitude,
        historyTrail[i].longitude
      );
    }
    return total;
  }, [historyTrail]);

  // Snapshot slider bounds derived from active group schedule windows (at least 07:00 - 18:00)
  const snapshotSliderBounds = useMemo(() => {
    let minMin = 7 * 60; // 07:00
    let maxMin = 18 * 60; // 18:00
    activeGroups.forEach((grp) => {
      (grp.schedule_windows || []).forEach((w) => {
        const s = parseHHMMToMinutes(w.start_time);
        const e = parseHHMMToMinutes(w.end_time);
        if (s < e) {
          minMin = Math.min(minMin, Math.floor(s / 15) * 15);
          maxMin = Math.max(maxMin, Math.ceil(e / 15) * 15);
        }
      });
    });
    return {
      min: Math.max(0, minMin),
      max: Math.min(23 * 60 + 45, maxMin),
    };
  }, [activeGroups]);

  const snapshotTimeMinutes = useMemo(
    () => parseHHMMToMinutes(snapshotTime),
    [snapshotTime]
  );

  const shiftSnapshotTime = (deltaMinutes: number) => {
    const next = Math.max(
      0,
      Math.min(23 * 60 + 59, snapshotTimeMinutes + deltaMinutes)
    );
    setSnapshotTime(minutesToHHMM(next));
  };

  // Evaluate snapshot attendance & GPS positions at target date & time
  const snapshotResults = useMemo(
    () =>
      evaluateGroupTimeSnapshot({
        members: groupMembers,
        dateKey: snapshotDate,
        targetHHMM: snapshotTime,
        regularAttendances: data.regularAttendances,
        eventAttendances: data.eventAttendances,
        events: data.events,
        gpsTracks: data.gpsTracks,
        locations: data.locations,
        maxGpsAgeMinutes: 30,
      }),
    [
      groupMembers,
      snapshotDate,
      snapshotTime,
      data.regularAttendances,
      data.eventAttendances,
      data.events,
      data.gpsTracks,
      data.locations,
    ]
  );

  const totalSnapshotMembers = snapshotResults.length;
  const snapshotDetectedCount = snapshotResults.filter(
    (r) => r.status === 'Hadir & Terdeteksi GPS'
  ).length;
  const snapshotNoGpsCount = snapshotResults.filter(
    (r) => r.status === 'Hadir (GPS Tidak Aktif / Tertunda)'
  ).length;
  const snapshotAbsentCount = snapshotResults.filter(
    (r) => r.status === 'Tidak Hadir pada Jam Ini'
  ).length;

  const filteredSnapshotResults = useMemo(() => {
    if (snapshotStatusFilter === 'Semua') return snapshotResults;
    return snapshotResults.filter((r) => r.status === snapshotStatusFilter);
  }, [snapshotResults, snapshotStatusFilter]);

  const snapshotMarkers: MapMemberMarker[] = useMemo(() => {
    return snapshotResults
      .filter((r) => r.status === 'Hadir & Terdeteksi GPS' && r.matchedTrack)
      .map((r) => {
        const pt = r.matchedTrack!;
        return {
          employeeId: r.employee.id_karyawan,
          nama: r.employee.nama,
          jabatan: r.employee.jabatan,
          latitude: pt.latitude,
          longitude: pt.longitude,
          accuracy: pt.accuracy,
          waktu: pt.waktu,
          tanggal: pt.tanggal,
          status: 'Online / Tracking',
          distanceM: r.distanceM,
          radiusStatus: r.radiusStatus,
          locationLabel: r.locationLabel,
          sourceLabel: r.sessionSourceLabel,
          scheduleLabel: pt.schedule_label,
          markerColor: r.markerColor,
          checkInTime: r.checkInTime,
        };
      });
  }, [snapshotResults]);

  const snapshotPriorTrails: SnapshotTrailItem[] = useMemo(() => {
    if (!showSnapshotPriorTrail) return [];
    return snapshotResults
      .filter(
        (r) =>
          r.status === 'Hadir & Terdeteksi GPS' &&
          r.priorTrail30m.length >= 2
      )
      .map((r) => ({
        employeeId: r.employee.id_karyawan,
        nama: r.employee.nama,
        color: r.markerColor,
        points: r.priorTrail30m,
      }));
  }, [snapshotResults, showSnapshotPriorTrail]);

  const toggleGroupSelection = (groupId: string) => {
    setSelectedGroupIds((prev) => {
      if (prev.includes(groupId)) {
        if (prev.length === 1) return prev; // Minimal 1 group tetap terpilih
        return prev.filter((id) => id !== groupId);
      }
      return [...prev, groupId];
    });
  };

  const handleFocusMember = (employeeId: string) => {
    setSelectedEmployeeId(employeeId);
    const row = realtimeMemberRows.find(
      (r) => r.employee.id_karyawan === employeeId
    );
    if (row?.latestTrack) {
      setFocusTarget({
        lat: row.latestTrack.latitude,
        lng: row.latestTrack.longitude,
        zoom: 16.8,
        nonce: Date.now(),
      });
    }
  };

  const handleFocusSnapshotMember = (employeeId: string) => {
    setSelectedEmployeeId(employeeId);
    const row = snapshotResults.find(
      (r) => r.employee.id_karyawan === employeeId
    );
    if (row?.matchedTrack) {
      setFocusTarget({
        lat: row.matchedTrack.latitude,
        lng: row.matchedTrack.longitude,
        zoom: 16.8,
        nonce: Date.now(),
      });
    }
  };

  const handleFocusWaypoint = (pt: GpsTrackPoint) => {
    setHighlightedWaypointId(pt.id);
    setFocusTarget({
      lat: pt.latitude,
      lng: pt.longitude,
      zoom: 17,
      nonce: Date.now(),
    });
  };

  const handleExportSnapshotCSV = () => {
    const groupSlug =
      activeGroups.length === 1
        ? activeGroups[0].nama_group.toLowerCase().replace(/[^a-z0-9]+/g, '-')
        : 'semua-group';
    const filename = `snapshot-kehadiran-gps-${groupSlug}-${snapshotDate}-${snapshotTime.replace(
      ':',
      ''
    )}.csv`;
    const headers = [
      'Tanggal Snapshot',
      'Jam Target',
      'ID Karyawan',
      'Nama Karyawan',
      'Jabatan',
      'Departemen',
      'Status pada Jam Target',
      'Keterangan',
      'Sumber Kehadiran',
      'Jam Masuk',
      'Jam Pulang',
      'Jam Titik GPS Terakhir',
      'Lokasi Terdekat',
      'Status Radius',
      'Jarak (m)',
      'Latitude',
      'Longitude',
    ];
    const rows = snapshotResults.map((r) => [
      snapshotDate,
      snapshotTime,
      r.employee.id_karyawan,
      r.employee.nama,
      r.employee.jabatan,
      r.employee.departemen,
      r.status,
      r.statusReason,
      r.sessionSourceLabel,
      r.checkInTime || '-',
      r.checkOutTime || '-',
      r.lastTrackBeforeTarget?.waktu || '-',
      r.locationLabel || '-',
      r.radiusStatus || '-',
      r.distanceM !== undefined ? r.distanceM : '-',
      r.matchedTrack?.latitude ?? r.lastTrackBeforeTarget?.latitude ?? '-',
      r.matchedTrack?.longitude ?? r.lastTrackBeforeTarget?.longitude ?? '-',
    ]);
    exportToCSV(filename, headers, rows);
  };

  if (accessibleGroups.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
        <Navigation className="w-10 h-10 text-slate-300 mx-auto" />
        <h2 className="text-base sm:text-lg font-semibold text-slate-900">
          Belum ada group GPS yang diberikan oleh Master Admin.
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
          Hubungi Master Admin untuk menugaskan satu atau beberapa Group Tracking GPS ke akun Anda agar peta Live dan Historis dapat ditampilkan.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={wallboardRef}
      className={
        isMapOnly
          ? 'fixed inset-0 z-50 bg-slate-950 overflow-hidden flex flex-col'
          : isFullscreen
            ? 'fixed inset-0 z-50 bg-slate-50 p-4 sm:p-6 overflow-y-auto flex flex-col gap-4'
            : 'space-y-4'
      }
    >
      {/* Wallboard Header Bar */}
      {!isMapOnly && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-blue-700">
                Monitoring Wallboard GPS
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeGroups.length} group aktif dipilih</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Update terakhir {lastRefreshedTime}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              Layar Pantau GPS Group
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Mode Switcher: Real-Time vs Historis vs Snapshot Waktu */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('realtime')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'realtime'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Radio className="w-3.5 h-3.5 text-emerald-600" />
                <span>Real-Time</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5 text-blue-600" />
                <span>Historis (Jejak)</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('snapshot')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'snapshot'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-violet-600" />
                <span>Snapshot Waktu (Cek Kehadiran &amp; Posisi)</span>
              </button>
            </div>

            {mode === 'realtime' && (
              <>
                <button
                  type="button"
                  onClick={() => setAutoRefresh((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    autoRefresh
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span className="font-mono tabular-nums">
                    {autoRefresh ? `Auto (${countdownSec}s)` : 'Auto Jeda'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsMapOnly(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              title="Tampilkan khusus peta penuh tanpa panel lain"
            >
              <MapIcon className="w-3.5 h-3.5 text-blue-600" />
              <span>Layar Peta</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Keluar Layar Penuh</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Mode Layar Penuh</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Group Selector & Schedule Status Strip */}
        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 mr-1 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Group Terpantau:
              </span>
              {accessibleGroups.map((grp) => {
                const selected = selectedGroupIds.includes(grp.id);
                const sched = evaluateTrackingGroupSchedule(grp, effectiveNow);
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => toggleGroupSelection(grp.id)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selected
                        ? 'bg-blue-50 text-blue-800 border-blue-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        sched.isWithinSchedule ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    <span>{grp.nama_group}</span>
                    <span className="font-mono text-[11px] opacity-75 tabular-nums">
                      ({grp.member_ids.length})
                    </span>
                  </button>
                );
              })}
              {accessibleGroups.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedGroupIds(accessibleGroups.map((g) => g.id))
                  }
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 ml-1"
                >
                  Pilih Semua
                </button>
              )}
            </div>
          </div>

          {/* Schedule Status Cards per Selected Group */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {activeGroups.map((grp) => {
              const evalResult = evaluateTrackingGroupSchedule(grp, effectiveNow);
              return (
                <div
                  key={grp.id}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-slate-900 truncate">
                      {grp.nama_group}
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 tabular-nums truncate">
                      {(grp.schedule_windows || [])
                        .map((w) => formatScheduleWindowSummary(w))
                        .join(' | ')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Aturan:{' '}
                      {evalResult.rule === 'auto_pause'
                        ? 'Pause Otomatis'
                        : 'Label Luar Jadwal'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border shrink-0 ${
                      evalResult.isWithinSchedule
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {evalResult.statusLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Historical Filter Strip */}
        {mode === 'history' && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Karyawan dalam Group
                </label>
                <select
                  value={historyEmployeeId}
                  onChange={(e) => {
                    setHistoryEmployeeId(e.target.value);
                    setHighlightedWaypointId(null);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  {groupMembers.map((emp) => (
                    <option key={emp.id_karyawan} value={emp.id_karyawan}>
                      {emp.nama} ({emp.id_karyawan})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Tanggal Jejak
                </label>
                <input
                  type="date"
                  value={historyDate}
                  onChange={(e) => {
                    setHistoryDate(e.target.value);
                    setHighlightedWaypointId(null);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Sumber Tracking
                </label>
                <select
                  value={historySource}
                  onChange={(e) =>
                    setHistorySource(e.target.value as 'Semua' | GpsTrackSource)
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="Semua">Semua Sesi (Reguler & Event)</option>
                  <option value="attendance">Absensi Reguler</option>
                  <option value="event">Kehadiran Event</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 mr-1">Tanggal Cepat:</span>
              {availableDatesForHistoryEmployee.slice(0, 4).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setHistoryDate(d);
                    setHighlightedWaypointId(null);
                  }}
                  className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors ${
                    historyDate === d
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {d === todayKey
                    ? 'Hari Ini'
                    : d === yesterdayKey
                      ? 'Kemarin'
                      : formatTanggalID(d)}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* Snapshot Waktu Filter & Time Slider Strip */}
        {mode === 'snapshot' && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Pilih Group
                </label>
                <select
                  value={
                    selectedGroupIds.length === accessibleGroups.length &&
                    accessibleGroups.length > 1
                      ? '__ALL__'
                      : selectedGroupIds[0] || accessibleGroups[0]?.id || ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__ALL__') {
                      setSelectedGroupIds(accessibleGroups.map((g) => g.id));
                    } else if (val) {
                      setSelectedGroupIds([val]);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  {accessibleGroups.length > 1 && (
                    <option value="__ALL__">
                      Semua Group ({accessibleGroups.length})
                    </option>
                  )}
                  {accessibleGroups.map((grp) => (
                    <option key={grp.id} value={grp.id}>
                      {grp.nama_group} ({grp.member_ids.length} anggota)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Tanggal Snapshot
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={snapshotDate}
                    onChange={(e) => setSnapshotDate(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setSnapshotDate(todayKey)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      snapshotDate === todayKey
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnapshotDate(yesterdayKey)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      snapshotDate === yesterdayKey
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Kemarin
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Jam Target (HH:mm)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftSnapshotTime(-15)}
                    className="inline-flex items-center gap-0.5 px-2.5 py-2 text-xs font-mono font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                    title="Mundurkan 15 menit"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>-15m</span>
                  </button>
                  <input
                    type="time"
                    value={snapshotTime}
                    onChange={(e) => {
                      if (e.target.value) setSnapshotTime(e.target.value);
                    }}
                    className="flex-1 min-w-0 px-2.5 py-2 text-sm font-mono font-semibold text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => shiftSnapshotTime(15)}
                    className="inline-flex items-center gap-0.5 px-2.5 py-2 text-xs font-mono font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                    title="Majukan 15 menit"
                  >
                    <span>+15m</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end h-[38px]">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 w-full justify-center">
                  <input
                    type="checkbox"
                    checked={showSnapshotPriorTrail}
                    onChange={(e) =>
                      setShowSnapshotPriorTrail(e.target.checked)
                    }
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Tampilkan Jejak 30 Menit Sebelumnya</span>
                </label>
              </div>
            </div>

            {/* Interactive Time Slider */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-700">
                    Geser Waktu Snapshot:
                  </span>
                  <span className="font-mono font-bold text-sm text-blue-700 bg-white border border-blue-200 px-2 py-0.5 rounded tabular-nums">
                    {snapshotTime}
                  </span>
                  <span className="text-slate-500">
                    ({formatTanggalID(snapshotDate)})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {snapshotQuickTimes.map((quickHHMM) => (
                    <button
                      key={quickHHMM}
                      type="button"
                      onClick={() => setSnapshotTime(quickHHMM)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                        snapshotTime === quickHHMM
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {quickHHMM}
                    </button>
                  ))}
                  <span className="text-[11px] text-slate-500 ml-1">
                    Batas GPS: maks. 30 mnt sebelum jam target
                  </span>
                </div>
              </div>

              <input
                type="range"
                aria-label="Time slider snapshot kehadiran GPS"
                min={snapshotSliderBounds.min}
                max={snapshotSliderBounds.max}
                step={15}
                value={Math.max(
                  snapshotSliderBounds.min,
                  Math.min(snapshotSliderBounds.max, snapshotTimeMinutes)
                )}
                onChange={(e) =>
                  setSnapshotTime(minutesToHHMM(Number(e.target.value)))
                }
                className="w-full accent-blue-600 cursor-pointer"
              />

              <div className="flex items-center justify-between gap-1 text-[11px] font-mono text-slate-500 tabular-nums overflow-x-auto">
                {[
                  snapshotSliderBounds.min,
                  Math.round(
                    (snapshotSliderBounds.min * 3 + snapshotSliderBounds.max) /
                      4 /
                      15
                  ) * 15,
                  Math.round(
                    (snapshotSliderBounds.min + snapshotSliderBounds.max) /
                      2 /
                      15
                  ) * 15,
                  Math.round(
                    (snapshotSliderBounds.min + snapshotSliderBounds.max * 3) /
                      4 /
                      15
                  ) * 15,
                  snapshotSliderBounds.max,
                ].map((tickMin, i) => {
                  const label = minutesToHHMM(tickMin);
                  const active = snapshotTime === label;
                  return (
                    <button
                      key={`${tickMin}-${i}`}
                      type="button"
                      onClick={() => setSnapshotTime(label)}
                      className={`px-1.5 py-0.5 rounded transition-colors ${
                        active
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'hover:bg-slate-200 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        </section>
      )}

      {/* Main Wallboard Grid: Large Map + Side Panel (or Map-Only Full Viewport) */}
      <div
        className={
          isMapOnly
            ? 'relative flex-1 w-full h-full min-h-0'
            : `grid grid-cols-1 lg:grid-cols-12 gap-4 ${
                isFullscreen ? 'flex-1 min-h-0' : ''
              }`
        }
      >
        {/* Map Viewport */}
        <div
          className={
            isMapOnly
              ? 'relative w-full h-full flex-1 bg-slate-900 overflow-hidden flex flex-col'
              : `lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[480px] ${
                  isFullscreen ? 'h-full flex-1' : 'h-[65vh] lg:min-h-[540px]'
                }`
          }
        >
          <InteractiveGpsMap
            locations={data.locations}
            events={data.events}
            markers={mode === 'snapshot' ? snapshotMarkers : visibleMarkers}
            historyTrail={historyTrail}
            snapshotPriorTrails={
              mode === 'snapshot' ? snapshotPriorTrails : []
            }
            selectedEmployeeId={selectedEmployeeId}
            highlightedWaypointId={highlightedWaypointId}
            focusTarget={focusTarget}
            onSelectMarker={(empId) =>
              mode === 'snapshot'
                ? handleFocusSnapshotMember(empId)
                : handleFocusMember(empId)
            }
            onSelectWaypoint={handleFocusWaypoint}
            mode={mode}
            isFullscreen={isFullscreen || isMapOnly}
            isMapOnly={isMapOnly}
            className={isMapOnly ? 'w-full h-full rounded-none' : ''}
          />

          {/* Floating Map-Only HUD Controls */}
          {isMapOnly && (
            <div className="absolute top-3 left-3 right-3 z-[500] pointer-events-none flex flex-col gap-2">
              {/* Primary Translucent Floating HUD */}
              <div className="pointer-events-auto bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-xl shadow-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  {/* Live Summary Readout */}
                  <div className="flex items-center gap-2 pr-2 border-r border-slate-200">
                    <span className="w-2 h-2 rounded-sm bg-emerald-600 shrink-0" />
                    <div className="text-xs leading-tight">
                      <span className="font-semibold text-slate-900">
                        {mode === 'realtime'
                          ? 'Live GPS'
                          : mode === 'history'
                            ? 'Historis'
                            : 'Snapshot'}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-600 tabular-nums">
                        {mode === 'realtime'
                          ? `${onlineCount} Online · ${visibleMarkers.length} Titik`
                          : mode === 'history'
                            ? `${historyTrail.length} titik · ${formatDistanceMeters(totalTrailDistanceMeters)}`
                            : `${snapshotDetectedCount}/${totalSnapshotMembers} Hadir+GPS`}
                      </span>
                    </div>
                  </div>

                  {/* Group Selector (Respects accessibleGroups for gps_admin) */}
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <select
                      aria-label="Pilih Tracking Group pada Layar Peta"
                      value={
                        selectedGroupIds.length === accessibleGroups.length &&
                        accessibleGroups.length > 1
                          ? '__ALL__'
                          : selectedGroupIds[0] || accessibleGroups[0]?.id || ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__ALL__') {
                          setSelectedGroupIds(
                            accessibleGroups.map((g) => g.id)
                          );
                        } else if (val) {
                          setSelectedGroupIds([val]);
                        }
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 max-w-[210px]"
                    >
                      {accessibleGroups.length > 1 && (
                        <option value="__ALL__">
                          Semua Group ({accessibleGroups.length})
                        </option>
                      )}
                      {accessibleGroups.map((grp) => (
                        <option key={grp.id} value={grp.id}>
                          {grp.nama_group} ({grp.member_ids.length})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Mode Switcher */}
                  <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMode('realtime')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        mode === 'realtime'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Radio className="w-3 h-3 text-emerald-600" />
                      <span>Real-Time</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('history')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        mode === 'history'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <History className="w-3 h-3 text-blue-600" />
                      <span>Historis</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('snapshot')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        mode === 'snapshot'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Clock className="w-3 h-3 text-violet-600" />
                      <span>Snapshot</span>
                    </button>
                  </div>
                </div>

                {/* Right Exit & Refresh Actions */}
                <div className="flex items-center gap-2">
                  {mode === 'realtime' && (
                    <button
                      type="button"
                      onClick={handleManualRefresh}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      title="Refresh posisi terbaru"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline font-mono tabular-nums">
                        {autoRefresh ? `${countdownSec}s` : 'Refresh'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsMapOnly(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shadow-xs"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Keluar Layar Peta</span>
                    <span className="hidden md:inline font-mono text-[10px] text-slate-300 ml-0.5">
                      (Esc)
                    </span>
                  </button>
                </div>
              </div>

              {/* Contextual Floating Sub-Bar: Real-Time Status Strip */}
              {mode === 'realtime' && (
                <div className="pointer-events-auto self-start bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-xl shadow-md px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                  {(
                    [
                      {
                        key: 'Semua',
                        label: `Semua (${realtimeMemberRows.length})`,
                      },
                      {
                        key: 'Online / Tracking',
                        label: `Online (${onlineCount})`,
                      },
                      {
                        key: 'Diam',
                        label: `Diam (${idleCount})`,
                      },
                      {
                        key: 'Di Luar Radius',
                        label: `Luar Radius (${outOfRadiusCount})`,
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setRealtimeStatusFilter(item.key)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap font-mono tabular-nums ${
                        realtimeStatusFilter === item.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  <span className="text-[11px] font-mono text-slate-500 pl-1 tabular-nums">
                    Update {lastRefreshedTime}
                  </span>
                </div>
              )}

              {/* Contextual Floating Sub-Bar: Historis Filter */}
              {mode === 'history' && (
                <div className="pointer-events-auto self-start bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-xl shadow-md px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                  <select
                    aria-label="Pilih karyawan untuk rute historis"
                    value={historyEmployeeId}
                    onChange={(e) => {
                      setHistoryEmployeeId(e.target.value);
                      setHighlightedWaypointId(null);
                    }}
                    className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800"
                  >
                    {groupMembers.map((emp) => (
                      <option key={emp.id_karyawan} value={emp.id_karyawan}>
                        {emp.nama} ({emp.id_karyawan})
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    aria-label="Tanggal jejak historis"
                    value={historyDate}
                    onChange={(e) => {
                      setHistoryDate(e.target.value);
                      setHighlightedWaypointId(null);
                    }}
                    className="px-2.5 py-1 text-xs font-mono border border-slate-200 rounded-lg bg-white text-slate-800"
                  />

                  <div className="inline-flex items-center gap-1">
                    {[todayKey, yesterdayKey].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setHistoryDate(d);
                          setHighlightedWaypointId(null);
                        }}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                          historyDate === d
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {d === todayKey ? 'Hari Ini' : 'Kemarin'}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Sumber tracking historis"
                    value={historySource}
                    onChange={(e) =>
                      setHistorySource(
                        e.target.value as 'Semua' | GpsTrackSource
                      )
                    }
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
                  >
                    <option value="Semua">Semua Sesi</option>
                    <option value="attendance">Reguler</option>
                    <option value="event">Event</option>
                  </select>
                </div>
              )}

              {/* Contextual Floating Sub-Bar: Snapshot Time & Slider */}
              {mode === 'snapshot' && (
                <div className="pointer-events-auto bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-xl shadow-md px-3 py-2 space-y-1.5 text-xs max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="date"
                        aria-label="Tanggal snapshot"
                        value={snapshotDate}
                        onChange={(e) => setSnapshotDate(e.target.value)}
                        className="px-2 py-1 text-xs font-mono border border-slate-200 rounded-lg bg-white text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => setSnapshotDate(todayKey)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md border ${
                          snapshotDate === todayKey
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Hari Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => setSnapshotDate(yesterdayKey)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md border ${
                          snapshotDate === yesterdayKey
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Kemarin
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => shiftSnapshotTime(-15)}
                        className="inline-flex items-center px-2 py-1 text-[11px] font-mono font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        <ChevronLeft className="w-3 h-3" />
                        <span>15m</span>
                      </button>
                      <input
                        type="time"
                        aria-label="Jam target snapshot"
                        value={snapshotTime}
                        onChange={(e) => {
                          if (e.target.value) setSnapshotTime(e.target.value);
                        }}
                        className="px-2 py-1 text-xs font-mono font-semibold border border-slate-200 rounded-lg bg-white text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => shiftSnapshotTime(15)}
                        className="inline-flex items-center px-2 py-1 text-[11px] font-mono font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        <span>15m</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-1">
                      {snapshotQuickTimes.map((quickHHMM) => (
                        <button
                          key={quickHHMM}
                          type="button"
                          onClick={() => setSnapshotTime(quickHHMM)}
                          className={`px-2 py-1 text-[11px] font-mono rounded-md border ${
                            snapshotTime === quickHHMM
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {quickHHMM}
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer ml-auto">
                      <input
                        type="checkbox"
                        checked={showSnapshotPriorTrail}
                        onChange={(e) =>
                          setShowSnapshotPriorTrail(e.target.checked)
                        }
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                      />
                      <span>Jejak 30m</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-xs text-blue-700 tabular-nums shrink-0">
                      {snapshotTime}
                    </span>
                    <input
                      type="range"
                      aria-label="Time slider snapshot pada layar peta"
                      min={snapshotSliderBounds.min}
                      max={snapshotSliderBounds.max}
                      step={15}
                      value={Math.max(
                        snapshotSliderBounds.min,
                        Math.min(snapshotSliderBounds.max, snapshotTimeMinutes)
                      )}
                      onChange={(e) =>
                        setSnapshotTime(minutesToHHMM(Number(e.target.value)))
                      }
                      className="flex-1 accent-blue-600 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side Panel */}
        {!isMapOnly && (
          <aside
            className={`lg:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden ${
              isFullscreen
                ? 'h-full max-h-full'
                : 'min-h-[480px] lg:h-[65vh] lg:min-h-[540px]'
            }`}
          >
          {mode === 'realtime' ? (
            <>
              {/* Real-Time Summary Header */}
              <div className="p-4 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                    Anggota Group ({groupMembers.length})
                  </h2>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {onlineCount} aktif tracking
                  </span>
                </div>

                {/* Clickable status filter matrix */}
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <button
                    type="button"
                    onClick={() => setRealtimeStatusFilter('Semua')}
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      realtimeStatusFilter === 'Semua'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-sm tabular-nums">
                      {groupMembers.length}
                    </div>
                    <div className="text-[11px]">Semua</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRealtimeStatusFilter('Online / Tracking')
                    }
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      realtimeStatusFilter === 'Online / Tracking'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-sm tabular-nums">
                      {onlineCount}
                    </div>
                    <div className="text-[11px]">Online</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRealtimeStatusFilter('Diam')}
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      realtimeStatusFilter === 'Diam'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-sm tabular-nums">
                      {idleCount}
                    </div>
                    <div className="text-[11px]">Diam</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRealtimeStatusFilter(
                        outOfRadiusCount > 0 ? 'Di Luar Radius' : 'Offline'
                      )
                    }
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      realtimeStatusFilter === 'Di Luar Radius' ||
                      realtimeStatusFilter === 'Offline'
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-sm tabular-nums">
                      {outOfRadiusCount > 0 ? outOfRadiusCount : offlineCount}
                    </div>
                    <div className="text-[11px]">
                      {outOfRadiusCount > 0 ? 'Luar Rad' : 'Offline'}
                    </div>
                  </button>
                </div>
              </div>

              {/* Member List */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
                {filteredRealtimeRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Tidak ada anggota yang cocok dengan filter status.
                  </div>
                ) : (
                  filteredRealtimeRows.map((row) => {
                    const isSelected =
                      selectedEmployeeId === row.employee.id_karyawan;
                    const statusLabel = !row.isGpsTracked
                      ? 'Tidak Dilacak'
                      : row.isPausedBySchedule
                        ? 'Dijeda (Jadwal)'
                        : row.status;
                    const statusBadgeTone = !row.isGpsTracked
                      ? 'text-slate-500 bg-slate-50 border-slate-200'
                      : row.isPausedBySchedule
                        ? 'text-amber-800 bg-amber-50 border-amber-200'
                        : row.status === 'Online / Tracking'
                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          : row.status === 'Diam'
                            ? 'text-amber-800 bg-amber-50 border-amber-200'
                            : 'text-slate-600 bg-slate-100 border-slate-200';

                    return (
                      <div
                        key={row.employee.id_karyawan}
                        onClick={() => {
                          if (row.isGpsTracked) {
                            handleFocusMember(row.employee.id_karyawan);
                          }
                        }}
                        className={`p-3.5 transition-colors ${
                          row.isGpsTracked ? 'cursor-pointer' : 'opacity-75'
                        } ${
                          isSelected
                            ? 'bg-blue-50/70'
                            : row.isGpsTracked
                              ? 'hover:bg-slate-50'
                              : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 truncate">
                              {row.employee.nama}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {row.employee.jabatan} · {row.employee.departemen}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded border shrink-0 ${statusBadgeTone}`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        {row.isPausedBySchedule && row.scheduleEval && (
                          <div className="mt-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                            {row.scheduleEval.message}
                          </div>
                        )}

                        {!row.isGpsTracked ? (
                          <div className="mt-2 text-xs text-slate-400">
                            Pelacakan GPS tidak diaktifkan untuk karyawan ini.
                          </div>
                        ) : row.latestTrack ? (
                          <div className="mt-2 space-y-1 text-xs">
                            <div className="flex items-center justify-between text-slate-600">
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Clock className="w-3 h-3 text-slate-400" />
                                {row.latestTrack.tanggal === todayKey
                                  ? `Hari ini ${row.latestTrack.waktu}`
                                  : `${formatTanggalID(row.latestTrack.tanggal)} ${row.latestTrack.waktu}`}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                ±{row.latestTrack.accuracy}m
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-700 truncate">
                                {row.locationLabel} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {formatDistanceMeters(row.distanceM)}
                                </span>
                              </span>
                              {row.radiusStatus && (
                                <StatusIndicator
                                  label={row.radiusStatus}
                                  tone={getRadiusStatusTone(row.radiusStatus)}
                                  icon="map"
                                />
                              )}
                            </div>

                            {(row.latestTrack.out_of_schedule ||
                              row.latestTrack.schedule_label === 'Di Luar Jadwal' ||
                              row.scheduleEval?.status === 'active_out_of_schedule') && (
                              <div className="text-[11px] font-medium text-amber-700">
                                Label Waktu: Di Luar Jadwal
                              </div>
                            )}

                            <div className="flex items-center justify-between pt-0.5">
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {row.latestTrack.latitude.toFixed(5)},{' '}
                                {row.latestTrack.longitude.toFixed(5)}
                              </span>
                              <a
                                href={`https://www.google.com/maps?q=${row.latestTrack.latitude},${row.latestTrack.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                              >
                                <span>Maps</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 text-xs text-slate-400">
                            Belum ada titik GPS yang dikirim.
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : mode === 'history' ? (
            /* Historical Trail Panel */
            <>
              <div className="p-4 border-b border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-1.5">
                    <Route className="w-4 h-4 text-blue-600" />
                    <span>Log Jejak Pergerakan</span>
                  </h2>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {historyTrail.length} titik
                  </span>
                </div>

                {historyTrail.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div>
                      <div className="text-slate-500">Rentang Waktu</div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {historyTrail[0].waktu.slice(0, 5)} –{' '}
                        {historyTrail[historyTrail.length - 1].waktu.slice(0, 5)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Jarak Tempuh Rute</div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {formatDistanceMeters(totalTrailDistanceMeters)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
                {historyTrail.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-medium text-slate-700">
                      Tidak ada jejak GPS untuk filter ini
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Coba pilih karyawan atau tanggal lain pada filter di atas (misal: Kemarin untuk Dimas Pratama).
                    </p>
                  </div>
                ) : (
                  historyTrail.map((pt, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === historyTrail.length - 1;
                    const isHighlighted = pt.id === highlightedWaypointId;
                    const ev = pt.event_id
                      ? data.events.find((e) => e.id === pt.event_id)
                      : undefined;

                    return (
                      <div
                        key={pt.id}
                        onClick={() => handleFocusWaypoint(pt)}
                        className={`p-3.5 cursor-pointer transition-colors flex items-start gap-3 ${
                          isHighlighted
                            ? 'bg-blue-50/80'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-full text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                            isFirst
                              ? 'bg-emerald-600'
                              : isLast
                                ? 'bg-red-600'
                                : 'bg-blue-600'
                          }`}
                        >
                          {idx + 1}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                              {pt.waktu}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              {pt.source === 'event'
                                ? ev?.nama_event || 'Event'
                                : 'Absensi Reguler'}
                              {(pt.out_of_schedule ||
                                pt.schedule_label === 'Di Luar Jadwal') && (
                                <span className="text-amber-700 font-semibold">
                                  {' '}
                                  · Di Luar Jadwal
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-slate-600 tabular-nums flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              ±{pt.accuracy}m
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">
                              {isFirst
                                ? 'Titik awal perjalanan'
                                : isLast
                                  ? 'Titik akhir tercatat'
                                  : 'Titik lintasan GPS'}
                            </span>
                            <a
                              href={`https://www.google.com/maps?q=${pt.latitude},${pt.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium"
                            >
                              <span>Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* Snapshot Waktu Summary & Member Side Panel */
            <>
              <div className="p-4 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                      Ringkasan Pukul{' '}
                      <span className="font-mono tabular-nums">
                        {snapshotTime}
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {formatTanggalID(snapshotDate)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportSnapshotCSV}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>

                {/* 4 Clickable Snapshot Stat Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5 text-left">
                  <button
                    type="button"
                    onClick={() => setSnapshotStatusFilter('Semua')}
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      snapshotStatusFilter === 'Semua'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-base tabular-nums">
                      {totalSnapshotMembers}
                    </div>
                    <div className="text-[11px] truncate">
                      Total Anggota Group
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSnapshotStatusFilter('Hadir & Terdeteksi GPS')
                    }
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      snapshotStatusFilter === 'Hadir & Terdeteksi GPS'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-base tabular-nums">
                      {snapshotDetectedCount}
                    </div>
                    <div className="text-[11px] truncate">Hadir &amp; Terlacak</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSnapshotStatusFilter('Hadir (GPS Tidak Aktif / Tertunda)')
                    }
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      snapshotStatusFilter ===
                      'Hadir (GPS Tidak Aktif / Tertunda)'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-base tabular-nums">
                      {snapshotNoGpsCount}
                    </div>
                    <div className="text-[11px] truncate">Hadir Tanpa GPS</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSnapshotStatusFilter('Tidak Hadir pada Jam Ini')
                    }
                    className={`p-2 rounded-lg border text-xs transition-colors ${
                      snapshotStatusFilter === 'Tidak Hadir pada Jam Ini'
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-mono font-bold text-base tabular-nums">
                      {snapshotAbsentCount}
                    </div>
                    <div className="text-[11px] truncate">Tidak Hadir</div>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
                {filteredSnapshotResults.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Tidak ada anggota group untuk filter status ini.
                  </div>
                ) : (
                  filteredSnapshotResults.map((row) => {
                    const isSelected =
                      selectedEmployeeId === row.employee.id_karyawan;
                    const hasMapPin =
                      row.status === 'Hadir & Terdeteksi GPS' &&
                      Boolean(row.matchedTrack);
                    const statusBadgeClass =
                      row.status === 'Hadir & Terdeteksi GPS'
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : row.status === 'Hadir (GPS Tidak Aktif / Tertunda)'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-slate-600 bg-slate-100 border-slate-200';

                    return (
                      <div
                        key={row.employee.id_karyawan}
                        onClick={() => {
                          if (hasMapPin) {
                            handleFocusSnapshotMember(row.employee.id_karyawan);
                          }
                        }}
                        className={`p-3.5 transition-colors ${
                          hasMapPin ? 'cursor-pointer' : 'opacity-85'
                        } ${
                          isSelected
                            ? 'bg-blue-50/70'
                            : hasMapPin
                              ? 'hover:bg-slate-50'
                              : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex items-start gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                              style={{
                                backgroundColor: hasMapPin
                                  ? row.markerColor
                                  : '#cbd5e1',
                              }}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-slate-900 truncate">
                                {row.employee.nama}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {row.employee.jabatan} · {row.employee.departemen}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded border shrink-0 ${statusBadgeClass}`}
                          >
                            {row.status === 'Hadir & Terdeteksi GPS'
                              ? 'Hadir + GPS'
                              : row.status ===
                                  'Hadir (GPS Tidak Aktif / Tertunda)'
                                ? 'Hadir (No GPS)'
                                : 'Tidak Hadir'}
                          </span>
                        </div>

                        <div className="mt-1.5 text-[11px] text-slate-600">
                          {row.statusReason}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="font-mono tabular-nums">
                            Masuk: {row.checkInTime || '-'}
                            {row.checkOutTime ? ` · Pulang: ${row.checkOutTime}` : ''}
                          </span>
                          {row.matchedTrack && (
                            <a
                              href={`https://www.google.com/maps?q=${row.matchedTrack.latitude},${row.matchedTrack.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium"
                            >
                              <span>Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
          </aside>
        )}
      </div>

      {/* Full Snapshot Detail Table below Map Grid */}
      {!isMapOnly && mode === 'snapshot' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Daftar Lengkap Anggota Group — Snapshot Pukul{' '}
                <span className="font-mono tabular-nums">{snapshotTime}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menampilkan {filteredSnapshotResults.length} dari{' '}
                {totalSnapshotMembers} anggota pada{' '}
                {formatTanggalID(snapshotDate)}
                {snapshotStatusFilter !== 'Semua' &&
                  ` · Filter: ${snapshotStatusFilter}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {snapshotStatusFilter !== 'Semua' && (
                <button
                  type="button"
                  onClick={() => setSnapshotStatusFilter('Semua')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Reset Filter
                </button>
              )}
              <button
                type="button"
                onClick={handleExportSnapshotCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV Snapshot Waktu</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Status pada Jam Target</th>
                  <th className="py-3 px-4">Sesi &amp; Jam Absen</th>
                  <th className="py-3 px-4">Titik GPS Terakhir</th>
                  <th className="py-3 px-4">Lokasi &amp; Radius</th>
                  <th className="py-3 px-4 text-right">Koordinat &amp; Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSnapshotResults.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-slate-500"
                    >
                      Tidak ada anggota group yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredSnapshotResults.map((row) => {
                    const hasMapPin =
                      row.status === 'Hadir & Terdeteksi GPS' &&
                      Boolean(row.matchedTrack);
                    const trackPoint =
                      row.matchedTrack || row.lastTrackBeforeTarget;
                    const statusTone =
                      row.status === 'Hadir & Terdeteksi GPS'
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : row.status === 'Hadir (GPS Tidak Aktif / Tertunda)'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-slate-600 bg-slate-100 border-slate-200';

                    return (
                      <tr
                        key={row.employee.id_karyawan}
                        className={
                          selectedEmployeeId === row.employee.id_karyawan
                            ? 'bg-blue-50/60'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: hasMapPin
                                  ? row.markerColor
                                  : '#cbd5e1',
                              }}
                            />
                            <div>
                              <div className="font-semibold text-slate-900">
                                {row.employee.nama}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                <span className="font-mono">
                                  {row.employee.id_karyawan}
                                </span>{' '}
                                · {row.employee.jabatan}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 max-w-[260px]">
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${statusTone}`}
                          >
                            {row.status}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {row.statusReason}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-slate-800 font-medium">
                            {row.sessionSourceLabel}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                            Masuk: {row.checkInTime || '-'}
                            {row.checkOutTime
                              ? ` · Pulang: ${row.checkOutTime}`
                              : ''}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          {trackPoint ? (
                            <div>
                              <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                {trackPoint.waktu}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {row.gpsAgeMinutes === 0
                                  ? 'Tepat pada jam target'
                                  : `${row.gpsAgeMinutes} mnt sebelum target`}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Belum ada</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="text-slate-800 font-medium">
                            {row.locationLabel}
                          </div>
                          {row.radiusStatus && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <StatusIndicator
                                label={row.radiusStatus}
                                tone={getRadiusStatusTone(row.radiusStatus)}
                                icon="map"
                              />
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                ({formatDistanceMeters(row.distanceM)})
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {trackPoint ? (
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                                {trackPoint.latitude.toFixed(5)},{' '}
                                {trackPoint.longitude.toFixed(5)}
                              </span>
                              <div className="inline-flex items-center gap-2">
                                {hasMapPin && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleFocusSnapshotMember(
                                        row.employee.id_karyawan
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                                  >
                                    <Crosshair className="w-3 h-3" />
                                    <span>Fokus Peta</span>
                                  </button>
                                )}
                                <a
                                  href={`https://www.google.com/maps?q=${trackPoint.latitude},${trackPoint.longitude}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                                >
                                  <span>Maps</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
