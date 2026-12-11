import {
  AdminUser,
  AttendanceStatusSummary,
  CompanyEvent,
  DayKey,
  DaySchedule,
  Employee,
  EmployeeSchedule,
  EventAttendanceRecord,
  EventTimeStatus,
  FieldReport,
  GpsTrackPoint,
  GpsTrackSource,
  LocationPoint,
  OutOfScheduleRule,
  RadiusStatus,
  RegularAttendanceRecord,
  RoleType,
  ShiftDefinition,
  TimeStatus,
  TrackingGroup,
  TrackingGroupScheduleWindow,
  WorkType,
} from '../types/attendance';

/**
 * Rumus Haversine untuk menghitung jarak dua titik koordinat GPS dalam satuan meter.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Radius bumi dalam meter
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface NearestLocationResult {
  location: LocationPoint;
  distance_m: number;
  radius_status: RadiusStatus;
}

/**
 * Mengevaluasi seluruh lokasi yang diizinkan untuk karyawan beserta jarak & status radiusnya.
 * Lokasi yang berada dalam radius diprioritaskan paling atas, lalu diurutkan jarak terpendek.
 */
export function evaluateAllowedLocations(
  lat: number,
  lng: number,
  allowedLocationIds: string[],
  allLocations: LocationPoint[]
): NearestLocationResult[] {
  const candidates = allLocations.filter((loc) =>
    allowedLocationIds.includes(loc.id)
  );
  if (candidates.length === 0) return [];

  const evaluated = candidates.map((loc) => {
    const distance_m = calculateHaversineDistanceMeters(
      lat,
      lng,
      loc.latitude,
      loc.longitude
    );
    const radius_status: RadiusStatus =
      distance_m <= loc.radius_meter ? 'Dalam Radius' : 'Di Luar Radius';
    return {
      location: loc,
      distance_m,
      radius_status,
    };
  });

  evaluated.sort((a, b) => {
    const aIn = a.radius_status === 'Dalam Radius' ? 0 : 1;
    const bIn = b.radius_status === 'Dalam Radius' ? 0 : 1;
    if (aIn !== bIn) return aIn - bIn;
    return a.distance_m - b.distance_m;
  });
  return evaluated;
}

/**
 * Mencari lokasi terdekat dari daftar lokasi yang diizinkan untuk karyawan.
 * Jika suatu lokasi berada dalam radius, lokasi dalam radius terdekat diprioritaskan;
 * jika semua di luar radius, pilih jarak terpendek.
 */
export function findNearestAllowedLocation(
  lat: number,
  lng: number,
  allowedLocationIds: string[],
  allLocations: LocationPoint[]
): NearestLocationResult | null {
  const evaluated = evaluateAllowedLocations(
    lat,
    lng,
    allowedLocationIds,
    allLocations
  );
  return evaluated[0] || null;
}

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((val) => parseInt(val, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 8 * 60;
  return h * 60 + m;
}

/**
 * Evaluasi status waktu Check-In reguler berdasarkan jadwal masuk & toleransi level.
 * Mendukung perhitungan lintas hari (misal shift malam 23:00 dengan check-in 22:50 atau 00:10).
 */
export function evaluateCheckInTimeStatus(
  checkInDate: Date,
  scheduledStartHHMM: string,
  toleransiMenit: number
): TimeStatus {
  const actualMinutes = checkInDate.getHours() * 60 + checkInDate.getMinutes();
  const scheduledMinutes = parseHHMMToMinutes(scheduledStartHHMM);

  let diffMinutes = actualMinutes - scheduledMinutes;
  if (diffMinutes < -720) diffMinutes += 1440;
  if (diffMinutes > 720) diffMinutes -= 1440;

  if (diffMinutes <= 0) {
    return 'Tepat Waktu';
  }
  if (diffMinutes <= toleransiMenit) {
    return 'Terlambat (Dalam Toleransi)';
  }
  return 'Terlambat (Melewati Toleransi)';
}

/**
 * Evaluasi status waktu kehadiran event berdasarkan jam_mulai + toleransi_menit event.
 */
export function evaluateEventTimeStatus(
  checkInDate: Date,
  eventStartHHMM: string,
  toleransiMenit: number
): EventTimeStatus {
  const actualMinutes = checkInDate.getHours() * 60 + checkInDate.getMinutes();
  const scheduledMinutes = parseHHMMToMinutes(eventStartHHMM);

  if (actualMinutes <= scheduledMinutes + toleransiMenit) {
    return 'Hadir Tepat Waktu';
  }
  return 'Hadir Terlambat';
}

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getOffsetDateKey(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return getTodayDateKey(d);
}

export function getDayKeyFromDate(date = new Date()): DayKey {
  const dayIndex = date.getDay(); // 0=Minggu, 1=Senin...
  const map: Record<number, DayKey> = {
    0: 'minggu',
    1: 'senin',
    2: 'selasa',
    3: 'rabu',
    4: 'kamis',
    5: 'jumat',
    6: 'sabtu',
  };
  return map[dayIndex];
}

export const DAY_LABELS: Record<DayKey, string> = {
  senin: 'Senin',
  selasa: 'Selasa',
  rabu: 'Rabu',
  kamis: 'Kamis',
  jumat: 'Jumat',
  sabtu: 'Sabtu',
  minggu: 'Minggu',
};

export const ALL_DAYS: DayKey[] = [
  'senin',
  'selasa',
  'rabu',
  'kamis',
  'jumat',
  'sabtu',
  'minggu',
];

export function getEffectiveScheduleForDate(
  schedule: EmployeeSchedule | undefined,
  date = new Date()
): {
  aktif: boolean;
  jam_masuk: string;
  jam_pulang: string;
} {
  if (!schedule) {
    return { aktif: true, jam_masuk: '08:00', jam_pulang: '17:00' };
  }
  if (schedule.tipe === 'shift') {
    return {
      aktif: true,
      jam_masuk: schedule.jam_masuk_default,
      jam_pulang: schedule.jam_pulang_default,
    };
  }
  const dayKey = getDayKeyFromDate(date);
  const perDay = schedule.per_hari[dayKey];
  if (!perDay) {
    return {
      aktif: true,
      jam_masuk: schedule.jam_masuk_default,
      jam_pulang: schedule.jam_pulang_default,
    };
  }
  return perDay;
}

export function formatTimeHHMMSS(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatTanggalID(yyyyMmDd: string): string {
  if (!yyyyMmDd) return '-';
  const parts = yyyyMmDd.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return yyyyMmDd;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDistanceMeters(meters: number | undefined): string {
  if (meters === undefined || meters === null) return '-';
  if (meters >= 1000) {
    return `${meters.toLocaleString('id-ID')} m (${(meters / 1000).toFixed(2)} km)`;
  }
  return `${meters.toLocaleString('id-ID')} m`;
}

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | undefined | null)[][]
): void {
  const escapeCell = (value: string | number | undefined | null) => {
    const str = value === undefined || value === null ? '' : String(value);
    const sanitized = str.replace(/"/g, '""');
    return `"${sanitized}"`;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Mengembalikan daftar group tracking GPS yang boleh dipantau oleh user saat ini.
 */
export function getAccessibleTrackingGroups(
  user: Employee | null,
  activeRole: RoleType | null,
  groups: TrackingGroup[],
  admin?: AdminUser | null
): TrackingGroup[] {
  if ((!user && !admin) || !activeRole) return [];
  if (
    activeRole === 'gps_admin' ||
    admin?.role === 'gps_admin' ||
    user?.base_role === 'gps_admin'
  ) {
    const assignedIds = admin
      ? Array.isArray(admin.monitored_group_ids)
        ? admin.monitored_group_ids
        : []
      : user && Array.isArray(user.monitored_group_ids)
        ? user.monitored_group_ids
        : [];
    return groups.filter((g) => assignedIds.includes(g.id));
  }
  if (
    activeRole === 'admin' ||
    admin?.role === 'admin' ||
    user?.base_role === 'admin'
  ) {
    return groups;
  }
  if (!user) return [];
  const monitoredIds = Array.isArray(user.monitored_group_ids)
    ? user.monitored_group_ids
    : [];
  if (activeRole === 'admin_event') {
    return groups.filter(
      (g) => g.tipe_konteks === 'event' || monitoredIds.includes(g.id)
    );
  }
  return groups.filter((g) => monitoredIds.includes(g.id));
}

export const DEFAULT_TRACKING_SCHEDULE_WINDOW: TrackingGroupScheduleWindow = {
  mode: 'days',
  active_days: ['senin', 'selasa', 'rabu', 'kamis', 'jumat'],
  start_time: '08:00',
  end_time: '17:00',
  out_of_schedule_rule: 'auto_pause',
};

export function createStandardDaySchedule(
  jamMasuk = '08:00',
  jamPulang = '17:00',
  includeWeekend = false
): Record<DayKey, DaySchedule> {
  return {
    senin: { aktif: true, jam_masuk: jamMasuk, jam_pulang: jamPulang },
    selasa: { aktif: true, jam_masuk: jamMasuk, jam_pulang: jamPulang },
    rabu: { aktif: true, jam_masuk: jamMasuk, jam_pulang: jamPulang },
    kamis: { aktif: true, jam_masuk: jamMasuk, jam_pulang: jamPulang },
    jumat: { aktif: true, jam_masuk: jamMasuk, jam_pulang: jamPulang },
    sabtu: { aktif: includeWeekend, jam_masuk: jamMasuk, jam_pulang: '13:00' },
    minggu: { aktif: false, jam_masuk: jamMasuk, jam_pulang: jamPulang },
  };
}

export function isTimeHHMMWithinRange(
  hhmm: string,
  startHHMM: string,
  endHHMM: string
): boolean {
  const current = parseHHMMToMinutes(hhmm);
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (start <= end) {
    return current >= start && current <= end;
  }
  // Support lintas tengah malam (misal 22:00 - 06:00)
  return current >= start || current <= end;
}

export function formatScheduleWindowSummary(
  win: TrackingGroupScheduleWindow
): string {
  const range = `${win.start_time} - ${win.end_time}`;
  if (win.mode === 'specific_date') {
    const dateLabel = win.specific_date
      ? formatTanggalID(win.specific_date)
      : 'Tanggal Event';
    return `${dateLabel} · ${range}`;
  }
  const days = win.active_days || [];
  if (days.length === 7) return `Setiap Hari · ${range}`;
  if (days.length === 0) return `Tidak ada hari aktif · ${range}`;
  const shortDays = days.map((d) => DAY_LABELS[d].slice(0, 3)).join(', ');
  return `${shortDays} · ${range}`;
}

export interface GroupScheduleEvaluation {
  isWithinSchedule: boolean;
  statusLabel: 'Aktif Sesuai Jadwal' | 'Di Luar Jadwal';
  rule: OutOfScheduleRule;
  shouldAutoPause: boolean;
  scheduleSummary: string;
  timeRangeLabel: string;
  primaryWindow: TrackingGroupScheduleWindow;
}

export function evaluateTrackingGroupSchedule(
  group: TrackingGroup,
  referenceDate = new Date()
): GroupScheduleEvaluation {
  const windows =
    Array.isArray(group.schedule_windows) && group.schedule_windows.length > 0
      ? group.schedule_windows
      : [DEFAULT_TRACKING_SCHEDULE_WINDOW];

  const todayKey = getTodayDateKey(referenceDate);
  const dayKey = getDayKeyFromDate(referenceDate);
  const currentHHMM = `${String(referenceDate.getHours()).padStart(2, '0')}:${String(
    referenceDate.getMinutes()
  ).padStart(2, '0')}`;

  const matchingWindow = windows.find((win) => {
    const dayMatches =
      win.mode === 'specific_date'
        ? win.specific_date === todayKey
        : (win.active_days || []).includes(dayKey);
    if (!dayMatches) return false;
    return isTimeHHMMWithinRange(currentHHMM, win.start_time, win.end_time);
  });

  const primaryWindow = matchingWindow || windows[0];
  const isWithinSchedule = Boolean(matchingWindow);
  const rule = primaryWindow.out_of_schedule_rule || 'auto_pause';

  return {
    isWithinSchedule,
    statusLabel: isWithinSchedule ? 'Aktif Sesuai Jadwal' : 'Di Luar Jadwal',
    rule,
    shouldAutoPause: !isWithinSchedule && rule === 'auto_pause',
    scheduleSummary: formatScheduleWindowSummary(primaryWindow),
    timeRangeLabel: `${primaryWindow.start_time} - ${primaryWindow.end_time}`,
    primaryWindow,
  };
}

export interface EmployeeTrackingScheduleEvaluation {
  status:
    | 'active'
    | 'paused_out_of_schedule'
    | 'active_out_of_schedule'
    | 'no_group_schedule';
  isAllowedToSend: boolean;
  isOutOfSchedule: boolean;
  matchedGroup: TrackingGroup | null;
  timeRangeLabel: string;
  message: string;
}

export function evaluateEmployeeTrackingSchedule(
  employeeId: string,
  trackingGroups: TrackingGroup[],
  activeContext: { source: GpsTrackSource; eventId?: string } | null,
  referenceDate = new Date()
): EmployeeTrackingScheduleEvaluation {
  const memberGroups = trackingGroups.filter((g) =>
    g.member_ids.includes(employeeId)
  );
  if (memberGroups.length === 0) {
    return {
      status: 'no_group_schedule',
      isAllowedToSend: true,
      isOutOfSchedule: false,
      matchedGroup: null,
      timeRangeLabel: '-',
      message: 'Pelacakan GPS aktif mengikuti sesi kehadiran.',
    };
  }

  let applicableGroups = memberGroups;
  if (activeContext?.source === 'event' && activeContext.eventId) {
    const eventGroups = memberGroups.filter(
      (g) => g.tipe_konteks === 'event' && g.event_id === activeContext.eventId
    );
    if (eventGroups.length > 0) applicableGroups = eventGroups;
  } else if (activeContext?.source === 'attendance') {
    const attendanceGroups = memberGroups.filter(
      (g) => g.tipe_konteks === 'attendance'
    );
    if (attendanceGroups.length > 0) applicableGroups = attendanceGroups;
  }

  const evaluations = applicableGroups.map((group) => ({
    group,
    evalResult: evaluateTrackingGroupSchedule(group, referenceDate),
  }));

  const withinMatch = evaluations.find((item) => item.evalResult.isWithinSchedule);
  if (withinMatch) {
    return {
      status: 'active',
      isAllowedToSend: true,
      isOutOfSchedule: false,
      matchedGroup: withinMatch.group,
      timeRangeLabel: withinMatch.evalResult.timeRangeLabel,
      message: `Aktif sesuai jadwal group ${withinMatch.group.nama_group} (${withinMatch.evalResult.timeRangeLabel}).`,
    };
  }

  const allowWithLabelMatch = evaluations.find(
    (item) => item.evalResult.rule === 'allow_with_label'
  );
  if (allowWithLabelMatch) {
    return {
      status: 'active_out_of_schedule',
      isAllowedToSend: true,
      isOutOfSchedule: true,
      matchedGroup: allowWithLabelMatch.group,
      timeRangeLabel: allowWithLabelMatch.evalResult.timeRangeLabel,
      message: `Tetap aktif dengan label Di Luar Jadwal (${allowWithLabelMatch.group.nama_group}: ${allowWithLabelMatch.evalResult.timeRangeLabel}).`,
    };
  }

  const pausedFirst = evaluations[0];
  return {
    status: 'paused_out_of_schedule',
    isAllowedToSend: false,
    isOutOfSchedule: true,
    matchedGroup: pausedFirst.group,
    timeRangeLabel: pausedFirst.evalResult.timeRangeLabel,
    message: `GPS Group dijeda karena di luar jam jadwal ${pausedFirst.evalResult.timeRangeLabel} (${pausedFirst.group.nama_group}).`,
  };
}

export function parseHHMMSSToSeconds(hhmmss: string): number {
  const parts = hhmmss.split(':').map((v) => parseInt(v, 10));
  const h = Number.isNaN(parts[0]) ? 0 : parts[0];
  const m = Number.isNaN(parts[1]) ? 0 : parts[1];
  const s = Number.isNaN(parts[2]) ? 0 : parts[2];
  return h * 3600 + m * 60 + s;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export type SnapshotMemberStatus =
  | 'Hadir & Terdeteksi GPS'
  | 'Hadir (GPS Tidak Aktif / Tertunda)'
  | 'Tidak Hadir pada Jam Ini';

export const SNAPSHOT_MARKER_COLORS = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#ea580c',
  '#4f46e5',
];

export interface MemberSnapshotResult {
  employee: Employee;
  status: SnapshotMemberStatus;
  statusReason: string;
  sessionSourceLabel: string;
  checkInTime?: string;
  checkOutTime?: string;
  matchedTrack?: GpsTrackPoint;
  lastTrackBeforeTarget?: GpsTrackPoint;
  gpsAgeMinutes?: number;
  priorTrail30m: GpsTrackPoint[];
  distanceM?: number;
  radiusStatus?: RadiusStatus;
  locationLabel: string;
  markerColor: string;
}

export function evaluateGroupTimeSnapshot(params: {
  members: Employee[];
  dateKey: string;
  targetHHMM: string;
  regularAttendances: RegularAttendanceRecord[];
  eventAttendances: EventAttendanceRecord[];
  events: CompanyEvent[];
  gpsTracks: GpsTrackPoint[];
  locations: LocationPoint[];
  maxGpsAgeMinutes?: number;
}): MemberSnapshotResult[] {
  const {
    members,
    dateKey,
    targetHHMM,
    regularAttendances,
    eventAttendances,
    events,
    gpsTracks,
    locations,
    maxGpsAgeMinutes = 30,
  } = params;

  const targetMinutes = parseHHMMToMinutes(targetHHMM);
  const targetStartSec = targetMinutes * 60;
  const targetEndSec = targetStartSec + 59;
  const window30mStartSec = targetStartSec - maxGpsAgeMinutes * 60;

  return members.map((emp, idx) => {
    const markerColor =
      SNAPSHOT_MARKER_COLORS[idx % SNAPSHOT_MARKER_COLORS.length];

    const reg = regularAttendances.find(
      (r) => r.employee_id === emp.id_karyawan && r.tanggal === dateKey
    );
    const regCheckInSec = reg?.check_in_time
      ? parseHHMMSSToSeconds(reg.check_in_time)
      : null;
    const regCheckOutSec = reg?.check_out_time
      ? parseHHMMSSToSeconds(reg.check_out_time)
      : null;

    const isRegularActive =
      regCheckInSec !== null &&
      regCheckInSec <= targetEndSec &&
      (regCheckOutSec === null || regCheckOutSec >= targetStartSec);

    const dayEventLogs = eventAttendances.filter(
      (ea) => ea.employee_id === emp.id_karyawan && ea.tanggal === dateKey
    );

    const activeEventMatches = dayEventLogs
      .map((ea) => {
        const ev = events.find((e) => e.id === ea.event_id);
        return { ea, ev };
      })
      .filter(({ ea, ev }) => {
        const eaInSec = parseHHMMSSToSeconds(ea.check_in_time);
        const evEndSec = ev?.jam_selesai
          ? parseHHMMToMinutes(ev.jam_selesai) * 60 + 59
          : 23 * 3600 + 59 * 60 + 59;
        return eaInSec <= targetEndSec && targetStartSec <= evEndSec;
      });

    const isPresentAtTarget =
      isRegularActive || activeEventMatches.length > 0;

    const firstActiveEvent = activeEventMatches[0];
    const checkInTime = isRegularActive
      ? reg?.check_in_time
      : firstActiveEvent?.ea.check_in_time || reg?.check_in_time;
    const checkOutTime = reg?.check_out_time;

    const sessionSourceLabel =
      isRegularActive && firstActiveEvent
        ? `Reguler & Event (${firstActiveEvent.ev?.nama_event || 'Event'})`
        : firstActiveEvent
          ? `Event (${firstActiveEvent.ev?.nama_event || 'Event'})`
          : isRegularActive
            ? 'Absensi Reguler'
            : '-';

    if (!isPresentAtTarget) {
      let statusReason = 'Tidak ada absensi masuk pada tanggal ini';
      if (reg?.check_out_time && regCheckOutSec !== null && regCheckOutSec < targetStartSec) {
        statusReason = `Sudah absen pulang pukul ${reg.check_out_time}`;
      } else if (reg?.check_in_time && regCheckInSec !== null && regCheckInSec > targetEndSec) {
        statusReason = `Baru absen masuk pukul ${reg.check_in_time}`;
      } else if (dayEventLogs.length > 0) {
        statusReason = 'Di luar jam pelaksanaan event';
      }

      return {
        employee: emp,
        status: 'Tidak Hadir pada Jam Ini',
        statusReason,
        sessionSourceLabel: '-',
        checkInTime: reg?.check_in_time || dayEventLogs[0]?.check_in_time,
        checkOutTime: reg?.check_out_time,
        priorTrail30m: [],
        locationLabel: '-',
        markerColor,
      };
    }

    // Ambil titik GPS pada tanggal tersebut hingga jam target (<= targetEndSec)
    const dayTracksUpToTarget = gpsTracks
      .filter((t) => {
        if (t.employee_id !== emp.id_karyawan || t.tanggal !== dateKey) {
          return false;
        }
        return parseHHMMSSToSeconds(t.waktu) <= targetEndSec;
      })
      .sort((a, b) => a.waktu.localeCompare(b.waktu));

    const lastTrackBeforeTarget =
      dayTracksUpToTarget[dayTracksUpToTarget.length - 1];

    if (!lastTrackBeforeTarget) {
      return {
        employee: emp,
        status: 'Hadir (GPS Tidak Aktif / Tertunda)',
        statusReason: emp.is_gps_tracked
          ? 'Sudah absen, belum ada titik GPS tercatat hingga jam target'
          : 'Sudah absen (pelacakan GPS berkala nonaktif untuk akun ini)',
        sessionSourceLabel,
        checkInTime,
        checkOutTime,
        priorTrail30m: [],
        locationLabel: reg?.check_in_location_name || firstActiveEvent?.ev?.nama_lokasi_event || '-',
        markerColor,
      };
    }

    const lastTrackSec = parseHHMMSSToSeconds(lastTrackBeforeTarget.waktu);
    const gpsAgeMinutes =
      lastTrackSec >= targetStartSec
        ? 0
        : Math.max(0, Math.round((targetStartSec - lastTrackSec) / 60));

    // Evaluasi lokasi & status radius pada titik GPS tersebut
    let distanceM: number | undefined;
    let radiusStatus: RadiusStatus | undefined;
    let locationLabel = '-';

    if (lastTrackBeforeTarget.source === 'event' && lastTrackBeforeTarget.event_id) {
      const ev = events.find((e) => e.id === lastTrackBeforeTarget.event_id);
      if (ev) {
        distanceM = calculateHaversineDistanceMeters(
          lastTrackBeforeTarget.latitude,
          lastTrackBeforeTarget.longitude,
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
        lastTrackBeforeTarget.latitude,
        lastTrackBeforeTarget.longitude,
        emp.allowed_location_ids,
        locations
      );
      if (nearest) {
        distanceM = nearest.distance_m;
        radiusStatus = nearest.radius_status;
        locationLabel = nearest.location.nama_lokasi;
      }
    }

    if (gpsAgeMinutes > maxGpsAgeMinutes) {
      return {
        employee: emp,
        status: 'Hadir (GPS Tidak Aktif / Tertunda)',
        statusReason: `Titik GPS terakhir ${lastTrackBeforeTarget.waktu} (${gpsAgeMinutes} mnt sebelum jam target, > ${maxGpsAgeMinutes} mnt)`,
        sessionSourceLabel,
        checkInTime,
        checkOutTime,
        lastTrackBeforeTarget,
        gpsAgeMinutes,
        priorTrail30m: [],
        distanceM,
        radiusStatus,
        locationLabel,
        markerColor,
      };
    }

    const priorTrail30m = dayTracksUpToTarget.filter((t) => {
      const sec = parseHHMMSSToSeconds(t.waktu);
      return sec >= window30mStartSec && sec <= targetEndSec;
    });

    return {
      employee: emp,
      status: 'Hadir & Terdeteksi GPS',
      statusReason:
        gpsAgeMinutes === 0
          ? `Titik GPS aktif pada ${lastTrackBeforeTarget.waktu}`
          : `Titik GPS terdekat ${gpsAgeMinutes} mnt lalu (${lastTrackBeforeTarget.waktu})`,
      sessionSourceLabel,
      checkInTime,
      checkOutTime,
      matchedTrack: lastTrackBeforeTarget,
      lastTrackBeforeTarget,
      gpsAgeMinutes,
      priorTrail30m,
      distanceM,
      radiusStatus,
      locationLabel,
      markerColor,
    };
  });
}

export function isShiftCrossDay(jamMasuk: string, jamKeluar: string): boolean {
  if (!jamMasuk || !jamKeluar) return false;
  return parseHHMMToMinutes(jamKeluar) < parseHHMMToMinutes(jamMasuk);
}

export function getEffectiveWorkType(
  employee: Employee | null | undefined,
  schedule?: EmployeeSchedule
): WorkType {
  if (employee?.work_type === 'shift' || employee?.work_type === 'daily') {
    return employee.work_type;
  }
  if (schedule?.tipe === 'shift') return 'shift';
  return 'daily';
}

export function getAllowedShiftsForEmployee(
  employee: Employee | null | undefined,
  allShifts: ShiftDefinition[]
): ShiftDefinition[] {
  if (!allShifts || allShifts.length === 0) return [];
  const allowedIds = employee?.allowed_shift_ids || [];
  if (allowedIds.length === 0) return allShifts;
  const filtered = allShifts.filter((s) => allowedIds.includes(s.id));
  return filtered.length > 0 ? filtered : allShifts;
}

export function suggestClosestShift(
  shifts: ShiftDefinition[],
  now = new Date()
): ShiftDefinition | null {
  if (!shifts || shifts.length === 0) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  let bestShift = shifts[0];
  let bestScore = Number.POSITIVE_INFINITY;

  for (const shift of shifts) {
    const startMin = parseHHMMToMinutes(shift.jam_masuk);
    const rawDiff = Math.abs(nowMin - startMin);
    const circularDist = Math.min(rawDiff, 1440 - rawDiff);
    if (circularDist < bestScore) {
      bestScore = circularDist;
      bestShift = shift;
    }
  }

  return bestShift;
}

export interface CheckOutComparisonResult {
  statusLabel: string;
  shortLabel: string;
  diffMinutes: number;
  tone: 'success' | 'warning' | 'info';
}

export function evaluateCheckOutComparison(
  checkOutHHMMSS: string,
  scheduledEndHHMM: string
): CheckOutComparisonResult {
  const [hhStr, mmStr] = checkOutHHMMSS.split(':');
  const outMin =
    (parseInt(hhStr || '0', 10) || 0) * 60 +
    (parseInt(mmStr || '0', 10) || 0);
  const endMin = parseHHMMToMinutes(scheduledEndHHMM);

  let diff = outMin - endMin;
  if (diff < -720) diff += 1440;
  if (diff > 720) diff -= 1440;

  if (diff < 0) {
    const earlyMin = Math.abs(diff);
    return {
      statusLabel: `Pulang lebih awal ${earlyMin} mnt dari jadwal (${scheduledEndHHMM})`,
      shortLabel: `Lebih awal ${earlyMin}m (jdl ${scheduledEndHHMM})`,
      diffMinutes: diff,
      tone: 'warning',
    };
  }
  if (diff === 0) {
    return {
      statusLabel: `Pulang tepat waktu (${scheduledEndHHMM})`,
      shortLabel: `Tepat jadwal (${scheduledEndHHMM})`,
      diffMinutes: 0,
      tone: 'success',
    };
  }
  return {
    statusLabel: `Sesuai / lewat +${diff} mnt dari jadwal (${scheduledEndHHMM})`,
    shortLabel: `+${diff}m dari jadwal (${scheduledEndHHMM})`,
    diffMinutes: diff,
    tone: diff >= 30 ? 'info' : 'success',
  };
}

export function formatRecordWorkPattern(
  rec: RegularAttendanceRecord | undefined,
  emp: Employee | undefined,
  schedule: EmployeeSchedule | undefined
): {
  modeLabel: 'Shift' | 'Harian';
  primaryText: string;
  hoursRange: string;
  isCrossDay: boolean;
} {
  if (rec?.work_type === 'shift' || rec?.nama_shift) {
    const hoursRange =
      rec.jam_masuk_jadwal && rec.jam_pulang_jadwal
        ? `${rec.jam_masuk_jadwal}–${rec.jam_pulang_jadwal}`
        : schedule
          ? `${schedule.jam_masuk_default}–${schedule.jam_pulang_default}`
          : '-';
    return {
      modeLabel: 'Shift',
      primaryText: rec.nama_shift || 'Shift',
      hoursRange,
      isCrossDay: Boolean(rec.lintas_hari),
    };
  }

  if (rec?.work_type === 'daily' || (rec?.jam_masuk_jadwal && rec?.jam_pulang_jadwal)) {
    const hoursRange =
      rec.jam_masuk_jadwal && rec.jam_pulang_jadwal
        ? `${rec.jam_masuk_jadwal}–${rec.jam_pulang_jadwal}`
        : '-';
    return {
      modeLabel: 'Harian',
      primaryText: `Harian (${hoursRange})`,
      hoursRange,
      isCrossDay: false,
    };
  }

  const effectiveType = getEffectiveWorkType(emp, schedule);
  if (effectiveType === 'shift') {
    const hoursRange = schedule
      ? `${schedule.jam_masuk_default}–${schedule.jam_pulang_default}`
      : '-';
    return {
      modeLabel: 'Shift',
      primaryText: schedule?.nama_pola || 'Pola Shift',
      hoursRange,
      isCrossDay: false,
    };
  }

  let dayHours = '08:00–17:00';
  if (rec?.tanggal && schedule) {
    const [y, m, d] = rec.tanggal.split('-').map((v) => parseInt(v, 10));
    if (y && m && d) {
      const dt = new Date(y, m - 1, d);
      const eff = getEffectiveScheduleForDate(schedule, dt);
      dayHours = eff.aktif ? `${eff.jam_masuk}–${eff.jam_pulang}` : 'Libur';
    }
  } else if (schedule) {
    const eff = getEffectiveScheduleForDate(schedule, new Date());
    dayHours = eff.aktif ? `${eff.jam_masuk}–${eff.jam_pulang}` : 'Libur';
  }

  return {
    modeLabel: 'Harian',
    primaryText: `Harian (${dayHours})`,
    hoursRange: dayHours,
    isCrossDay: false,
  };
}

/**
 * Menentukan apakah user saat ini berhak mengubah status penyelesaian laporan insiden.
 * Diizinkan untuk: Super Admin, Manager dari pelapor (bukan pelapor itu sendiri),
 * atau karyawan penerima yang terdaftar di recipient_ids.
 * Pelapor (kecuali tercantum di recipient_ids) bersifat read-only.
 */
export function canUserUpdateReportResolution(params: {
  report: FieldReport;
  currentUser: Employee | null;
  currentAdmin: AdminUser | null;
  activeRole: RoleType | null;
  employees: Employee[];
}): boolean {
  const { report, currentUser, currentAdmin, activeRole, employees } = params;
  if (currentAdmin?.role === 'admin') return true;
  if (!currentUser) return false;

  const isRecipient = (report.recipient_ids || []).includes(
    currentUser.id_karyawan
  );
  if (isRecipient) return true;

  const isReporter = report.employee_id === currentUser.id_karyawan;
  if (isReporter) return false;

  if (report.manager_id === currentUser.id_karyawan) return true;

  if (activeRole === 'manager') {
    const reporter = employees.find(
      (e) => e.id_karyawan === report.employee_id
    );
    if (reporter?.manager_id === currentUser.id_karyawan) return true;
  }

  return false;
}

export function deriveAttendanceStatus(
  rec: RegularAttendanceRecord | undefined
): AttendanceStatusSummary | 'Belum Absen' {
  if (!rec) return 'Belum Absen';
  if (
    rec.attendance_status === 'Izin' ||
    rec.attendance_status === 'Sakit' ||
    rec.attendance_status === 'Dinas Luar'
  ) {
    return rec.attendance_status;
  }
  if (rec.is_dinas_luar) {
    return 'Dinas Luar';
  }
  if (rec.attendance_status === 'Hadir' || rec.attendance_status === 'Terlambat') {
    return rec.attendance_status;
  }
  if (rec.check_in_time) {
    if (rec.check_in_time_status === 'Tepat Waktu') return 'Hadir';
    if (rec.check_in_time_status?.startsWith('Terlambat')) return 'Terlambat';
    return 'Hadir';
  }
  return 'Belum Absen';
}

export interface MonthlyEmployeeSummary {
  employee: Employee;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  dinasLuar: number;
  dinasLuarVerified: number;
  totalTercatat: number;
  hadirPersen: number;
}

export function evaluateMonthlyAttendanceSummary(
  employees: Employee[],
  records: RegularAttendanceRecord[],
  monthYYYYMM: string
): MonthlyEmployeeSummary[] {
  return employees.map((emp) => {
    const monthRecs = records.filter(
      (r) =>
        r.employee_id === emp.id_karyawan &&
        r.tanggal.startsWith(monthYYYYMM)
    );
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let dinasLuar = 0;
    let dinasLuarVerified = 0;

    for (const rec of monthRecs) {
      const st = deriveAttendanceStatus(rec);
      if (st === 'Hadir') hadir += 1;
      else if (st === 'Terlambat') terlambat += 1;
      else if (st === 'Izin') izin += 1;
      else if (st === 'Sakit') sakit += 1;
      else if (st === 'Dinas Luar') {
        dinasLuar += 1;
        if (rec.dinas_luar_verified) dinasLuarVerified += 1;
      }
    }

    const totalTercatat = hadir + terlambat + izin + sakit + dinasLuar;
    const productiveDays = hadir + terlambat + dinasLuar;
    const hadirPersen =
      totalTercatat > 0 ? Math.round((productiveDays / totalTercatat) * 100) : 0;

    return {
      employee: emp,
      hadir,
      terlambat,
      izin,
      sakit,
      dinasLuar,
      dinasLuarVerified,
      totalTercatat,
      hadirPersen,
    };
  });
}

export const MAX_FIELD_REPORT_PHOTOS = 3;

export function getFieldReportPhotos(
  report: Pick<FieldReport, 'photo' | 'photos'> | null | undefined
): string[] {
  if (!report) return [];
  const list = Array.isArray(report.photos)
    ? report.photos.filter(
        (p): p is string => typeof p === 'string' && p.trim().length > 0
      )
    : [];
  if (list.length > 0) return list;
  if (typeof report.photo === 'string' && report.photo.trim().length > 0) {
    return [report.photo];
  }
  return [];
}

export function captureCompressedVideoFrame(
  video: HTMLVideoElement,
  maxWidth = 800,
  quality = 0.75
): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const scale = vw > maxWidth ? maxWidth / vw : 1;
  const targetW = Math.max(1, Math.round(vw * scale));
  const targetH = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, vw, vh, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

export function compressImageFile(
  file: File,
  maxWidth = 800,
  quality = 0.75
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Dimensi gambar tidak valid.'));
          return;
        }
        const scale = w > maxWidth ? maxWidth / w : 1;
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca file gambar.'));
    };
    img.src = objectUrl;
  });
}
