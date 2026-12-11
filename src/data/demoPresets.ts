import {
  AdminUser,
  AttendanceStoreData,
  CompanyEvent,
  DayKey,
  Employee,
  EmployeeLevel,
  EmployeeSchedule,
  EventAttendanceRecord,
  FieldReport,
  GpsTrackPoint,
  LocationPoint,
  RegularAttendanceRecord,
  ShiftDefinition,
  TrackingGroup,
} from '../types/attendance';
import {
  createStandardDaySchedule,
  formatTimeHHMMSS,
  getOffsetDateKey,
  getTodayDateKey,
} from '../utils/attendanceUtils';

export type DemoPresetId =
  | 'ten_per_model'
  | 'perusahaan_proyek'
  | 'logistik'
  | 'keamanan'
  | 'air_bersih'
  | 'listrik'
  | 'pabrik';

export interface DemoSampleAccountInfo {
  roleLabel: string;
  nama: string;
  identifier: string;
  email: string;
  password: string;
}

export interface DemoPresetModelSummary {
  totalEmployees: number;
  dailyEmployees: number;
  shiftEmployees: number;
  perLocationCounts: Array<{ id: string; name: string; count: number }>;
  perGroupCounts: Array<{ id: string; name: string; count: number }>;
  perLevelCounts: Array<{ id: string; name: string; count: number }>;
  eventsCount: number;
  reportsCount: number;
  tracksCount: number;
}

export interface DemoPresetMeta {
  id: DemoPresetId;
  buttonLabel: string;
  title: string;
  subtitle: string;
  snapshotHints: string[];
  featuredGroupNote: string;
}

export interface BuiltDemoPreset {
  meta: DemoPresetMeta;
  store: Omit<AttendanceStoreData, 'gpsAdaptiveConfig'>;
  schedules: EmployeeSchedule[];
  sampleAccounts: DemoSampleAccountInfo[];
  demoPassword: string;
  modelSummary: DemoPresetModelSummary;
}

export const DEMO_ACCOUNT_PASSWORD = 'Hadirku123';

export function computeDemoPresetModelSummary(
  store: Omit<AttendanceStoreData, 'gpsAdaptiveConfig'>
): DemoPresetModelSummary {
  const dailyEmployees = store.employees.filter(
    (e) => e.work_type !== 'shift'
  ).length;
  const shiftEmployees = store.employees.filter(
    (e) => e.work_type === 'shift'
  ).length;

  return {
    totalEmployees: store.employees.length,
    dailyEmployees,
    shiftEmployees,
    perLocationCounts: store.locations.map((loc) => ({
      id: loc.id,
      name: loc.nama_lokasi,
      count: store.employees.filter((e) =>
        e.allowed_location_ids.includes(loc.id)
      ).length,
    })),
    perGroupCounts: store.trackingGroups.map((grp) => ({
      id: grp.id,
      name: grp.nama_group,
      count: grp.member_ids.length,
    })),
    perLevelCounts: store.levels.map((lvl) => ({
      id: lvl.id,
      name: lvl.nama_level,
      count: store.employees.filter((e) => e.level_id === lvl.id).length,
    })),
    eventsCount: store.events.length,
    reportsCount: store.fieldReports.length,
    tracksCount: store.gpsTracks.length,
  };
}

export const DEMO_PRESET_METAS: DemoPresetMeta[] = [
  {
    id: 'ten_per_model',
    buttonLabel: 'Muat 10 Karyawan per Model Data',
    title: 'Paket 10 Karyawan per Model Data (Lengkap & Terhubung)',
    subtitle:
      'Tepat 10 karyawan pada setiap model data: 10 Jadwal Harian, 10 Jadwal Shift (termasuk Shift Malam Lintas Hari), 10 per Lokasi Absen (4 lokasi Cilegon), 10 per Tracking Group (2 group), dan 10 per Level & Toleransi.',
    snapshotHints: ['07:45', '10:00', '13:30'],
    featuredGroupNote:
      'Tim Jadwal Harian (10 Karyawan) + Tim Operasional Shift (10 Karyawan)',
  },
  {
    id: 'perusahaan_proyek',
    buttonLabel: 'Muat Sample: Perusahaan Proyek',
    title: 'Perusahaan Proyek (Multi-Site / Konstruksi / EPC / Turnaround)',
    subtitle:
      '4 zona proyek di Cilegon (10 karyawan per lokasi & group), jadwal harian (10) & 3 shift termasuk lintas hari (10), 2 group GPS, Toolbox Meeting, dan 3 laporan insiden.',
    snapshotHints: ['07:45', '10:00', '13:30'],
    featuredGroupNote:
      'Tim Survey & Pengawas Proyek (10) + Kru Lapangan & Logistik Material (10)',
  },
  {
    id: 'logistik',
    buttonLabel: 'Muat Sample: Jasa Logistik (Cilegon)',
    title: 'Jasa Logistik & Distribusi (Cilegon – Merak)',
    subtitle:
      '10 karyawan armada & gudang di 3 lokasi Cilegon–Merak, 3 shift 24 jam, rute perjalanan historis, Safety Briefing Armada, dan kendala rute.',
    snapshotHints: ['07:20', '09:45', '11:15'],
    featuredGroupNote: 'Armada & Driver Cilegon (10 Karyawan)',
  },
  {
    id: 'keamanan',
    buttonLabel: 'Muat Sample: Jasa Keamanan (Cilegon)',
    title: 'Jasa Keamanan & Patroli Kawasan (Cilegon)',
    subtitle:
      '10 personel security lintas Pos Utama, Perimeter Barat & Gudang, toleransi ketat Danru/Security (0–5 mnt), 3 shift 24 jam, Apel Regu & laporan insiden pos.',
    snapshotHints: ['07:15', '09:30', '11:30'],
    featuredGroupNote: 'Patroli Security Kawasan (10 Personel)',
  },
  {
    id: 'air_bersih',
    buttonLabel: 'Muat Sample: Jasa Air Bersih (Cilegon)',
    title: 'Jasa Penyedia & Distribusi Air Bersih (Cilegon)',
    subtitle:
      '10 karyawan instalasi pompa, reservoir distribusi & pos jaringan pipa Cilegon, kombinasi shift & harian, inspeksi katup/tekanan air, K3 Lapangan & laporan kebocoran.',
    snapshotHints: ['07:45', '10:00', '13:30'],
    featuredGroupNote: 'Tim Teknis & Distribusi Air (10 Karyawan)',
  },
  {
    id: 'listrik',
    buttonLabel: 'Muat Sample: Jasa Penyedia Listrik (Cilegon)',
    title: 'Jasa Penyedia & Pemeliharaan Listrik (Cilegon)',
    subtitle:
      '10 karyawan gardu induk, distribusi industri & pos siaga gangguan Cilegon, shift operator 24 jam & teknisi harian, Briefing K3 LOTO & laporan jaringan.',
    snapshotHints: ['07:45', '10:00', '13:30'],
    featuredGroupNote: 'Tim Pemeliharaan & Siaga Listrik (10 Karyawan)',
  },
  {
    id: 'pabrik',
    buttonLabel: 'Muat Sample: Pabrik / Kawasan Industri (Cilegon)',
    title: 'Pabrik / Kawasan Industri (Cilegon)',
    subtitle:
      '10 karyawan pabrik lintas Gerbang Utama, Lantai Produksi, Gudang & Pengiriman, 3 shift operator & staf harian, Morning Safety Talk & laporan lini produksi.',
    snapshotHints: ['07:45', '10:00', '13:30'],
    featuredGroupNote: 'Tim Lapangan & Pengawas Area Pabrik (10 Karyawan)',
  },
];

const ALL_DAYS: DayKey[] = [
  'senin',
  'selasa',
  'rabu',
  'kamis',
  'jumat',
  'sabtu',
  'minggu',
];

function createDemoSvgDataUrl(
  badge: string,
  title: string,
  subtitle: string,
  accentHex: string
): string {
  const safeBadge = badge.replace(/[<>&"]/g, '');
  const safeTitle = title.replace(/[<>&"]/g, '');
  const safeSub = subtitle.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs><rect width="640" height="400" fill="url(#bg)"/><rect x="28" y="28" width="584" height="344" rx="18" fill="#111827" stroke="${accentHex}" stroke-width="2" stroke-opacity="0.6"/><circle cx="320" cy="148" r="50" fill="${accentHex}" fill-opacity="0.18" stroke="${accentHex}" stroke-width="2.5"/><circle cx="320" cy="134" r="18" fill="${accentHex}"/><path d="M286 182c0-18 15-28 34-28s34 10 34 28" fill="${accentHex}" fill-opacity="0.85"/><rect x="215" y="48" width="210" height="28" rx="14" fill="${accentHex}"/><text x="320" y="67" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="700" fill="#ffffff">${safeBadge}</text><text x="320" y="246" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="700" fill="#f8fafc">${safeTitle}</text><text x="320" y="278" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#94a3b8">${safeSub}</text><text x="320" y="338" text-anchor="middle" font-family="monospace" font-size="12" fill="#64748b">VERIFIED SAMPLE EVIDENCE · CILEGON, BANTEN</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildIsoAtTodayTime(dateKey: string, hhmmss: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm, ss] = hhmmss.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, ss || 0);
  return dt.toISOString();
}

function buildStandardShifts(prefix: string): ShiftDefinition[] {
  return [
    {
      id: `${prefix}-SHF-PAGI`,
      nama_shift: 'Shift Pagi (07:00 - 15:00)',
      jam_masuk: '07:00',
      jam_keluar: '15:00',
      lintas_hari: false,
      keterangan: 'Operasional pagi reguler',
    },
    {
      id: `${prefix}-SHF-SORE`,
      nama_shift: 'Shift Sore (15:00 - 23:00)',
      jam_masuk: '15:00',
      jam_keluar: '23:00',
      lintas_hari: false,
      keterangan: 'Operasional sore hingga malam',
    },
    {
      id: `${prefix}-SHF-MALAM`,
      nama_shift: 'Shift Malam (23:00 - 07:00)',
      jam_masuk: '23:00',
      jam_keluar: '07:00',
      lintas_hari: true,
      keterangan: 'Shift malam lintas hari (+1 hari)',
    },
  ];
}

function makeSchedule(
  emp: Employee,
  masuk: string,
  pulang: string,
  namaPola: string,
  includeSaturday = true
): EmployeeSchedule {
  const perHari = createStandardDaySchedule(masuk, pulang, false);
  if (includeSaturday) {
    perHari.sabtu = { aktif: true, jam_masuk: masuk, jam_pulang: pulang };
  }
  if (emp.work_type === 'shift') {
    perHari.minggu = { aktif: true, jam_masuk: masuk, jam_pulang: pulang };
  }
  return {
    employee_id: emp.id_karyawan,
    nama_pola: namaPola,
    tipe: emp.work_type === 'shift' ? 'shift' : 'harian',
    jam_masuk_default: masuk,
    jam_pulang_default: pulang,
    per_hari: perHari,
  };
}

function createTrackPoint(params: {
  id: string;
  employeeId: string;
  lat: number;
  lng: number;
  dateKey: string;
  hhmmss: string;
  accuracy?: number;
  source?: 'attendance' | 'event';
  eventId?: string;
  customDate?: Date;
}): GpsTrackPoint {
  const dt = params.customDate;
  const dateKey = dt ? getTodayDateKey(dt) : params.dateKey;
  const waktu = dt ? formatTimeHHMMSS(dt) : params.hhmmss;
  const iso = dt ? dt.toISOString() : buildIsoAtTodayTime(dateKey, waktu);
  return {
    id: params.id,
    employee_id: params.employeeId,
    latitude: Number(params.lat.toFixed(6)),
    longitude: Number(params.lng.toFixed(6)),
    accuracy: params.accuracy ?? 10,
    tanggal: dateKey,
    waktu,
    timestamp: iso,
    source: params.source ?? 'attendance',
    ...(params.eventId ? { event_id: params.eventId } : {}),
    out_of_schedule: false,
    schedule_label: 'Sesuai Jadwal',
  };
}

function buildLiveAnchorPoints(params: {
  prefix: string;
  employees: Array<{
    employeeId: string;
    lat: number;
    lng: number;
    offsetMinutes: number;
    source?: 'attendance' | 'event';
    eventId?: string;
  }>;
  now: Date;
}): GpsTrackPoint[] {
  return params.employees.map((item, idx) => {
    const dt = new Date(params.now.getTime() - item.offsetMinutes * 60_000);
    return createTrackPoint({
      id: `${params.prefix}-TRK-LIVE-${idx + 1}`,
      employeeId: item.employeeId,
      lat: item.lat,
      lng: item.lng,
      dateKey: getTodayDateKey(dt),
      hhmmss: formatTimeHHMMSS(dt),
      accuracy: 9,
      source: item.source ?? 'attendance',
      eventId: item.eventId,
      customDate: dt,
    });
  });
}

function buildTenPerModelPreset(now: Date): BuiltDemoPreset {
  const today = getTodayDateKey(now);
  const yesterday = getOffsetDateKey(-1);
  const prefix = 'SMP';
  const meta = DEMO_PRESET_METAS.find((m) => m.id === 'ten_per_model')!;

  const locations: LocationPoint[] = [
    {
      id: 'SMP-LOC-01',
      nama_lokasi: 'Kantor Pusat & Operasional Cilegon',
      alamat: 'Jl. Jenderal Sudirman No. 18, Cilegon, Banten',
      latitude: -6.0182,
      longitude: 106.0532,
      radius_meter: 180,
    },
    {
      id: 'SMP-LOC-02',
      nama_lokasi: 'Site Kawasan Industri Barat',
      alamat: 'Kawasan Industri Krakatau Blok B1, Cilegon, Banten',
      latitude: -6.0135,
      longitude: 106.0065,
      radius_meter: 200,
    },
    {
      id: 'SMP-LOC-03',
      nama_lokasi: 'Terminal Distribusi & Gudang Merak',
      alamat: 'Jl. Raya Merak KM 6, Pulomerak, Cilegon, Banten',
      latitude: -5.9485,
      longitude: 106.0025,
      radius_meter: 200,
    },
    {
      id: 'SMP-LOC-04',
      nama_lokasi: 'Pos Lapangan Ciwandan',
      alamat: 'Jl. Raya Anyer – Ciwandan KM 4, Cilegon, Banten',
      latitude: -6.0294,
      longitude: 105.9788,
      radius_meter: 180,
    },
  ];

  // Tepat 10 karyawan per Level & Toleransi
  const levels: EmployeeLevel[] = [
    {
      id: 'SMP-LVL-01',
      nama_level: 'Level Harian & Pengawas (Toleransi 15 mnt)',
      toleransi_menit: 15,
    },
    {
      id: 'SMP-LVL-02',
      nama_level: 'Level Operasional Shift (Toleransi 5 mnt)',
      toleransi_menit: 5,
    },
  ];

  const shifts = buildStandardShifts(prefix);

  // Matriks penugasan lokasi agar SETIAP lokasi tepat memiliki 10 karyawan:
  // LOC-01: index 0..9   (10)
  // LOC-02: index 5..14  (10)
  // LOC-03: index 10..19 (10)
  // LOC-04: index 0..4 + 15..19 (10)
  const getLocIdsForIndex = (idx: number): string[] => {
    const ids: string[] = [];
    if (idx >= 0 && idx <= 9) ids.push('SMP-LOC-01');
    if (idx >= 5 && idx <= 14) ids.push('SMP-LOC-02');
    if (idx >= 10 && idx <= 19) ids.push('SMP-LOC-03');
    if ((idx >= 0 && idx <= 4) || (idx >= 15 && idx <= 19)) {
      ids.push('SMP-LOC-04');
    }
    return ids;
  };

  const dailySpecs = [
    {
      id: 'SMP-EMP-01',
      nama: 'Ir. Aditya Nugroho',
      jabatan: 'Manager Operasional Harian',
      departemen: 'Operasional Harian',
      role: 'manager' as const,
      isAdminEvent: false,
      checkIn: '07:45:10',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[0],
      wp: [
        { time: '07:46:00', lat: -6.0182, lng: 106.0532 },
        { time: '10:00:00', lat: -6.0294, lng: 105.9788 },
        { time: '13:26:00', lat: -6.0185, lng: 106.0535 },
      ],
      liveOffsetMin: 1,
    },
    {
      id: 'SMP-EMP-02',
      nama: 'Nadia Safitri, S.T.',
      jabatan: 'Koordinator K3 & Admin Event',
      departemen: 'HSE & Event',
      role: 'employee' as const,
      isAdminEvent: true,
      checkIn: '07:52:20',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[0],
      wp: [
        { time: '07:54:00', lat: -6.0182, lng: 106.0532 },
        { time: '10:02:00', lat: -6.0184, lng: 106.053 },
        { time: '13:28:00', lat: -6.0294, lng: 105.9788 },
      ],
      liveOffsetMin: 2,
    },
    {
      id: 'SMP-EMP-03',
      nama: 'Rendi Kurniawan',
      jabatan: 'Supervisor Inspeksi Lapangan',
      departemen: 'Operasional Harian',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '07:58:00',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      isDinasLuar: true,
      dinasLabel: 'Jalur Inspeksi Ciwandan – Pusat',
      loc: locations[3],
      wp: [
        { time: '08:02:00', lat: -6.0294, lng: 105.9788 },
        { time: '10:05:00', lat: -6.0235, lng: 106.012 },
        { time: '13:24:00', lat: -6.0195, lng: 106.0385 },
      ],
      liveOffsetMin: 2,
    },
    {
      id: 'SMP-EMP-04',
      nama: 'Putri Wulandari',
      jabatan: 'Analis Administrasi & HR',
      departemen: 'HR & Administrasi',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '08:08:15',
      timeStatus: 'Terlambat (Dalam Toleransi)' as const,
      attStatus: 'Hadir' as const,
      loc: locations[0],
      wp: [
        { time: '08:10:00', lat: -6.0181, lng: 106.0531 },
        { time: '10:00:00', lat: -6.0182, lng: 106.0533 },
        { time: '13:25:00', lat: -6.0183, lng: 106.0532 },
      ],
      liveOffsetMin: 16, // Status Diam
    },
    {
      id: 'SMP-EMP-05',
      nama: 'Bagas Prakoso',
      jabatan: 'Teknisi Kalibrasi Harian',
      departemen: 'Engineering',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '07:50:40',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[3],
      wp: [
        { time: '07:52:00', lat: -6.0294, lng: 105.9788 },
        { time: '09:58:00', lat: -6.0291, lng: 105.9792 },
        { time: '13:20:00', lat: -6.0289, lng: 105.9795 },
      ],
      liveOffsetMin: 3,
    },
    {
      id: 'SMP-EMP-06',
      nama: 'Dewi Kartika',
      jabatan: 'Staf Quality Assurance',
      departemen: 'QA / QC',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '07:55:10',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[1],
      wp: [
        { time: '07:56:00', lat: -6.0135, lng: 106.0065 },
        { time: '10:04:00', lat: -6.0139, lng: 106.0069 },
        { time: '13:27:00', lat: -6.0137, lng: 106.0062 },
      ],
      liveOffsetMin: 2,
    },
    {
      id: 'SMP-EMP-07',
      nama: 'Hendra Gunawan',
      jabatan: 'Petugas Logistik Harian',
      departemen: 'Logistik & Gudang',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '08:22:05',
      timeStatus: 'Terlambat (Melewati Toleransi)' as const,
      attStatus: 'Terlambat' as const,
      loc: locations[1],
      wp: [
        { time: '09:52:00', lat: -6.0135, lng: 106.0065 },
        { time: '13:22:00', lat: -6.0141, lng: 106.0073 },
      ],
      liveOffsetMin: 4,
    },
    {
      id: 'SMP-EMP-08',
      nama: 'Fauzan Hakim',
      jabatan: 'Inspektor Utilitas Harian',
      departemen: 'Engineering',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '07:48:30',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[1],
      wp: [
        { time: '07:50:00', lat: -6.0135, lng: 106.0065 },
        { time: '10:01:00', lat: -6.0182, lng: 106.0532 },
        { time: '13:29:00', lat: -6.0138, lng: 106.0068 },
      ],
      liveOffsetMin: 1,
    },
    {
      id: 'SMP-EMP-09',
      nama: 'Larasati Permata',
      jabatan: 'Staf Pengadaan & Vendor',
      departemen: 'Procurement',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '07:53:00',
      checkOut: '13:10:00',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[0],
      wp: [
        { time: '07:55:00', lat: -6.0182, lng: 106.0532 },
        { time: '10:03:00', lat: -6.0135, lng: 106.0065 },
      ],
      liveOffsetMin: undefined,
    },
    {
      id: 'SMP-EMP-10',
      nama: 'Galih Pratama',
      jabatan: 'Koordinator Fasilitas Umum',
      departemen: 'General Affairs',
      role: 'employee' as const,
      isAdminEvent: false,
      checkIn: '',
      timeStatus: undefined,
      attStatus: 'Izin' as const,
      leaveNote: 'Izin mengurus dokumen keluarga (sudah disetujui atasan)',
      loc: locations[1],
      wp: [],
      liveOffsetMin: undefined,
    },
  ];

  const shiftSpecs = [
    {
      id: 'SMP-EMP-11',
      nama: 'Bima Sakti, S.T.',
      jabatan: 'Manager Operasional Shift',
      departemen: 'Operasional Shift',
      role: 'manager' as const,
      isAdminEvent: false,
      shiftIdx: 0,
      checkIn: '06:52:10',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[1],
      wp: [
        { time: '07:45:00', lat: -6.0135, lng: 106.0065 },
        { time: '10:00:00', lat: -5.9485, lng: 106.0025 },
        { time: '13:26:00', lat: -6.0138, lng: 106.0069 },
      ],
      liveOffsetMin: 1,
    },
    {
      id: 'SMP-EMP-12',
      nama: 'Tegar Santoso',
      jabatan: 'Koordinator Regu Shift & Event',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: true,
      shiftIdx: 0,
      checkIn: '06:55:30',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[2],
      wp: [
        { time: '07:42:00', lat: -5.9485, lng: 106.0025 },
        { time: '09:58:00', lat: -5.9489, lng: 106.003 },
        { time: '13:28:00', lat: -6.0135, lng: 106.0065 },
      ],
      liveOffsetMin: 2,
    },
    {
      id: 'SMP-EMP-13',
      nama: 'Wahyu Ramadhan',
      jabatan: 'Operator Panel Shift Pagi',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 0,
      checkIn: '06:58:15',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[1],
      wp: [
        { time: '07:44:00', lat: -6.0135, lng: 106.0065 },
        { time: '10:01:00', lat: -6.0137, lng: 106.0066 },
        { time: '13:25:00', lat: -6.0136, lng: 106.0064 },
      ],
      liveOffsetMin: 17, // Status Diam
    },
    {
      id: 'SMP-EMP-14',
      nama: 'Dimas Prayoga',
      jabatan: 'Teknisi Lapangan Shift Pagi',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 0,
      checkIn: '07:04:10',
      timeStatus: 'Terlambat (Dalam Toleransi)' as const,
      attStatus: 'Hadir' as const,
      loc: locations[2],
      wp: [
        { time: '07:46:00', lat: -5.9485, lng: 106.0025 },
        { time: '10:04:00', lat: -5.9512, lng: 106.0038 },
        { time: '13:22:00', lat: -5.9488, lng: 106.0027 },
      ],
      liveOffsetMin: 3,
    },
    {
      id: 'SMP-EMP-15',
      nama: 'Reza Alamsyah',
      jabatan: 'Operator Lapangan Shift Sore',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 1,
      checkIn: '14:52:00',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[1],
      wp: [
        { time: '10:00:00', lat: -6.0135, lng: 106.0065 },
        { time: '13:30:00', lat: -6.0139, lng: 106.007 },
      ],
      liveOffsetMin: 2,
    },
    {
      id: 'SMP-EMP-16',
      nama: 'Arif Budiman',
      jabatan: 'Petugas Distribusi Shift Sore',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 1,
      checkIn: '14:56:40',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[3],
      wp: [
        { time: '10:02:00', lat: -6.0294, lng: 105.9788 },
        { time: '13:28:00', lat: -6.0288, lng: 105.9794 },
      ],
      liveOffsetMin: 3,
    },
    {
      id: 'SMP-EMP-17',
      nama: 'Rizwan Mahendra',
      jabatan: 'Teknisi Siaga Shift Sore',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 1,
      checkIn: '15:11:20',
      timeStatus: 'Terlambat (Melewati Toleransi)' as const,
      attStatus: 'Terlambat' as const,
      loc: locations[2],
      wp: [
        { time: '13:24:00', lat: -5.9485, lng: 106.0025 },
      ],
      liveOffsetMin: 4,
    },
    {
      id: 'SMP-EMP-18',
      nama: 'Haryo Wibisono',
      jabatan: 'Operator Shift Malam Lintas Hari',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 2,
      checkIn: '00:04:10',
      checkOut: '07:06:30',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[3],
      wp: [{ time: '06:45:00', lat: -6.0294, lng: 105.9788 }],
      liveOffsetMin: undefined,
    },
    {
      id: 'SMP-EMP-19',
      nama: 'Kurnia Saputra',
      jabatan: 'Petugas Pos Shift Malam',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 2,
      checkIn: '00:08:00',
      checkOut: '07:04:15',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[2],
      wp: [{ time: '06:50:00', lat: -5.9485, lng: 106.0025 }],
      liveOffsetMin: undefined,
    },
    {
      id: 'SMP-EMP-20',
      nama: 'Surya Darmawan',
      jabatan: 'Teknisi Shift Malam Lintas Hari',
      departemen: 'Operasional Shift',
      role: 'employee' as const,
      isAdminEvent: false,
      shiftIdx: 2,
      checkIn: '00:03:20',
      checkOut: '07:08:00',
      timeStatus: 'Tepat Waktu' as const,
      attStatus: 'Hadir' as const,
      loc: locations[3],
      wp: [{ time: '06:52:00', lat: -6.0294, lng: 105.9788 }],
      liveOffsetMin: undefined,
    },
  ];

  const employees: Employee[] = [
    ...dailySpecs.map((spec, idx) => ({
      id_karyawan: spec.id,
      nama: spec.nama,
      jabatan: spec.jabatan,
      departemen: spec.departemen,
      level_id: 'SMP-LVL-01',
      ...(spec.role !== 'manager' ? { manager_id: 'SMP-EMP-01' } : {}),
      allowed_location_ids: getLocIdsForIndex(idx),
      is_admin_event: spec.isAdminEvent,
      base_role: spec.role,
      email: `${spec.id.toLowerCase()}@cilegon-demo.id`,
      no_hp: `0812-1010-${String(idx + 1).padStart(4, '0')}`,
      password: '',
      status_akun: 'Aktif' as const,
      is_gps_tracked: true,
      monitored_group_ids: spec.role === 'manager' ? ['SMP-GRP-01'] : [],
      work_type: 'daily' as const,
      profile_mode: 'regular' as const,
    })),
    ...shiftSpecs.map((spec, idx) => ({
      id_karyawan: spec.id,
      nama: spec.nama,
      jabatan: spec.jabatan,
      departemen: spec.departemen,
      level_id: 'SMP-LVL-02',
      ...(spec.role !== 'manager' ? { manager_id: 'SMP-EMP-11' } : {}),
      allowed_location_ids: getLocIdsForIndex(10 + idx),
      is_admin_event: spec.isAdminEvent,
      base_role: spec.role,
      email: `${spec.id.toLowerCase()}@cilegon-demo.id`,
      no_hp: `0812-1010-${String(11 + idx).padStart(4, '0')}`,
      password: '',
      status_akun: 'Aktif' as const,
      is_gps_tracked: true,
      monitored_group_ids: spec.role === 'manager' ? ['SMP-GRP-02'] : [],
      work_type: 'shift' as const,
      allowed_shift_ids: [shifts[spec.shiftIdx].id],
      profile_mode: 'regular' as const,
    })),
  ];

  const schedules: EmployeeSchedule[] = employees.map((emp, idx) => {
    if (emp.work_type === 'daily') {
      return makeSchedule(
        emp,
        '08:00',
        '17:00',
        'Model Jadwal Harian (08:00 - 17:00)'
      );
    }
    const sSpec = shiftSpecs[idx - 10];
    const sh = shifts[sSpec.shiftIdx];
    return makeSchedule(emp, sh.jam_masuk, sh.jam_keluar, sh.nama_shift);
  });

  // Tepat 10 anggota pada setiap Tracking Group
  const trackingGroups: TrackingGroup[] = [
    {
      id: 'SMP-GRP-01',
      nama_group: 'Tim Jadwal Harian (10 Karyawan)',
      deskripsi:
        'Group pemantauan GPS untuk tepat 10 karyawan model Jadwal Harian & Level Harian.',
      tipe_konteks: 'attendance',
      member_ids: dailySpecs.map((s) => s.id),
      schedule_windows: [
        {
          mode: 'days',
          active_days: ALL_DAYS,
          start_time: '00:00',
          end_time: '23:59',
          out_of_schedule_rule: 'allow_with_label',
        },
      ],
    },
    {
      id: 'SMP-GRP-02',
      nama_group: 'Tim Operasional Shift (10 Karyawan)',
      deskripsi:
        'Group pemantauan GPS untuk tepat 10 karyawan model Jadwal Shift (Pagi, Sore, dan Malam Lintas Hari).',
      tipe_konteks: 'attendance',
      member_ids: shiftSpecs.map((s) => s.id),
      schedule_windows: [
        {
          mode: 'days',
          active_days: ALL_DAYS,
          start_time: '00:00',
          end_time: '23:59',
          out_of_schedule_rule: 'allow_with_label',
        },
      ],
    },
  ];

  const adminUsers: AdminUser[] = [
    {
      id: 'ADM-GPS-SMP',
      username: 'gps_model10',
      nama: 'Pusat Kendali GPS (2 Group x 10)',
      jabatan: 'Admin GPS Pemantau (gps_admin)',
      email: 'gps.model10@cilegon-demo.id',
      password: '',
      status_akun: 'Aktif',
      role: 'gps_admin',
      monitored_group_ids: ['SMP-GRP-01', 'SMP-GRP-02'],
    },
  ];

  const events: CompanyEvent[] = [
    {
      id: 'SMP-EVT-01',
      nama_event: 'Briefing Pagi Operasional & K3 (Tim Harian)',
      deskripsi:
        'Koordinasi harian untuk 10 karyawan model jadwal harian di Kantor Pusat Cilegon.',
      tanggal: today,
      jam_mulai: '07:45',
      jam_selesai: '09:00',
      nama_lokasi_event: locations[0].nama_lokasi,
      latitude: locations[0].latitude,
      longitude: locations[0].longitude,
      radius_meter: 180,
      toleransi_menit: 10,
      status_event: 'Aktif',
      participant_ids: dailySpecs.map((s) => s.id),
      created_by: 'SMP-EMP-02',
    },
    {
      id: 'SMP-EVT-02',
      nama_event: 'Apel Serah Terima Shift & Keselamatan',
      deskripsi:
        'Serah terima operasional untuk 10 karyawan model shift di Site Kawasan Industri Barat.',
      tanggal: today,
      jam_mulai: '07:00',
      jam_selesai: '08:30',
      nama_lokasi_event: locations[1].nama_lokasi,
      latitude: locations[1].latitude,
      longitude: locations[1].longitude,
      radius_meter: 200,
      toleransi_menit: 10,
      status_event: 'Aktif',
      participant_ids: shiftSpecs.map((s) => s.id),
      created_by: 'SMP-EMP-12',
    },
  ];

  const regularAttendances: RegularAttendanceRecord[] = [
    ...dailySpecs.map((spec, idx) => {
      if (spec.attStatus === 'Izin') {
        return {
          id: `SMP-REG-${idx + 1}`,
          employee_id: spec.id,
          tanggal: today,
          profile_mode: 'regular' as const,
          attendance_status: 'Izin' as const,
          work_type: 'daily' as const,
          jam_masuk_jadwal: '08:00',
          jam_pulang_jadwal: '17:00',
          lintas_hari: false,
          leave_note: spec.leaveNote || 'Izin disetujui atasan',
        };
      }
      return {
        id: `SMP-REG-${idx + 1}`,
        employee_id: spec.id,
        tanggal: today,
        profile_mode: 'regular' as const,
        attendance_status: spec.attStatus,
        work_type: 'daily' as const,
        jam_masuk_jadwal: '08:00',
        jam_pulang_jadwal: '17:00',
        lintas_hari: false,
        is_dinas_luar: Boolean(spec.isDinasLuar),
        ...(spec.isDinasLuar
          ? {
              dinas_luar_note: 'Penugasan lintas zona Cilegon',
              dinas_luar_location_label: spec.dinasLabel || spec.loc.nama_lokasi,
              dinas_luar_verified: true,
              dinas_luar_verified_by: dailySpecs[0].nama,
              dinas_luar_verified_at: buildIsoAtTodayTime(today, '08:20:00'),
            }
          : {}),
        check_in_time: spec.checkIn,
        check_in_iso: buildIsoAtTodayTime(today, spec.checkIn),
        check_in_photo: createDemoSvgDataUrl(
          'ABSENSI HARIAN',
          spec.nama,
          spec.loc.nama_lokasi,
          '#2563eb'
        ),
        check_in_lat: spec.loc.latitude,
        check_in_lng: spec.loc.longitude,
        check_in_location_name: spec.isDinasLuar
          ? `Dinas Luar: ${spec.dinasLabel}`
          : spec.loc.nama_lokasi,
        check_in_distance_m: spec.isDinasLuar ? 640 : 12 + idx * 3,
        check_in_radius_status: spec.isDinasLuar
          ? ('Di Luar Radius' as const)
          : ('Dalam Radius' as const),
        check_in_time_status: spec.timeStatus,
        ...(spec.checkOut
          ? {
              check_out_time: spec.checkOut,
              check_out_iso: buildIsoAtTodayTime(today, spec.checkOut),
              check_out_photo: createDemoSvgDataUrl(
                'CHECK-OUT',
                spec.nama,
                spec.loc.nama_lokasi,
                '#475569'
              ),
              check_out_lat: spec.loc.latitude,
              check_out_lng: spec.loc.longitude,
              check_out_location_name: spec.loc.nama_lokasi,
              check_out_distance_m: 10,
              check_out_radius_status: 'Dalam Radius' as const,
            }
          : {}),
      };
    }),
    ...shiftSpecs.map((spec, idx) => {
      const sh = shifts[spec.shiftIdx];
      return {
        id: `SMP-REG-${11 + idx}`,
        employee_id: spec.id,
        tanggal: today,
        profile_mode: 'regular' as const,
        attendance_status: spec.attStatus,
        work_type: 'shift' as const,
        shift_id: sh.id,
        nama_shift: sh.nama_shift,
        jam_masuk_jadwal: sh.jam_masuk,
        jam_pulang_jadwal: sh.jam_keluar,
        lintas_hari: sh.lintas_hari,
        is_dinas_luar: false,
        check_in_time: spec.checkIn,
        check_in_iso: buildIsoAtTodayTime(today, spec.checkIn),
        check_in_photo: createDemoSvgDataUrl(
          'ABSENSI SHIFT',
          spec.nama,
          spec.loc.nama_lokasi,
          '#0f172a'
        ),
        check_in_lat: spec.loc.latitude,
        check_in_lng: spec.loc.longitude,
        check_in_location_name: spec.loc.nama_lokasi,
        check_in_distance_m: 14 + idx * 4,
        check_in_radius_status: 'Dalam Radius' as const,
        check_in_time_status: spec.timeStatus,
        ...(spec.checkOut
          ? {
              check_out_time: spec.checkOut,
              check_out_iso: buildIsoAtTodayTime(today, spec.checkOut),
              check_out_photo: createDemoSvgDataUrl(
                'PULANG SHIFT',
                spec.nama,
                spec.loc.nama_lokasi,
                '#475569'
              ),
              check_out_lat: spec.loc.latitude,
              check_out_lng: spec.loc.longitude,
              check_out_location_name: spec.loc.nama_lokasi,
              check_out_distance_m: 8,
              check_out_radius_status: 'Dalam Radius' as const,
            }
          : {}),
      };
    }),
    {
      id: 'SMP-REG-Y1',
      employee_id: 'SMP-EMP-01',
      tanggal: yesterday,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'daily',
      jam_masuk_jadwal: '08:00',
      jam_pulang_jadwal: '17:00',
      lintas_hari: false,
      check_in_time: '07:50:00',
      check_in_iso: buildIsoAtTodayTime(yesterday, '07:50:00'),
      check_in_location_name: locations[0].nama_lokasi,
      check_in_distance_m: 10,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
      check_out_time: '17:04:00',
      check_out_iso: buildIsoAtTodayTime(yesterday, '17:04:00'),
    },
    {
      id: 'SMP-REG-Y2',
      employee_id: 'SMP-EMP-11',
      tanggal: yesterday,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'shift',
      shift_id: shifts[0].id,
      nama_shift: shifts[0].nama_shift,
      jam_masuk_jadwal: '07:00',
      jam_pulang_jadwal: '15:00',
      lintas_hari: false,
      check_in_time: '06:54:00',
      check_in_iso: buildIsoAtTodayTime(yesterday, '06:54:00'),
      check_in_location_name: locations[1].nama_lokasi,
      check_in_distance_m: 12,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
      check_out_time: '15:05:00',
      check_out_iso: buildIsoAtTodayTime(yesterday, '15:05:00'),
    },
  ];

  const eventAttendances: EventAttendanceRecord[] = [
    ...dailySpecs.slice(0, 6).map((spec, idx) => ({
      id: `SMP-EVA-D${idx + 1}`,
      event_id: 'SMP-EVT-01',
      employee_id: spec.id,
      tanggal: today,
      check_in_time: `07:${String(46 + idx * 2).padStart(2, '0')}:10`,
      check_in_iso: buildIsoAtTodayTime(
        today,
        `07:${String(46 + idx * 2).padStart(2, '0')}:10`
      ),
      photo: createDemoSvgDataUrl(
        'KEHADIRAN EVENT',
        spec.nama,
        'Briefing Pagi Operasional & K3',
        '#059669'
      ),
      lat: locations[0].latitude + idx * 0.0001,
      lng: locations[0].longitude - idx * 0.0001,
      distance_m: 8 + idx * 5,
      radius_status: 'Dalam Radius' as const,
      time_status:
        idx === 5 ? ('Hadir Terlambat' as const) : ('Hadir Tepat Waktu' as const),
    })),
    ...shiftSpecs.slice(0, 5).map((spec, idx) => ({
      id: `SMP-EVA-S${idx + 1}`,
      event_id: 'SMP-EVT-02',
      employee_id: spec.id,
      tanggal: today,
      check_in_time: `07:${String(1 + idx * 3).padStart(2, '0')}:20`,
      check_in_iso: buildIsoAtTodayTime(
        today,
        `07:${String(1 + idx * 3).padStart(2, '0')}:20`
      ),
      photo: createDemoSvgDataUrl(
        'APEL SHIFT',
        spec.nama,
        'Apel Serah Terima Shift',
        '#2563eb'
      ),
      lat: locations[1].latitude + idx * 0.0001,
      lng: locations[1].longitude - idx * 0.0001,
      distance_m: 10 + idx * 4,
      radius_status: 'Dalam Radius' as const,
      time_status:
        idx === 4 ? ('Hadir Terlambat' as const) : ('Hadir Tepat Waktu' as const),
    })),
  ];

  const gpsTracks: GpsTrackPoint[] = [];
  const allSpecs = [...dailySpecs, ...shiftSpecs];
  allSpecs.forEach((spec, eIdx) => {
    spec.wp.forEach((wp, wIdx) => {
      gpsTracks.push(
        createTrackPoint({
          id: `SMP-TRK-${eIdx + 1}-${wIdx + 1}`,
          employeeId: spec.id,
          lat: wp.lat,
          lng: wp.lng,
          dateKey: today,
          hhmmss: wp.time,
        })
      );
    });
  });

  const liveSpecs = allSpecs
    .filter(
      (s) =>
        s.liveOffsetMin !== undefined &&
        !s.checkOut &&
        s.wp.length > 0
    )
    .map((s) => {
      const last = s.wp[s.wp.length - 1];
      return {
        employeeId: s.id,
        lat: last.lat,
        lng: last.lng,
        offsetMinutes: s.liveOffsetMin!,
      };
    });
  gpsTracks.push(
    ...buildLiveAnchorPoints({
      prefix: 'SMP',
      now,
      employees: liveSpecs,
    })
  );

  const reportDefs: Array<{
    id: string;
    senderId: string;
    managerId: string;
    recipients: string[];
    title: string;
    desc: string;
    kategori: FieldReport['kategori'];
    res: FieldReport['resolution_status'];
    replySenderId: string;
    replySenderName: string;
    replyRole: string;
    replyMsg: string;
    waktu: string;
    loc: LocationPoint;
  }> = [
    {
      id: 'SMP-REP-01',
      senderId: 'SMP-EMP-03',
      managerId: 'SMP-EMP-01',
      recipients: ['SMP-EMP-01', 'SMP-EMP-02', 'SMP-EMP-05'],
      title: 'Pemeriksaan Jalur Akses & Marka Keselamatan Pos Ciwandan',
      desc: 'Ditemukan marka jalan arah keluar Pos Ciwandan memudar dan perlu pengecatan ulang sebelum pengiriman alat berat.',
      kategori: 'Insiden / Kendala',
      res: 'Terbuka',
      replySenderId: 'SMP-EMP-02',
      replySenderName: 'Nadia Safitri, S.T.',
      replyRole: 'Admin Event & K3',
      replyMsg: 'Sudah dicatat ke daftar tindak lanjut K3 harian.',
      waktu: '08:30:00',
      loc: locations[3],
    },
    {
      id: 'SMP-REP-02',
      senderId: 'SMP-EMP-14',
      managerId: 'SMP-EMP-11',
      recipients: ['SMP-EMP-11', 'SMP-EMP-12', 'SMP-EMP-13'],
      title: 'Antrean Truk Muat di Pintu Timbangan Terminal Merak',
      desc: 'Terdapat 5 unit kendaraan logistik menunggu pengecekan surat jalan pada pergantian shift pagi.',
      kategori: 'Insiden / Kendala',
      res: 'Sedang Diproses',
      replySenderId: 'SMP-EMP-11',
      replySenderName: 'Bima Sakti, S.T.',
      replyRole: 'Manager',
      replyMsg: 'Buka jalur antrean kedua dan koordinasi dengan petugas gudang Merak.',
      waktu: '09:15:00',
      loc: locations[2],
    },
    {
      id: 'SMP-REP-03',
      senderId: 'SMP-EMP-06',
      managerId: 'SMP-EMP-01',
      recipients: ['SMP-EMP-01', 'SMP-EMP-08'],
      title: 'Kalibrasi Sensor Tekanan Area Kawasan Industri Barat',
      desc: 'Pengecekan seluruh sensor jalur B1 telah selesai dilakukan dan hasil ukur berada di rentang normal.',
      kategori: 'Penyelesaian Tugas',
      res: 'Selesai',
      replySenderId: 'SMP-EMP-01',
      replySenderName: 'Ir. Aditya Nugroho',
      replyRole: 'Manager',
      replyMsg: 'Berita acara kalibrasi diterima dan disetujui.',
      waktu: '10:20:00',
      loc: locations[1],
    },
    {
      id: 'SMP-REP-04',
      senderId: 'SMP-EMP-13',
      managerId: 'SMP-EMP-11',
      recipients: ['SMP-EMP-11', 'SMP-EMP-15'],
      title: 'Peringatan Suhu Panel Distribusi Sektor Barat',
      desc: 'Panel distribusi utama mengalami kenaikan beban menjelang siang; kipas pendingin cadangan diaktifkan.',
      kategori: 'Insiden / Kendala',
      res: 'Sedang Diproses',
      replySenderId: 'SMP-EMP-11',
      replySenderName: 'Bima Sakti, S.T.',
      replyRole: 'Manager',
      replyMsg: 'Pantau suhu tiap 30 menit hingga serah terima ke Shift Sore.',
      waktu: '11:05:00',
      loc: locations[1],
    },
    {
      id: 'SMP-REP-05',
      senderId: 'SMP-EMP-18',
      managerId: 'SMP-EMP-11',
      recipients: ['SMP-EMP-11', 'SMP-EMP-12'],
      title: 'Serah Terima Log Operasional Shift Malam Lintas Hari',
      desc: 'Seluruh pos pengawasan dalam kondisi aman terkendali selama shift malam 23:00–07:00.',
      kategori: 'Penyelesaian Tugas',
      res: 'Selesai',
      replySenderId: 'SMP-EMP-12',
      replySenderName: 'Tegar Santoso',
      replyRole: 'Koordinator Shift',
      replyMsg: 'Log serah terima shift malam sudah diverifikasi tim pagi.',
      waktu: '07:05:00',
      loc: locations[3],
    },
    {
      id: 'SMP-REP-06',
      senderId: 'SMP-EMP-07',
      managerId: 'SMP-EMP-01',
      recipients: ['SMP-EMP-01', 'SMP-EMP-09'],
      title: 'Penambahan Stok APD Helm & Rompi di Gudang Barat',
      desc: 'Permintaan penambahan 15 set rompi reflektif untuk tim lapangan jadwal harian dan shift.',
      kategori: 'Insiden / Kendala',
      res: 'Terbuka',
      replySenderId: 'SMP-EMP-01',
      replySenderName: 'Ir. Aditya Nugroho',
      replyRole: 'Manager',
      replyMsg: 'Diteruskan ke bagian pengadaan untuk distribusi hari ini.',
      waktu: '11:45:00',
      loc: locations[1],
    },
  ];

  const fieldReports: FieldReport[] = reportDefs.map((r, idx) => {
    const img = createDemoSvgDataUrl(
      r.res.toUpperCase(),
      r.title.slice(0, 32),
      r.loc.nama_lokasi,
      r.res === 'Selesai' ? '#059669' : r.res === 'Sedang Diproses' ? '#2563eb' : '#d97706'
    );
    return {
      id: r.id,
      employee_id: r.senderId,
      manager_id: r.managerId,
      recipient_ids: r.recipients,
      kategori: r.kategori,
      title: r.title,
      description: r.desc,
      photo: img,
      photos: [img],
      lat: r.loc.latitude,
      lng: r.loc.longitude,
      tanggal: today,
      waktu: r.waktu,
      created_iso: buildIsoAtTodayTime(today, r.waktu),
      status: r.res === 'Terbuka' ? 'Belum Dibaca' : 'Sudah Ditinjau',
      resolution_status: r.res,
      ...(r.res !== 'Terbuka'
        ? {
            status_updated_by: r.replySenderName,
            status_updated_at: buildIsoAtTodayTime(today, '11:50:00'),
            manager_note: r.replyMsg,
            reviewed_at: buildIsoAtTodayTime(today, '11:50:00'),
          }
        : {}),
      replies: [
        {
          id: `SMP-RPL-${idx + 1}`,
          report_id: r.id,
          sender_id: r.replySenderId,
          sender_name: r.replySenderName,
          sender_role_label: r.replyRole,
          message: r.replyMsg,
          created_at: `${today} 11:50:00`,
          created_iso: buildIsoAtTodayTime(today, '11:50:00'),
        },
      ],
      read_by_ids: [r.senderId, r.managerId, r.replySenderId],
    };
  });

  const store: Omit<AttendanceStoreData, 'gpsAdaptiveConfig'> = {
    adminUsers,
    levels,
    locations,
    shifts,
    employees,
    schedules,
    regularAttendances,
    events,
    eventAttendances,
    fieldReports,
    trackingGroups,
    gpsTracks,
  };

  return {
    meta,
    store,
    schedules,
    demoPassword: DEMO_ACCOUNT_PASSWORD,
    modelSummary: computeDemoPresetModelSummary(store),
    sampleAccounts: [
      {
        roleLabel: 'Manager Harian',
        nama: dailySpecs[0].nama,
        identifier: dailySpecs[0].id,
        email: `${dailySpecs[0].id.toLowerCase()}@cilegon-demo.id`,
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Manager Shift',
        nama: shiftSpecs[0].nama,
        identifier: shiftSpecs[0].id,
        email: `${shiftSpecs[0].id.toLowerCase()}@cilegon-demo.id`,
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Admin Event & K3',
        nama: dailySpecs[1].nama,
        identifier: dailySpecs[1].id,
        email: `${dailySpecs[1].id.toLowerCase()}@cilegon-demo.id`,
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Karyawan Shift',
        nama: shiftSpecs[2].nama,
        identifier: shiftSpecs[2].id,
        email: `${shiftSpecs[2].id.toLowerCase()}@cilegon-demo.id`,
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Admin GPS (gps_admin)',
        nama: adminUsers[0].nama,
        identifier: adminUsers[0].username,
        email: adminUsers[0].email,
        password: DEMO_ACCOUNT_PASSWORD,
      },
    ],
  };
}

function buildPerusahaanProyekPreset(now: Date): BuiltDemoPreset {
  const today = getTodayDateKey(now);
  const yesterday = getOffsetDateKey(-1);
  const prefix = 'PRJ';
  const meta = DEMO_PRESET_METAS.find((m) => m.id === 'perusahaan_proyek')!;

  const locations: LocationPoint[] = [
    {
      id: 'LOC-PRJ-BASECAMP',
      nama_lokasi: 'Basecamp & Pos Administrasi Proyek',
      alamat: 'Jl. Lingkar Selatan KM 4, Cilegon, Banten',
      latitude: -6.02685,
      longitude: 106.0482,
      radius_meter: 150,
    },
    {
      id: 'LOC-PRJ-ZONA-A',
      nama_lokasi: 'Site Proyek Zona A (Struktur / Sipil / Instalasi)',
      alamat: 'Kawasan Industri Krakatau Blok A2, Cilegon, Banten',
      latitude: -6.0124,
      longitude: 106.0085,
      radius_meter: 220,
    },
    {
      id: 'LOC-PRJ-ZONA-B',
      nama_lokasi: 'Site Proyek Zona B (Mekanikal / Elektrikal / Piping)',
      alamat: 'Zona EPC Ciwandan Sektor B4, Cilegon, Banten',
      latitude: -6.0238,
      longitude: 105.9862,
      radius_meter: 220,
    },
    {
      id: 'LOC-PRJ-STAGING',
      nama_lokasi: 'Area Staging Material & Gudang Proyek',
      alamat: 'Jl. Akses Pelabuhan & Logistik Material, Cilegon, Banten',
      latitude: -6.0049,
      longitude: 106.0274,
      radius_meter: 180,
    },
  ];

  const levels: EmployeeLevel[] = [
    {
      id: 'LVL-PRJ-PM',
      nama_level: 'Project Manager / Site Manager',
      toleransi_menit: 20,
    },
    {
      id: 'LVL-PRJ-ENG',
      nama_level: 'Site Engineer / Supervisor Lapangan',
      toleransi_menit: 10,
    },
    {
      id: 'LVL-PRJ-FRN',
      nama_level: 'Mandor / Foreman',
      toleransi_menit: 5,
    },
    {
      id: 'LVL-PRJ-TEK',
      nama_level: 'Pekerja / Teknisi Proyek',
      toleransi_menit: 5,
    },
  ];

  const shifts = buildStandardShifts(prefix);

  // Matriks agar setiap 4 lokasi proyek tepat memiliki 10 karyawan:
  // Basecamp (0..9), Zona A (5..14), Zona B (10..19), Staging (0..4 & 15..19)
  const getProjectLocIds = (idx: number): string[] => {
    const ids: string[] = [];
    if (idx >= 0 && idx <= 9) ids.push('LOC-PRJ-BASECAMP');
    if (idx >= 5 && idx <= 14) ids.push('LOC-PRJ-ZONA-A');
    if (idx >= 10 && idx <= 19) ids.push('LOC-PRJ-ZONA-B');
    if ((idx >= 0 && idx <= 4) || (idx >= 15 && idx <= 19)) {
      ids.push('LOC-PRJ-STAGING');
    }
    return ids;
  };

  // 10 karyawan Jadwal Harian (index 0..9 -> GRP-PRJ-SURVEY)
  const dailyProjectEmployees: Employee[] = [
    {
      id_karyawan: 'PRJ-MGR-01',
      nama: 'Ir. Hendra Wijaya',
      jabatan: 'Site Manager Proyek',
      departemen: 'Manajemen Proyek EPC',
      level_id: 'LVL-PRJ-PM',
      allowed_location_ids: getProjectLocIds(0),
      is_admin_event: false,
      base_role: 'manager',
      email: 'hendra.wijaya@proyek-cilegon.id',
      no_hp: '0812-8801-1001',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: ['GRP-PRJ-SURVEY', 'GRP-PRJ-KRU'],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-02',
      nama: 'Rizky Pratama, S.T.',
      jabatan: 'Site Engineer & HSE Officer',
      departemen: 'Engineering & HSE',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(1),
      is_admin_event: true,
      base_role: 'employee',
      email: 'rizky.pratama@proyek-cilegon.id',
      no_hp: '0812-8801-1002',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: ['GRP-PRJ-SURVEY'],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-03',
      nama: 'Nadia Kusuma',
      jabatan: 'Surveyor Lapangan',
      departemen: 'Survey & QA/QC',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(2),
      is_admin_event: false,
      base_role: 'employee',
      email: 'nadia.kusuma@proyek-cilegon.id',
      no_hp: '0812-8801-1003',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-LOG-06',
      nama: 'Fajar Ramadhan',
      jabatan: 'Koordinator Staging & Material',
      departemen: 'Logistik Proyek',
      level_id: 'LVL-PRJ-FRN',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(3),
      is_admin_event: false,
      base_role: 'employee',
      email: 'fajar.ramadhan@proyek-cilegon.id',
      no_hp: '0812-8801-1006',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-08',
      nama: 'Arif Rahman Hakim',
      jabatan: 'QA/QC Civil Inspector',
      departemen: 'Survey & QA/QC',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(4),
      is_admin_event: false,
      base_role: 'employee',
      email: 'arif.hakim@proyek-cilegon.id',
      no_hp: '0812-8801-1008',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-09',
      nama: 'Sinta Dewi Lestari',
      jabatan: 'Project Control & Planner',
      departemen: 'Manajemen Proyek EPC',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(5),
      is_admin_event: false,
      base_role: 'employee',
      email: 'sinta.lestari@proyek-cilegon.id',
      no_hp: '0812-8801-1009',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-10',
      nama: 'Ilham Saputra, S.T.',
      jabatan: 'HSE Inspector Zona A',
      departemen: 'Engineering & HSE',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(6),
      is_admin_event: false,
      base_role: 'employee',
      email: 'ilham.saputra@proyek-cilegon.id',
      no_hp: '0812-8801-1010',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-11',
      nama: 'Yoga Pratama',
      jabatan: 'Asisten Surveyor Geodesi',
      departemen: 'Survey & QA/QC',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(7),
      is_admin_event: false,
      base_role: 'employee',
      email: 'yoga.pratama@proyek-cilegon.id',
      no_hp: '0812-8801-1011',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-12',
      nama: 'Rina Puspitasari',
      jabatan: 'Document Controller Proyek',
      departemen: 'Manajemen Proyek EPC',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(8),
      is_admin_event: false,
      base_role: 'employee',
      email: 'rina.puspita@proyek-cilegon.id',
      no_hp: '0812-8801-1012',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-ENG-13',
      nama: 'Bayu Segara',
      jabatan: 'Supervisor Material & Alat',
      departemen: 'Logistik Proyek',
      level_id: 'LVL-PRJ-ENG',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(9),
      is_admin_event: false,
      base_role: 'employee',
      email: 'bayu.segara@proyek-cilegon.id',
      no_hp: '0812-8801-1013',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'daily',
      profile_mode: 'regular',
    },
  ];

  // 10 karyawan Jadwal Shift (index 10..19 -> GRP-PRJ-KRU)
  const shiftProjectEmployees: Employee[] = [
    {
      id_karyawan: 'PRJ-FRN-04',
      nama: 'Bambang Sutrisno',
      jabatan: 'Mandor / Foreman Sipil',
      departemen: 'Konstruksi Sipil Zona A',
      level_id: 'LVL-PRJ-FRN',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(10),
      is_admin_event: false,
      base_role: 'employee',
      email: 'bambang.sutrisno@proyek-cilegon.id',
      no_hp: '0812-8801-1004',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[0].id, shifts[1].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-TEK-05',
      nama: 'Dedi Kurniawan',
      jabatan: 'Teknisi Mekanikal & Piping',
      departemen: 'MEP & Piping Zona B',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(11),
      is_admin_event: false,
      base_role: 'employee',
      email: 'dedi.kurniawan@proyek-cilegon.id',
      no_hp: '0812-8801-1005',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: shifts.map((s) => s.id),
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-SHF-07',
      nama: 'Wahyu Hidayat',
      jabatan: 'Teknisi Turnaround Shift Malam',
      departemen: 'Turnaround & Shutdown',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(12),
      is_admin_event: false,
      base_role: 'employee',
      email: 'wahyu.hidayat@proyek-cilegon.id',
      no_hp: '0812-8801-1007',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[2].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-FRN-14',
      nama: 'Slamet Riyadi',
      jabatan: 'Foreman Piping & Welding',
      departemen: 'MEP & Piping Zona B',
      level_id: 'LVL-PRJ-FRN',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(13),
      is_admin_event: false,
      base_role: 'employee',
      email: 'slamet.riyadi@proyek-cilegon.id',
      no_hp: '0812-8801-1014',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[0].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-TEK-15',
      nama: 'Rudianto Siregar',
      jabatan: 'Rigger & Crane Signalman',
      departemen: 'Konstruksi Sipil Zona A',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(14),
      is_admin_event: false,
      base_role: 'employee',
      email: 'rudianto.siregar@proyek-cilegon.id',
      no_hp: '0812-8801-1015',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[0].id, shifts[1].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-TEK-16',
      nama: 'Ahmad Fauzi',
      jabatan: 'Welder 6G Zona B',
      departemen: 'MEP & Piping Zona B',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(15),
      is_admin_event: false,
      base_role: 'employee',
      email: 'ahmad.fauzi@proyek-cilegon.id',
      no_hp: '0812-8801-1016',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[1].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-TEK-17',
      nama: 'Hendra Permadi',
      jabatan: 'Scaffolder Bersertifikat',
      departemen: 'Konstruksi Sipil Zona A',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(16),
      is_admin_event: false,
      base_role: 'employee',
      email: 'hendra.permadi@proyek-cilegon.id',
      no_hp: '0812-8801-1017',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[1].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-TEK-18',
      nama: 'Joko Prasetyo',
      jabatan: 'Teknisi Elektrikal Proyek',
      departemen: 'MEP & Piping Zona B',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(17),
      is_admin_event: false,
      base_role: 'employee',
      email: 'joko.prasetyo@proyek-cilegon.id',
      no_hp: '0812-8801-1018',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[1].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-SHF-19',
      nama: 'Teguh Santoso',
      jabatan: 'Operator Pompa Dewatering Malam',
      departemen: 'Turnaround & Shutdown',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(18),
      is_admin_event: false,
      base_role: 'employee',
      email: 'teguh.santoso@proyek-cilegon.id',
      no_hp: '0812-8801-1019',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[2].id],
      profile_mode: 'regular',
    },
    {
      id_karyawan: 'PRJ-SHF-20',
      nama: 'Mulyono',
      jabatan: 'Teknisi Isolasi & Shutdown Malam',
      departemen: 'Turnaround & Shutdown',
      level_id: 'LVL-PRJ-TEK',
      manager_id: 'PRJ-MGR-01',
      allowed_location_ids: getProjectLocIds(19),
      is_admin_event: false,
      base_role: 'employee',
      email: 'mulyono@proyek-cilegon.id',
      no_hp: '0812-8801-1020',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: true,
      monitored_group_ids: [],
      work_type: 'shift',
      allowed_shift_ids: [shifts[2].id],
      profile_mode: 'regular',
    },
  ];

  const employees: Employee[] = [
    ...dailyProjectEmployees,
    ...shiftProjectEmployees,
  ];

  const schedules: EmployeeSchedule[] = employees.map((emp) => {
    if (emp.work_type === 'daily') {
      return makeSchedule(
        emp,
        '07:30',
        '16:30',
        'Jadwal Harian Proyek (07:30 - 16:30)'
      );
    }
    const onlyNight = (emp.allowed_shift_ids || []).every(
      (id) => id === shifts[2].id
    );
    const onlyAfternoon = (emp.allowed_shift_ids || []).every(
      (id) => id === shifts[1].id
    );
    if (onlyNight) {
      return makeSchedule(
        emp,
        '23:00',
        '07:00',
        'Shift Malam Turnaround (23:00 - 07:00)'
      );
    }
    if (onlyAfternoon) {
      return makeSchedule(emp, '15:00', '23:00', 'Shift Sore Proyek (15:00 - 23:00)');
    }
    return makeSchedule(emp, '07:00', '15:00', 'Shift Proyek 3 Regu');
  });

  const trackingGroups: TrackingGroup[] = [
    {
      id: 'GRP-PRJ-SURVEY',
      nama_group: 'Tim Survey & Pengawas Proyek',
      deskripsi:
        'Pemantauan pergerakan 10 personil Site Manager, Site Engineer, QA/QC, dan Tim Survey lintas zona proyek.',
      tipe_konteks: 'attendance',
      member_ids: dailyProjectEmployees.map((e) => e.id_karyawan),
      schedule_windows: [
        {
          mode: 'days',
          active_days: ALL_DAYS,
          start_time: '00:00',
          end_time: '23:59',
          out_of_schedule_rule: 'allow_with_label',
        },
      ],
    },
    {
      id: 'GRP-PRJ-KRU',
      nama_group: 'Kru Lapangan & Logistik Material',
      deskripsi:
        'Pemantauan 10 personil Mandor Sipil, Teknisi Piping, Rigger, dan Shift Turnaround proyek.',
      tipe_konteks: 'attendance',
      member_ids: shiftProjectEmployees.map((e) => e.id_karyawan),
      schedule_windows: [
        {
          mode: 'days',
          active_days: ALL_DAYS,
          start_time: '00:00',
          end_time: '23:59',
          out_of_schedule_rule: 'allow_with_label',
        },
      ],
    },
  ];

  const adminUsers: AdminUser[] = [
    {
      id: 'ADM-GPS-PRJ',
      username: 'hse_proyek',
      nama: 'Site Control / HSE Monitoring',
      jabatan: 'Admin GPS & HSE Proyek (gps_admin)',
      email: 'hse.proyek@proyek-cilegon.id',
      password: '',
      status_akun: 'Aktif',
      role: 'gps_admin',
      monitored_group_ids: ['GRP-PRJ-SURVEY', 'GRP-PRJ-KRU'],
    },
  ];

  const events: CompanyEvent[] = [
    {
      id: 'EVT-PRJ-TBM',
      nama_event: 'Toolbox Meeting & Daily Safety Briefing Proyek',
      deskripsi:
        'Koordinasi harian rencana kerja Zona A & Zona B, pengecekan APD lengkap, izin kerja panas (hot work permit), dan jalur alat berat.',
      tanggal: today,
      jam_mulai: '07:30',
      jam_selesai: '09:00',
      nama_lokasi_event: 'Basecamp & Pos Administrasi Proyek',
      latitude: -6.02685,
      longitude: 106.0482,
      radius_meter: 180,
      toleransi_menit: 10,
      status_event: 'Aktif',
      participant_ids: dailyProjectEmployees.map((e) => e.id_karyawan),
      created_by: 'PRJ-ENG-02',
    },
    {
      id: 'EVT-PRJ-SFT',
      nama_event: 'Pre-Shift Safety Talk Kru Lapangan Zona A & B',
      deskripsi:
        'Briefing keselamatan pekerjaan ketinggian, pengangkatan crane, dan izin kerja shift.',
      tanggal: today,
      jam_mulai: '07:00',
      jam_selesai: '08:15',
      nama_lokasi_event: locations[1].nama_lokasi,
      latitude: locations[1].latitude,
      longitude: locations[1].longitude,
      radius_meter: 220,
      toleransi_menit: 10,
      status_event: 'Aktif',
      participant_ids: shiftProjectEmployees.map((e) => e.id_karyawan),
      created_by: 'PRJ-ENG-02',
    },
  ];

  const regPhoto = (nama: string, loc: string) =>
    createDemoSvgDataUrl('SELFIE ABSENSI', nama, loc, '#2563eb');
  const evtPhoto = (nama: string) =>
    createDemoSvgDataUrl(
      'TOOLBOX MEETING',
      nama,
      'Daily Safety Briefing Proyek',
      '#059669'
    );

  const regularAttendances: RegularAttendanceRecord[] = [
    {
      id: 'REG-PRJ-01',
      employee_id: 'PRJ-MGR-01',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'daily',
      jam_masuk_jadwal: '07:30',
      jam_pulang_jadwal: '16:30',
      lintas_hari: false,
      is_dinas_luar: false,
      check_in_time: '07:18:10',
      check_in_iso: buildIsoAtTodayTime(today, '07:18:10'),
      check_in_photo: regPhoto('Ir. Hendra Wijaya', 'Basecamp Proyek'),
      check_in_lat: -6.0269,
      check_in_lng: 106.04815,
      check_in_location_name: 'Basecamp & Pos Administrasi Proyek',
      check_in_distance_m: 8,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
    },
    {
      id: 'REG-PRJ-02',
      employee_id: 'PRJ-ENG-02',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'daily',
      jam_masuk_jadwal: '07:30',
      jam_pulang_jadwal: '16:30',
      lintas_hari: false,
      is_dinas_luar: false,
      check_in_time: '07:24:35',
      check_in_iso: buildIsoAtTodayTime(today, '07:24:35'),
      check_in_photo: regPhoto('Rizky Pratama, S.T.', 'Site Proyek Zona A'),
      check_in_lat: -6.0125,
      check_in_lng: 106.0086,
      check_in_location_name: 'Site Proyek Zona A (Struktur / Sipil / Instalasi)',
      check_in_distance_m: 15,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
    },
    {
      id: 'REG-PRJ-03',
      employee_id: 'PRJ-ENG-03',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Dinas Luar',
      work_type: 'daily',
      jam_masuk_jadwal: '07:30',
      jam_pulang_jadwal: '16:30',
      lintas_hari: false,
      is_dinas_luar: true,
      dinas_luar_note: 'Pengukuran elevasi jalur pipa penghubung Zona A ke Zona B',
      dinas_luar_location_label: 'Koridor Pipa Antar-Zona Cilegon',
      dinas_luar_verified: true,
      dinas_luar_verified_by: 'Ir. Hendra Wijaya',
      dinas_luar_verified_at: buildIsoAtTodayTime(today, '08:05:00'),
      check_in_time: '07:36:12',
      check_in_iso: buildIsoAtTodayTime(today, '07:36:12'),
      check_in_photo: regPhoto('Nadia Kusuma', 'Koridor Pipa Antar-Zona'),
      check_in_lat: -6.0178,
      check_in_lng: 105.9985,
      check_in_location_name: 'Dinas Luar: Koridor Pipa Antar-Zona Cilegon',
      check_in_distance_m: 840,
      check_in_radius_status: 'Di Luar Radius',
      check_in_time_status: 'Terlambat (Dalam Toleransi)',
    },
    {
      id: 'REG-PRJ-04',
      employee_id: 'PRJ-FRN-04',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'shift',
      shift_id: shifts[0].id,
      nama_shift: shifts[0].nama_shift,
      jam_masuk_jadwal: '07:00',
      jam_pulang_jadwal: '15:00',
      lintas_hari: false,
      is_dinas_luar: false,
      check_in_time: '06:55:42',
      check_in_iso: buildIsoAtTodayTime(today, '06:55:42'),
      check_in_photo: regPhoto('Bambang Sutrisno', 'Site Proyek Zona A'),
      check_in_lat: -6.01225,
      check_in_lng: 106.00835,
      check_in_location_name: 'Site Proyek Zona A (Struktur / Sipil / Instalasi)',
      check_in_distance_m: 23,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
    },
    {
      id: 'REG-PRJ-05',
      employee_id: 'PRJ-TEK-05',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Terlambat',
      work_type: 'shift',
      shift_id: shifts[0].id,
      nama_shift: shifts[0].nama_shift,
      jam_masuk_jadwal: '07:00',
      jam_pulang_jadwal: '15:00',
      lintas_hari: false,
      is_dinas_luar: false,
      check_in_time: '08:12:20',
      check_in_iso: buildIsoAtTodayTime(today, '08:12:20'),
      check_in_photo: regPhoto('Dedi Kurniawan', 'Site Proyek Zona B'),
      check_in_lat: -6.02395,
      check_in_lng: 105.9863,
      check_in_location_name: 'Site Proyek Zona B (Mekanikal / Elektrikal / Piping)',
      check_in_distance_m: 20,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Terlambat (Melewati Toleransi)',
    },
    {
      id: 'REG-PRJ-06',
      employee_id: 'PRJ-LOG-06',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'daily',
      jam_masuk_jadwal: '07:30',
      jam_pulang_jadwal: '16:30',
      lintas_hari: false,
      is_dinas_luar: false,
      check_in_time: '07:22:08',
      check_in_iso: buildIsoAtTodayTime(today, '07:22:08'),
      check_in_photo: regPhoto('Fajar Ramadhan', 'Area Staging Material'),
      check_in_lat: -6.00485,
      check_in_lng: 106.02735,
      check_in_location_name: 'Area Staging Material & Gudang Proyek',
      check_in_distance_m: 8,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
      check_out_time: '12:55:00',
      check_out_iso: buildIsoAtTodayTime(today, '12:55:00'),
      check_out_photo: regPhoto('Fajar Ramadhan (Check-Out)', 'Area Staging Material'),
      check_out_lat: -6.00492,
      check_out_lng: 106.02744,
      check_out_location_name: 'Area Staging Material & Gudang Proyek',
      check_out_distance_m: 5,
      check_out_radius_status: 'Dalam Radius',
    },
    {
      id: 'REG-PRJ-07',
      employee_id: 'PRJ-SHF-07',
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'shift',
      shift_id: shifts[2].id,
      nama_shift: shifts[2].nama_shift,
      jam_masuk_jadwal: '23:00',
      jam_pulang_jadwal: '07:00',
      lintas_hari: true,
      is_dinas_luar: false,
      check_in_time: '00:05:10',
      check_in_iso: buildIsoAtTodayTime(today, '00:05:10'),
      check_in_photo: regPhoto('Wahyu Hidayat', 'Site Proyek Zona B'),
      check_in_lat: -6.02382,
      check_in_lng: 105.98622,
      check_in_location_name: 'Site Proyek Zona B (Mekanikal / Elektrikal / Piping)',
      check_in_distance_m: 3,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
      check_out_time: '07:06:15',
      check_out_iso: buildIsoAtTodayTime(today, '07:06:15'),
      check_out_photo: regPhoto('Wahyu Hidayat (Pulang Shift Malam)', 'Site Proyek Zona B'),
      check_out_lat: -6.0238,
      check_out_lng: 105.9862,
      check_out_location_name: 'Site Proyek Zona B (Mekanikal / Elektrikal / Piping)',
      check_out_distance_m: 0,
      check_out_radius_status: 'Dalam Radius',
    },
    // Tambahan absensi untuk karyawan ke-8..20 hari ini
    ...dailyProjectEmployees.slice(4).map((emp, i) => ({
      id: `REG-PRJ-${8 + i}`,
      employee_id: emp.id_karyawan,
      tanggal: today,
      profile_mode: 'regular' as const,
      attendance_status: i === 5 ? ('Izin' as const) : ('Hadir' as const),
      work_type: 'daily' as const,
      jam_masuk_jadwal: '07:30',
      jam_pulang_jadwal: '16:30',
      lintas_hari: false,
      ...(i === 5
        ? { leave_note: 'Izin keperluan administrasi keluarga' }
        : {
            is_dinas_luar: false,
            check_in_time: `07:${String(20 + i * 2).padStart(2, '0')}:10`,
            check_in_iso: buildIsoAtTodayTime(
              today,
              `07:${String(20 + i * 2).padStart(2, '0')}:10`
            ),
            check_in_photo: regPhoto(emp.nama, locations[i % 2].nama_lokasi),
            check_in_lat: locations[i % 2].latitude,
            check_in_lng: locations[i % 2].longitude,
            check_in_location_name: locations[i % 2].nama_lokasi,
            check_in_distance_m: 12 + i * 3,
            check_in_radius_status: 'Dalam Radius' as const,
            check_in_time_status: 'Tepat Waktu' as const,
          }),
    })),
    ...shiftProjectEmployees.slice(3).map((emp, i) => {
      const isNight = emp.allowed_shift_ids?.includes(shifts[2].id);
      const isAfternoon = emp.allowed_shift_ids?.includes(shifts[1].id);
      const sh = isNight ? shifts[2] : isAfternoon ? shifts[1] : shifts[0];
      const loc = locations[1 + (i % 3)];
      return {
        id: `REG-PRJ-S${14 + i}`,
        employee_id: emp.id_karyawan,
        tanggal: today,
        profile_mode: 'regular' as const,
        attendance_status: 'Hadir' as const,
        work_type: 'shift' as const,
        shift_id: sh.id,
        nama_shift: sh.nama_shift,
        jam_masuk_jadwal: sh.jam_masuk,
        jam_pulang_jadwal: sh.jam_keluar,
        lintas_hari: sh.lintas_hari,
        is_dinas_luar: false,
        check_in_time: isNight ? '00:04:00' : isAfternoon ? '14:54:00' : '06:55:00',
        check_in_iso: buildIsoAtTodayTime(
          today,
          isNight ? '00:04:00' : isAfternoon ? '14:54:00' : '06:55:00'
        ),
        check_in_photo: regPhoto(emp.nama, loc.nama_lokasi),
        check_in_lat: loc.latitude,
        check_in_lng: loc.longitude,
        check_in_location_name: loc.nama_lokasi,
        check_in_distance_m: 10 + i * 4,
        check_in_radius_status: 'Dalam Radius' as const,
        check_in_time_status: 'Tepat Waktu' as const,
        ...(isNight
          ? {
              check_out_time: '07:05:00',
              check_out_iso: buildIsoAtTodayTime(today, '07:05:00'),
              check_out_photo: regPhoto(`${emp.nama} (Pulang)`, loc.nama_lokasi),
              check_out_lat: loc.latitude,
              check_out_lng: loc.longitude,
              check_out_location_name: loc.nama_lokasi,
              check_out_distance_m: 8,
              check_out_radius_status: 'Dalam Radius' as const,
            }
          : {}),
      };
    }),
    {
      id: 'REG-PRJ-Y1',
      employee_id: 'PRJ-MGR-01',
      tanggal: yesterday,
      profile_mode: 'regular',
      attendance_status: 'Hadir',
      work_type: 'daily',
      jam_masuk_jadwal: '07:30',
      jam_pulang_jadwal: '16:30',
      lintas_hari: false,
      check_in_time: '07:20:00',
      check_in_iso: buildIsoAtTodayTime(yesterday, '07:20:00'),
      check_in_location_name: 'Basecamp & Pos Administrasi Proyek',
      check_in_distance_m: 12,
      check_in_radius_status: 'Dalam Radius',
      check_in_time_status: 'Tepat Waktu',
      check_out_time: '17:10:00',
      check_out_iso: buildIsoAtTodayTime(yesterday, '17:10:00'),
    },
  ];

  const eventAttendances: EventAttendanceRecord[] = [
    {
      id: 'EVA-PRJ-01',
      event_id: 'EVT-PRJ-TBM',
      employee_id: 'PRJ-MGR-01',
      tanggal: today,
      check_in_time: '07:28:15',
      check_in_iso: buildIsoAtTodayTime(today, '07:28:15'),
      photo: evtPhoto('Ir. Hendra Wijaya'),
      lat: -6.02686,
      lng: 106.04818,
      distance_m: 3,
      radius_status: 'Dalam Radius',
      time_status: 'Hadir Tepat Waktu',
    },
    {
      id: 'EVA-PRJ-02',
      event_id: 'EVT-PRJ-TBM',
      employee_id: 'PRJ-ENG-02',
      tanggal: today,
      check_in_time: '07:31:05',
      check_in_iso: buildIsoAtTodayTime(today, '07:31:05'),
      photo: evtPhoto('Rizky Pratama, S.T.'),
      lat: -6.02682,
      lng: 106.04824,
      distance_m: 6,
      radius_status: 'Dalam Radius',
      time_status: 'Hadir Tepat Waktu',
    },
    {
      id: 'EVA-PRJ-03',
      event_id: 'EVT-PRJ-SFT',
      employee_id: 'PRJ-FRN-04',
      tanggal: today,
      check_in_time: '07:12:40',
      check_in_iso: buildIsoAtTodayTime(today, '07:12:40'),
      photo: evtPhoto('Bambang Sutrisno'),
      lat: -6.0124,
      lng: 106.0085,
      distance_m: 16,
      radius_status: 'Dalam Radius',
      time_status: 'Hadir Terlambat',
    },
  ];

  // Rute historis & titik snapshot (07:45, 10:00, 13:30) + titik live terbaru
  const gpsTracks: GpsTrackPoint[] = [
    createTrackPoint({ id: 'TRK-PRJ-M01', employeeId: 'PRJ-MGR-01', lat: -6.02685, lng: 106.0482, dateKey: today, hhmmss: '07:20:00', source: 'event', eventId: 'EVT-PRJ-TBM' }),
    createTrackPoint({ id: 'TRK-PRJ-M02', employeeId: 'PRJ-MGR-01', lat: -6.0215, lng: 106.0345, dateKey: today, hhmmss: '07:40:00' }),
    createTrackPoint({ id: 'TRK-PRJ-M03', employeeId: 'PRJ-MGR-01', lat: -6.0124, lng: 106.0085, dateKey: today, hhmmss: '09:56:00' }),
    createTrackPoint({ id: 'TRK-PRJ-M04', employeeId: 'PRJ-MGR-01', lat: -6.0238, lng: 105.9862, dateKey: today, hhmmss: '13:26:00' }),

    createTrackPoint({ id: 'TRK-PRJ-E01', employeeId: 'PRJ-ENG-02', lat: -6.0124, lng: 106.0085, dateKey: today, hhmmss: '07:26:00' }),
    createTrackPoint({ id: 'TRK-PRJ-E02', employeeId: 'PRJ-ENG-02', lat: -6.02685, lng: 106.0482, dateKey: today, hhmmss: '07:38:00', source: 'event', eventId: 'EVT-PRJ-TBM' }),
    createTrackPoint({ id: 'TRK-PRJ-E03', employeeId: 'PRJ-ENG-02', lat: -6.0121, lng: 106.0089, dateKey: today, hhmmss: '09:54:00' }),
    createTrackPoint({ id: 'TRK-PRJ-E04', employeeId: 'PRJ-ENG-02', lat: -6.0235, lng: 105.9868, dateKey: today, hhmmss: '13:28:00' }),

    createTrackPoint({ id: 'TRK-PRJ-S01', employeeId: 'PRJ-ENG-03', lat: -6.0178, lng: 105.9985, dateKey: today, hhmmss: '07:37:00' }),
    createTrackPoint({ id: 'TRK-PRJ-S02', employeeId: 'PRJ-ENG-03', lat: -6.0188, lng: 105.9971, dateKey: today, hhmmss: '09:58:00' }),
    createTrackPoint({ id: 'TRK-PRJ-S03', employeeId: 'PRJ-ENG-03', lat: -6.0212, lng: 105.9918, dateKey: today, hhmmss: '13:22:00' }),

    createTrackPoint({ id: 'TRK-PRJ-F01', employeeId: 'PRJ-FRN-04', lat: -6.0123, lng: 106.0084, dateKey: today, hhmmss: '07:05:00' }),
    createTrackPoint({ id: 'TRK-PRJ-F02', employeeId: 'PRJ-FRN-04', lat: -6.0126, lng: 106.0082, dateKey: today, hhmmss: '09:50:00' }),
    createTrackPoint({ id: 'TRK-PRJ-F03', employeeId: 'PRJ-FRN-04', lat: -6.0129, lng: 106.0091, dateKey: today, hhmmss: '13:20:00' }),

    createTrackPoint({ id: 'TRK-PRJ-T01', employeeId: 'PRJ-TEK-05', lat: -6.0242, lng: 105.9868, dateKey: today, hhmmss: '09:58:00' }),
    createTrackPoint({ id: 'TRK-PRJ-T02', employeeId: 'PRJ-TEK-05', lat: -6.0236, lng: 105.9859, dateKey: today, hhmmss: '13:25:00' }),

    createTrackPoint({ id: 'TRK-PRJ-L01', employeeId: 'PRJ-LOG-06', lat: -6.0049, lng: 106.0274, dateKey: today, hhmmss: '07:35:00' }),
    createTrackPoint({ id: 'TRK-PRJ-L02', employeeId: 'PRJ-LOG-06', lat: -6.0052, lng: 106.0278, dateKey: today, hhmmss: '09:52:00' }),

    // Jejak untuk personel ke-8..18 agar seluruh group padat di peta
    ...[
      { id: 'PRJ-ENG-08', loc: locations[1], t: ['07:42:00', '09:55:00', '13:22:00'], off: 2 },
      { id: 'PRJ-ENG-09', loc: locations[0], t: ['07:44:00', '09:56:00', '13:24:00'], off: 3 },
      { id: 'PRJ-ENG-10', loc: locations[1], t: ['07:40:00', '09:52:00', '13:20:00'], off: 1 },
      { id: 'PRJ-ENG-11', loc: locations[1], t: ['07:43:00', '09:58:00', '13:26:00'], off: 2 },
      { id: 'PRJ-ENG-12', loc: locations[0], t: ['07:41:00', '09:54:00', '13:25:00'], off: 16 },
      { id: 'PRJ-FRN-14', loc: locations[2], t: ['07:40:00', '09:55:00', '13:27:00'], off: 2 },
      { id: 'PRJ-TEK-15', loc: locations[1], t: ['07:44:00', '09:57:00', '13:21:00'], off: 1 },
      { id: 'PRJ-TEK-16', loc: locations[2], t: ['10:00:00', '13:28:00'], off: 3 },
      { id: 'PRJ-TEK-17', loc: locations[1], t: ['10:02:00', '13:24:00'], off: 2 },
      { id: 'PRJ-TEK-18', loc: locations[2], t: ['10:01:00', '13:29:00'], off: 4 },
    ].flatMap((spec, i) => [
      ...spec.t.map((tm, j) =>
        createTrackPoint({
          id: `TRK-PRJ-X${i + 1}-${j + 1}`,
          employeeId: spec.id,
          lat: spec.loc.latitude + (i % 3) * 0.0003,
          lng: spec.loc.longitude - (j % 3) * 0.0003,
          dateKey: today,
          hhmmss: tm,
        })
      ),
      ...buildLiveAnchorPoints({
        prefix: `PRJX${i + 1}`,
        now,
        employees: [
          {
            employeeId: spec.id,
            lat: spec.loc.latitude + (i % 3) * 0.0003,
            lng: spec.loc.longitude - 0.0002,
            offsetMinutes: spec.off,
          },
        ],
      }),
    ]),

    ...buildLiveAnchorPoints({
      prefix: 'PRJ',
      now,
      employees: [
        { employeeId: 'PRJ-MGR-01', lat: -6.0238, lng: 105.9862, offsetMinutes: 2 },
        { employeeId: 'PRJ-ENG-02', lat: -6.0124, lng: 106.0086, offsetMinutes: 1 },
        { employeeId: 'PRJ-ENG-03', lat: -6.0185, lng: 105.9968, offsetMinutes: 3 },
        { employeeId: 'PRJ-FRN-04', lat: -6.0127, lng: 106.0089, offsetMinutes: 2 },
        { employeeId: 'PRJ-TEK-05', lat: -6.0241, lng: 105.9866, offsetMinutes: 16 },
      ],
    }),
  ];

  const fieldReports: FieldReport[] = [
    {
      id: 'REP-PRJ-01',
      employee_id: 'PRJ-LOG-06',
      manager_id: 'PRJ-MGR-01',
      recipient_ids: ['PRJ-MGR-01', 'PRJ-ENG-02', 'PRJ-TEK-05'],
      kategori: 'Insiden / Kendala',
      title: 'Keterlambatan Pengiriman Pipa Carbon Steel & Valve DN150',
      description:
        'Truk pengangkut material pipa untuk Zona B tertahan antrean akses pelabuhan. Estimasi tiba di Area Staging Material bergeser 2 jam.',
      photo: createDemoSvgDataUrl(
        'STAGING MATERIAL',
        'Antrean Bongkar Material Pipa',
        'Area Staging & Gudang Proyek',
        '#d97706'
      ),
      photos: [
        createDemoSvgDataUrl(
          'STAGING MATERIAL',
          'Antrean Bongkar Material Pipa',
          'Area Staging & Gudang Proyek',
          '#d97706'
        ),
      ],
      lat: -6.0049,
      lng: 106.0274,
      tanggal: today,
      waktu: '08:45:00',
      created_iso: buildIsoAtTodayTime(today, '08:45:00'),
      status: 'Belum Dibaca',
      resolution_status: 'Terbuka',
      replies: [
        {
          id: 'RPL-PRJ-101',
          report_id: 'REP-PRJ-01',
          sender_id: 'PRJ-TEK-05',
          sender_name: 'Dedi Kurniawan',
          sender_role_label: 'Karyawan',
          message:
            'Tim piping Zona B sementara mengerjakan prep support sambil menunggu valve DN150 tiba.',
          created_at: `${today} 09:02:00`,
          created_iso: buildIsoAtTodayTime(today, '09:02:00'),
        },
      ],
      read_by_ids: ['PRJ-LOG-06', 'PRJ-TEK-05'],
    },
    {
      id: 'REP-PRJ-02',
      employee_id: 'PRJ-FRN-04',
      manager_id: 'PRJ-MGR-01',
      recipient_ids: ['PRJ-MGR-01', 'PRJ-ENG-02'],
      kategori: 'Insiden / Kendala',
      title: 'Temuan Unsafe Condition: Barikade Galian Pondasi Zona A',
      description:
        'Sebagian pagar pengaman dan rambu safety line di sisi utara galian pondasi Zona A bergeser akibat lalu lintas forklift. Pekerjaan di titik tersebut dihentikan sementara.',
      photo: createDemoSvgDataUrl(
        'TEMUAN HSE ZONA A',
        'Perbaikan Barikade Galian',
        'Site Proyek Zona A (Sipil)',
        '#2563eb'
      ),
      photos: [
        createDemoSvgDataUrl(
          'TEMUAN HSE ZONA A',
          'Perbaikan Barikade Galian',
          'Site Proyek Zona A (Sipil)',
          '#2563eb'
        ),
      ],
      lat: -6.0124,
      lng: 106.0085,
      tanggal: today,
      waktu: '09:15:00',
      created_iso: buildIsoAtTodayTime(today, '09:15:00'),
      status: 'Sudah Ditinjau',
      resolution_status: 'Sedang Diproses',
      status_updated_by: 'Rizky Pratama, S.T.',
      status_updated_at: buildIsoAtTodayTime(today, '09:40:00'),
      manager_note:
        'Pasang ulang barikade rigid & safety sign sebelum izin kerja dilanjutkan.',
      reviewed_at: buildIsoAtTodayTime(today, '09:40:00'),
      replies: [
        {
          id: 'RPL-PRJ-201',
          report_id: 'REP-PRJ-02',
          sender_id: 'PRJ-ENG-02',
          sender_name: 'Rizky Pratama, S.T.',
          sender_role_label: 'Site Engineer / HSE',
          message:
            'Tim HSE sudah membawa barikade tambahan ke Zona A. Status ditindaklanjuti.',
          created_at: `${today} 09:40:00`,
          created_iso: buildIsoAtTodayTime(today, '09:40:00'),
        },
      ],
      read_by_ids: ['PRJ-FRN-04', 'PRJ-ENG-02', 'PRJ-MGR-01'],
    },
    {
      id: 'REP-PRJ-03',
      employee_id: 'PRJ-ENG-03',
      manager_id: 'PRJ-MGR-01',
      recipient_ids: ['PRJ-MGR-01', 'PRJ-ENG-02'],
      kategori: 'Penyelesaian Tugas',
      title: 'Penanganan Genangan & Akses Mobile Crane Jalur Zona B',
      description:
        'Saluran drainase sementara di akses masuk Zona B sempat tergenang hujan pagi. Sudah dipompa dan diberi pelat baja alas sehingga crane aman melintas.',
      photo: createDemoSvgDataUrl(
        'SELESAI DITANGANI',
        'Akses Crane Zona B Aman',
        'Site Proyek Zona B',
        '#059669'
      ),
      photos: [
        createDemoSvgDataUrl(
          'SELESAI DITANGANI',
          'Akses Crane Zona B Aman',
          'Site Proyek Zona B',
          '#059669'
        ),
      ],
      lat: -6.0238,
      lng: 105.9862,
      tanggal: today,
      waktu: '10:25:00',
      created_iso: buildIsoAtTodayTime(today, '10:25:00'),
      status: 'Sudah Ditinjau',
      resolution_status: 'Selesai',
      status_updated_by: 'Ir. Hendra Wijaya',
      status_updated_at: buildIsoAtTodayTime(today, '11:10:00'),
      manager_note:
        'Akses jalur Zona B terverifikasi aman untuk mobilisasi crane.',
      reviewed_at: buildIsoAtTodayTime(today, '11:10:00'),
      replies: [
        {
          id: 'RPL-PRJ-301',
          report_id: 'REP-PRJ-03',
          sender_id: 'PRJ-MGR-01',
          sender_name: 'Ir. Hendra Wijaya',
          sender_role_label: 'Manager',
          message:
            'Terima kasih tim survey & sipil. Jalur sudah dicek dan dibuka kembali untuk lifting.',
          created_at: `${today} 11:10:00`,
          created_iso: buildIsoAtTodayTime(today, '11:10:00'),
        },
      ],
      read_by_ids: ['PRJ-ENG-03', 'PRJ-MGR-01', 'PRJ-ENG-02'],
    },
  ];

  const store: Omit<AttendanceStoreData, 'gpsAdaptiveConfig'> = {
    adminUsers,
    levels,
    locations,
    shifts,
    employees,
    schedules,
    regularAttendances,
    events,
    eventAttendances,
    fieldReports,
    trackingGroups,
    gpsTracks,
  };

  return {
    meta,
    store,
    schedules,
    demoPassword: DEMO_ACCOUNT_PASSWORD,
    modelSummary: computeDemoPresetModelSummary(store),
    sampleAccounts: [
      {
        roleLabel: 'Manager (Site Manager)',
        nama: 'Ir. Hendra Wijaya',
        identifier: 'PRJ-MGR-01',
        email: 'hendra.wijaya@proyek-cilegon.id',
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Admin Event & HSE',
        nama: 'Rizky Pratama, S.T.',
        identifier: 'PRJ-ENG-02',
        email: 'rizky.pratama@proyek-cilegon.id',
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Karyawan (Mandor Shift)',
        nama: 'Bambang Sutrisno',
        identifier: 'PRJ-FRN-04',
        email: 'bambang.sutrisno@proyek-cilegon.id',
        password: DEMO_ACCOUNT_PASSWORD,
      },
      {
        roleLabel: 'Admin GPS (gps_admin)',
        nama: 'Site Control / HSE Monitoring',
        identifier: 'hse_proyek',
        email: 'hse.proyek@proyek-cilegon.id',
        password: DEMO_ACCOUNT_PASSWORD,
      },
    ],
  };
}

interface SectorPresetBlueprint {
  metaId: DemoPresetId;
  prefix: string;
  locations: LocationPoint[];
  levels: EmployeeLevel[];
  gpsAdmin: {
    id: string;
    username: string;
    nama: string;
    jabatan: string;
    email: string;
  };
  group: {
    id: string;
    nama_group: string;
    deskripsi: string;
  };
  employees: Array<{
    id: string;
    nama: string;
    jabatan: string;
    departemen: string;
    levelIdx: number;
    role: 'manager' | 'employee';
    isAdminEvent?: boolean;
    workType: 'daily' | 'shift';
    shiftIdx?: number;
    locIndices: number[];
    checkInTime: string;
    checkOutTime?: string;
    timeStatus: RegularAttendanceRecord['check_in_time_status'];
    attStatus: RegularAttendanceRecord['attendance_status'];
    isDinasLuar?: boolean;
    dinasLabel?: string;
    isCheckedOut?: boolean;
    liveOffsetMin?: number;
    waypoints: Array<{ time: string; lat: number; lng: number }>;
  }>;
  event: {
    id: string;
    nama: string;
    deskripsi: string;
    jamMulai: string;
    jamSelesai: string;
    locIdx: number;
  };
  reports: Array<{
    id: string;
    senderIdx: number;
    title: string;
    description: string;
    kategori: FieldReport['kategori'];
    resolutionStatus: FieldReport['resolution_status'];
    replyText: string;
    waktu: string;
    locIdx: number;
  }>;
}

function buildGenericCilegonSectorPreset(
  bp: SectorPresetBlueprint,
  now: Date
): BuiltDemoPreset {
  const today = getTodayDateKey(now);
  const yesterday = getOffsetDateKey(-1);
  const shifts = buildStandardShifts(bp.prefix);
  const meta = DEMO_PRESET_METAS.find((m) => m.id === bp.metaId)!;
  const metaPos = Math.max(1, DEMO_PRESET_METAS.indexOf(meta));
  const managerBp = bp.employees.find((e) => e.role === 'manager')!;

  const employees: Employee[] = bp.employees.map((item, idx) => ({
    id_karyawan: item.id,
    nama: item.nama,
    jabatan: item.jabatan,
    departemen: item.departemen,
    level_id: bp.levels[item.levelIdx]?.id || bp.levels[0].id,
    ...(item.role !== 'manager' ? { manager_id: managerBp.id } : {}),
    allowed_location_ids: item.locIndices.map((i) => bp.locations[i].id),
    is_admin_event: Boolean(item.isAdminEvent),
    base_role: item.role,
    email: `${item.id.toLowerCase()}@cilegon-demo.id`,
    no_hp: `0813-770${metaPos}-${String(idx + 1).padStart(4, '0')}`,
    password: '',
    status_akun: 'Aktif',
    is_gps_tracked: true,
    monitored_group_ids: item.role === 'manager' ? [bp.group.id] : [],
    work_type: item.workType,
    ...(item.workType === 'shift'
      ? {
          allowed_shift_ids:
            item.shiftIdx !== undefined
              ? [shifts[item.shiftIdx].id]
              : shifts.map((s) => s.id),
        }
      : {}),
    profile_mode: 'regular',
  }));

  const schedules: EmployeeSchedule[] = employees.map((emp, idx) => {
    if (emp.work_type !== 'shift') {
      return makeSchedule(
        emp,
        '08:00',
        '17:00',
        'Jadwal Harian Reguler (08:00 - 17:00)'
      );
    }
    const sIdx = bp.employees[idx]?.shiftIdx ?? 0;
    const sh = shifts[sIdx] || shifts[0];
    return makeSchedule(emp, sh.jam_masuk, sh.jam_keluar, sh.nama_shift);
  });

  const trackingGroups: TrackingGroup[] = [
    {
      id: bp.group.id,
      nama_group: bp.group.nama_group,
      deskripsi: bp.group.deskripsi,
      tipe_konteks: 'attendance',
      member_ids: employees.map((e) => e.id_karyawan),
      schedule_windows: [
        {
          mode: 'days',
          active_days: ALL_DAYS,
          start_time: '00:00',
          end_time: '23:59',
          out_of_schedule_rule: 'allow_with_label',
        },
      ],
    },
  ];

  const adminUsers: AdminUser[] = [
    {
      id: bp.gpsAdmin.id,
      username: bp.gpsAdmin.username,
      nama: bp.gpsAdmin.nama,
      jabatan: bp.gpsAdmin.jabatan,
      email: bp.gpsAdmin.email,
      password: '',
      status_akun: 'Aktif',
      role: 'gps_admin',
      monitored_group_ids: [bp.group.id],
    },
  ];

  const evLoc = bp.locations[bp.event.locIdx] || bp.locations[0];
  const eventCreator =
    employees.find((e) => e.is_admin_event)?.id_karyawan || managerBp.id;

  const events: CompanyEvent[] = [
    {
      id: bp.event.id,
      nama_event: bp.event.nama,
      deskripsi: bp.event.deskripsi,
      tanggal: today,
      jam_mulai: bp.event.jamMulai,
      jam_selesai: bp.event.jamSelesai,
      nama_lokasi_event: evLoc.nama_lokasi,
      latitude: evLoc.latitude,
      longitude: evLoc.longitude,
      radius_meter: 180,
      toleransi_menit: 10,
      status_event: 'Aktif',
      participant_ids: employees.map((e) => e.id_karyawan),
      created_by: eventCreator,
    },
  ];

  const regularAttendances: RegularAttendanceRecord[] = bp.employees.map(
    (item, idx) => {
      const loc = bp.locations[item.locIndices[0]] || bp.locations[0];
      const sh = shifts[item.shiftIdx ?? 0] || shifts[0];
      return {
        id: `REG-${bp.prefix}-${idx + 1}`,
        employee_id: item.id,
        tanggal: today,
        profile_mode: 'regular',
        attendance_status: item.attStatus,
        work_type: item.workType,
        ...(item.workType === 'shift'
          ? {
              shift_id: sh.id,
              nama_shift: sh.nama_shift,
              jam_masuk_jadwal: sh.jam_masuk,
              jam_pulang_jadwal: sh.jam_keluar,
              lintas_hari: sh.lintas_hari,
            }
          : {
              jam_masuk_jadwal: '08:00',
              jam_pulang_jadwal: '17:00',
              lintas_hari: false,
            }),
        is_dinas_luar: Boolean(item.isDinasLuar),
        ...(item.isDinasLuar
          ? {
              dinas_luar_note: 'Penugasan lapangan multi-titik wilayah Cilegon',
              dinas_luar_location_label: item.dinasLabel || loc.nama_lokasi,
              dinas_luar_verified: true,
              dinas_luar_verified_by: managerBp.nama,
              dinas_luar_verified_at: buildIsoAtTodayTime(today, '08:30:00'),
            }
          : {}),
        check_in_time: item.checkInTime,
        check_in_iso: buildIsoAtTodayTime(today, item.checkInTime),
        check_in_photo: createDemoSvgDataUrl(
          'ABSENSI MASUK',
          item.nama,
          loc.nama_lokasi,
          '#2563eb'
        ),
        check_in_lat: loc.latitude,
        check_in_lng: loc.longitude,
        check_in_location_name: item.isDinasLuar
          ? `Dinas Luar: ${item.dinasLabel || loc.nama_lokasi}`
          : loc.nama_lokasi,
        check_in_distance_m: item.isDinasLuar ? 620 : 12 + idx * 5,
        check_in_radius_status: item.isDinasLuar
          ? 'Di Luar Radius'
          : 'Dalam Radius',
        check_in_time_status: item.timeStatus,
        ...(item.checkOutTime
          ? {
              check_out_time: item.checkOutTime,
              check_out_iso: buildIsoAtTodayTime(today, item.checkOutTime),
              check_out_photo: createDemoSvgDataUrl(
                'ABSENSI PULANG',
                item.nama,
                loc.nama_lokasi,
                '#475569'
              ),
              check_out_lat: loc.latitude,
              check_out_lng: loc.longitude,
              check_out_location_name: loc.nama_lokasi,
              check_out_distance_m: 10,
              check_out_radius_status: 'Dalam Radius',
            }
          : {}),
      };
    }
  );

  regularAttendances.push({
    id: `REG-${bp.prefix}-Y1`,
    employee_id: managerBp.id,
    tanggal: yesterday,
    profile_mode: 'regular',
    attendance_status: 'Hadir',
    work_type: managerBp.workType,
    jam_masuk_jadwal: '08:00',
    jam_pulang_jadwal: '17:00',
    lintas_hari: false,
    check_in_time: '07:50:00',
    check_in_iso: buildIsoAtTodayTime(yesterday, '07:50:00'),
    check_in_location_name: bp.locations[0].nama_lokasi,
    check_in_distance_m: 10,
    check_in_radius_status: 'Dalam Radius',
    check_in_time_status: 'Tepat Waktu',
    check_out_time: '17:05:00',
    check_out_iso: buildIsoAtTodayTime(yesterday, '17:05:00'),
  });

  const eventAttendances: EventAttendanceRecord[] = employees
    .slice(0, 5)
    .map((emp, idx) => ({
      id: `EVA-${bp.prefix}-${idx + 1}`,
      event_id: bp.event.id,
      employee_id: emp.id_karyawan,
      tanggal: today,
      check_in_time: `${bp.event.jamMulai.slice(0, 2)}:${String(10 + idx * 5).padStart(2, '0')}:10`,
      check_in_iso: buildIsoAtTodayTime(
        today,
        `${bp.event.jamMulai.slice(0, 2)}:${String(10 + idx * 5).padStart(2, '0')}:10`
      ),
      photo: createDemoSvgDataUrl(
        'KEHADIRAN EVENT',
        emp.nama,
        bp.event.nama,
        '#059669'
      ),
      lat: evLoc.latitude + idx * 0.0001,
      lng: evLoc.longitude - idx * 0.0001,
      distance_m: 8 + idx * 6,
      radius_status: 'Dalam Radius',
      time_status: idx === 4 ? 'Hadir Terlambat' : 'Hadir Tepat Waktu',
    }));

  const gpsTracks: GpsTrackPoint[] = [];
  bp.employees.forEach((emp, eIdx) => {
    emp.waypoints.forEach((wp, wIdx) => {
      gpsTracks.push(
        createTrackPoint({
          id: `TRK-${bp.prefix}-${eIdx + 1}-${wIdx + 1}`,
          employeeId: emp.id,
          lat: wp.lat,
          lng: wp.lng,
          dateKey: today,
          hhmmss: wp.time,
        })
      );
    });
  });

  const activeLiveSpecs = bp.employees
    .filter((e) => !e.checkOutTime && e.waypoints.length > 0)
    .map((e) => {
      const lastWp = e.waypoints[e.waypoints.length - 1];
      return {
        employeeId: e.id,
        lat: lastWp.lat,
        lng: lastWp.lng,
        offsetMinutes: e.liveOffsetMin ?? 2,
      };
    });
  gpsTracks.push(
    ...buildLiveAnchorPoints({
      prefix: bp.prefix,
      now,
      employees: activeLiveSpecs,
    })
  );

  const allEmployeeIds = employees.map((e) => e.id_karyawan);
  const fieldReports: FieldReport[] = bp.reports.map((rep, idx) => {
    const sender = employees[rep.senderIdx] || employees[1];
    const loc = bp.locations[rep.locIdx] || bp.locations[0];
    const img = createDemoSvgDataUrl(
      rep.resolutionStatus.toUpperCase(),
      rep.title.slice(0, 32),
      loc.nama_lokasi,
      rep.resolutionStatus === 'Selesai'
        ? '#059669'
        : rep.resolutionStatus === 'Sedang Diproses'
          ? '#2563eb'
          : '#d97706'
    );
    return {
      id: rep.id,
      employee_id: sender.id_karyawan,
      manager_id: managerBp.id,
      recipient_ids: allEmployeeIds
        .filter((id) => id !== sender.id_karyawan)
        .slice(0, 4),
      kategori: rep.kategori,
      title: rep.title,
      description: rep.description,
      photo: img,
      photos: [img],
      lat: loc.latitude,
      lng: loc.longitude,
      tanggal: today,
      waktu: rep.waktu,
      created_iso: buildIsoAtTodayTime(today, rep.waktu),
      status:
        rep.resolutionStatus === 'Terbuka' ? 'Belum Dibaca' : 'Sudah Ditinjau',
      resolution_status: rep.resolutionStatus,
      ...(rep.resolutionStatus !== 'Terbuka'
        ? {
            status_updated_by: managerBp.nama,
            status_updated_at: buildIsoAtTodayTime(today, '11:45:00'),
            manager_note: rep.replyText,
            reviewed_at: buildIsoAtTodayTime(today, '11:45:00'),
          }
        : {}),
      replies: [
        {
          id: `RPL-${bp.prefix}-${idx + 1}`,
          report_id: rep.id,
          sender_id: managerBp.id,
          sender_name: managerBp.nama,
          sender_role_label: 'Manager',
          message: rep.replyText,
          created_at: `${today} 11:45:00`,
          created_iso: buildIsoAtTodayTime(today, '11:45:00'),
        },
      ],
      read_by_ids: [sender.id_karyawan, managerBp.id],
    };
  });

  const adminEventEmp = employees.find((e) => e.is_admin_event);
  const regularEmp = employees.find(
    (e) => e.base_role === 'employee' && !e.is_admin_event
  );

  const store: Omit<AttendanceStoreData, 'gpsAdaptiveConfig'> = {
    adminUsers,
    levels: bp.levels,
    locations: bp.locations,
    shifts,
    employees,
    schedules,
    regularAttendances,
    events,
    eventAttendances,
    fieldReports,
    trackingGroups,
    gpsTracks,
  };

  return {
    meta,
    store,
    schedules,
    demoPassword: DEMO_ACCOUNT_PASSWORD,
    modelSummary: computeDemoPresetModelSummary(store),
    sampleAccounts: [
      {
        roleLabel: 'Manager',
        nama: managerBp.nama,
        identifier: managerBp.id,
        email: `${managerBp.id.toLowerCase()}@cilegon-demo.id`,
        password: DEMO_ACCOUNT_PASSWORD,
      },
      ...(adminEventEmp
        ? [
            {
              roleLabel: 'Admin Event',
              nama: adminEventEmp.nama,
              identifier: adminEventEmp.id_karyawan,
              email: adminEventEmp.email,
              password: DEMO_ACCOUNT_PASSWORD,
            },
          ]
        : []),
      ...(regularEmp
        ? [
            {
              roleLabel: 'Karyawan Lapangan',
              nama: regularEmp.nama,
              identifier: regularEmp.id_karyawan,
              email: regularEmp.email,
              password: DEMO_ACCOUNT_PASSWORD,
            },
          ]
        : []),
      {
        roleLabel: 'Admin GPS (gps_admin)',
        nama: bp.gpsAdmin.nama,
        identifier: bp.gpsAdmin.username,
        email: bp.gpsAdmin.email,
        password: DEMO_ACCOUNT_PASSWORD,
      },
    ],
  };
}

export function buildDemoPreset(
  presetId: DemoPresetId,
  now = new Date()
): BuiltDemoPreset {
  if (presetId === 'ten_per_model') {
    return buildTenPerModelPreset(now);
  }

  if (presetId === 'perusahaan_proyek') {
    return buildPerusahaanProyekPreset(now);
  }

  if (presetId === 'logistik') {
    return buildGenericCilegonSectorPreset(
      {
        metaId: 'logistik',
        prefix: 'LOG',
        locations: [
          {
            id: 'LOC-LOG-POOL',
            nama_lokasi: 'Pool & Gudang Logistik Cilegon',
            alamat: 'Jl. Tol Cilegon Barat KM 2, Gerem, Cilegon, Banten',
            latitude: -5.9784,
            longitude: 106.0128,
            radius_meter: 180,
          },
          {
            id: 'LOC-LOG-INDUSTRI',
            nama_lokasi: 'Site Bongkar Muat Kawasan Industri',
            alamat: 'Kawasan Industri Krakatau Jl. Eropa I, Cilegon, Banten',
            latitude: -6.0156,
            longitude: 105.9964,
            radius_meter: 220,
          },
          {
            id: 'LOC-LOG-MERAK',
            nama_lokasi: 'Pos Transit Jalur Pelabuhan/Merak',
            alamat: 'Jl. Raya Merak – Pelabuhan Penyeberangan, Cilegon, Banten',
            latitude: -5.9362,
            longitude: 106.0018,
            radius_meter: 200,
          },
        ],
        levels: [
          { id: 'LVL-LOG-KOORD', nama_level: 'Koordinator Armada', toleransi_menit: 5 },
          { id: 'LVL-LOG-DRV', nama_level: 'Driver / Helper', toleransi_menit: 5 },
          { id: 'LVL-LOG-ADM', nama_level: 'Staf Admin Logistik', toleransi_menit: 10 },
        ],
        gpsAdmin: {
          id: 'ADM-GPS-LOG',
          username: 'dispatch_logistik',
          nama: 'Dispatcher Armada Cilegon',
          jabatan: 'Admin GPS Dispatcher (gps_admin)',
          email: 'dispatcher.logistik@cilegon-demo.id',
        },
        group: {
          id: 'GRP-LOG-ARMADA',
          nama_group: 'Armada & Driver Cilegon',
          deskripsi:
            'Pemantauan 10 personel armada pengiriman Pool Cilegon – Kawasan Industri – Pelabuhan Merak.',
        },
        employees: [
          {
            id: 'LOG-MGR-01',
            nama: 'Agus Setiawan',
            jabatan: 'Koordinator Armada',
            departemen: 'Operasional Logistik',
            levelIdx: 0,
            role: 'manager',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:10:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:15:00', lat: -5.9784, lng: 106.0128 },
              { time: '09:38:00', lat: -6.0021, lng: 106.0042 },
              { time: '11:08:00', lat: -6.0156, lng: 105.9964 },
            ],
          },
          {
            id: 'LOG-ADM-02',
            nama: 'Siti Rahmawati',
            jabatan: 'Admin Operasional & Event',
            departemen: 'Administrasi Gudang',
            levelIdx: 2,
            role: 'employee',
            isAdminEvent: true,
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:54:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 18,
            waypoints: [
              { time: '08:05:00', lat: -5.9784, lng: 106.0128 },
              { time: '09:42:00', lat: -5.9785, lng: 106.013 },
              { time: '11:10:00', lat: -5.9783, lng: 106.0127 },
            ],
          },
          {
            id: 'LOG-DRV-03',
            nama: 'Rudi Hartono',
            jabatan: 'Driver Trailer Utama',
            departemen: 'Armada Heavy Haul',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:58:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 1,
            waypoints: [
              { time: '07:16:00', lat: -5.9784, lng: 106.0128 },
              { time: '09:35:00', lat: -5.9965, lng: 106.0055 },
              { time: '11:05:00', lat: -6.0156, lng: 105.9964 },
            ],
          },
          {
            id: 'LOG-DRV-04',
            nama: 'Eko Prasetyo',
            jabatan: 'Driver Distribusi Merak',
            departemen: 'Armada Box & Transit',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '07:12:00',
            timeStatus: 'Terlambat (Melewati Toleransi)',
            attStatus: 'Terlambat',
            isDinasLuar: true,
            dinasLabel: 'Antrean Gerbang Tol Merak',
            liveOffsetMin: 3,
            waypoints: [
              { time: '07:18:00', lat: -5.9612, lng: 106.0072 },
              { time: '09:40:00', lat: -5.9362, lng: 106.0018 },
              { time: '11:12:00', lat: -5.9515, lng: 106.0048 },
            ],
          },
          {
            id: 'LOG-DRV-05',
            nama: 'Dadan Kurnia',
            jabatan: 'Driver Wingbox Industri',
            departemen: 'Armada Heavy Haul',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:55:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:20:00', lat: -5.9784, lng: 106.0128 },
              { time: '09:46:00', lat: -6.0156, lng: 105.9964 },
              { time: '11:14:00', lat: -6.0112, lng: 106.0015 },
            ],
          },
          {
            id: 'LOG-DRV-06',
            nama: 'Yusuf Maulana',
            jabatan: 'Helper Bongkar Muat',
            departemen: 'Armada Box & Transit',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:54:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 3,
            waypoints: [
              { time: '09:45:00', lat: -6.0156, lng: 105.9964 },
              { time: '11:15:00', lat: -6.0159, lng: 105.9968 },
            ],
          },
          {
            id: 'LOG-ADM-07',
            nama: 'Lina Marliana',
            jabatan: 'Staf Manifest & Surat Jalan',
            departemen: 'Administrasi Gudang',
            levelIdx: 2,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:58:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 16,
            waypoints: [
              { time: '07:22:00', lat: -5.9784, lng: 106.0128 },
              { time: '09:44:00', lat: -5.9782, lng: 106.0131 },
            ],
          },
          {
            id: 'LOG-DRV-08',
            nama: 'Hendro Wibowo',
            jabatan: 'Driver Kontainer Shift Sore',
            departemen: 'Armada Heavy Haul',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:56:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '09:48:00', lat: -5.9362, lng: 106.0018 },
              { time: '11:12:00', lat: -5.9448, lng: 106.0042 },
            ],
          },
          {
            id: 'LOG-DRV-09',
            nama: 'Asep Saepudin',
            jabatan: 'Driver Tangki Shift Malam',
            departemen: 'Armada Box & Transit',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 2,
            locIndices: [0, 1, 2],
            checkInTime: '00:05:00',
            checkOutTime: '07:04:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            waypoints: [{ time: '06:50:00', lat: -5.9784, lng: 106.0128 }],
          },
          {
            id: 'LOG-ADM-10',
            nama: 'Farhan Aziz',
            jabatan: 'Checker Gudang & Timbangan',
            departemen: 'Operasional Logistik',
            levelIdx: 2,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:49:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 4,
            waypoints: [
              { time: '07:50:00', lat: -6.0156, lng: 105.9964 },
              { time: '09:47:00', lat: -5.9784, lng: 106.0128 },
              { time: '11:16:00', lat: -5.9786, lng: 106.0132 },
            ],
          },
        ],
        event: {
          id: 'EVT-LOG-BRIEF',
          nama: 'Safety Briefing Armada & Pengecekan Kendaraan',
          deskripsi:
            'Pemeriksaan rem, ban, kelengkapan surat jalan, dan rute bongkar muat Kawasan Industri – Merak.',
          jamMulai: '07:00',
          jamSelesai: '08:30',
          locIdx: 0,
        },
        reports: [
          {
            id: 'REP-LOG-01',
            senderIdx: 3,
            title: 'Antrean Panjang Akses Truk Menuju Dermaga Merak',
            description:
              'Kepadatan antrean kendaraan niaga di jalur akses Pelabuhan Merak memperlambat rotasi pengiriman sesi pagi sekitar 45 menit.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Terbuka',
            replyText:
              'Mohon update posisi setiap 30 menit dan gunakan rute alternatif lingkar utara bila memungkinkan.',
            waktu: '08:35:00',
            locIdx: 2,
          },
          {
            id: 'REP-LOG-02',
            senderIdx: 2,
            title: 'Antrean Loading Dock Gate 2 Kawasan Industri',
            description:
              'Terdapat 4 unit trailer menunggu giliran timbangan dan bongkar muat di Site Kawasan Industri.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Sedang Diproses',
            replyText:
              'Sudah dikoordinasikan dengan petugas gate industri untuk percepatan bongkar muat.',
            waktu: '09:50:00',
            locIdx: 1,
          },
          {
            id: 'REP-LOG-03',
            senderIdx: 1,
            title: 'Penggantian Segel Kontainer & Dokumen Manifest Unit B9124',
            description:
              'Segel pengaman cadangan telah diserahkan dan diverifikasi sebelum unit keluar pool Cilegon.',
            kategori: 'Penyelesaian Tugas',
            resolutionStatus: 'Selesai',
            replyText: 'Dokumen manifest lengkap dan tercatat di sistem.',
            waktu: '10:40:00',
            locIdx: 0,
          },
        ],
      },
      now
    );
  }

  if (presetId === 'keamanan') {
    return buildGenericCilegonSectorPreset(
      {
        metaId: 'keamanan',
        prefix: 'SEC',
        locations: [
          {
            id: 'LOC-SEC-UTAMA',
            nama_lokasi: 'Pos Utama & Gerbang Masuk',
            alamat: 'Gerbang Utama Kawasan Industri Cilegon, Banten',
            latitude: -6.0145,
            longitude: 106.0195,
            radius_meter: 120,
          },
          {
            id: 'LOC-SEC-BARAT',
            nama_lokasi: 'Pos Perimeter Barat',
            alamat: 'Jalur Perimeter Barat Ciwandan, Cilegon, Banten',
            latitude: -6.0218,
            longitude: 105.9942,
            radius_meter: 130,
          },
          {
            id: 'LOC-SEC-GUDANG',
            nama_lokasi: 'Pos Area Gudang & Parkir',
            alamat: 'Blok Pergudangan & Parkir Armada, Cilegon, Banten',
            latitude: -6.0082,
            longitude: 106.0068,
            radius_meter: 130,
          },
        ],
        levels: [
          { id: 'LVL-SEC-DANRU', nama_level: 'Danru / Komandan Regu', toleransi_menit: 5 },
          { id: 'LVL-SEC-ANGGOTA', nama_level: 'Anggota Security', toleransi_menit: 0 },
        ],
        gpsAdmin: {
          id: 'ADM-GPS-SEC',
          username: 'control_security',
          nama: 'Control Room Security Cilegon',
          jabatan: 'Admin GPS Control Room (gps_admin)',
          email: 'control.security@cilegon-demo.id',
        },
        group: {
          id: 'GRP-SEC-PATROLI',
          nama_group: 'Patroli Security Kawasan',
          deskripsi:
            'Pemantauan 10 personel patroli regu jaga antar Pos Utama, Perimeter Barat, dan Area Gudang.',
        },
        employees: [
          {
            id: 'SEC-MGR-01',
            nama: 'Kapten (Purn) Sutopo',
            jabatan: 'Danru / Komandan Regu',
            departemen: 'Keamanan & Patroli',
            levelIdx: 0,
            role: 'manager',
            isAdminEvent: true,
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:52:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:10:00', lat: -6.0145, lng: 106.0195 },
              { time: '09:20:00', lat: -6.0082, lng: 106.0068 },
              { time: '11:22:00', lat: -6.0218, lng: 105.9942 },
            ],
          },
          {
            id: 'SEC-AGT-02',
            nama: 'Heri Susanto',
            jabatan: 'Anggota Security Patroli',
            departemen: 'Regu Patroli Alpha',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:58:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 1,
            waypoints: [
              { time: '07:12:00', lat: -6.0145, lng: 106.0195 },
              { time: '09:24:00', lat: -6.0218, lng: 105.9942 },
              { time: '11:25:00', lat: -6.0082, lng: 106.0068 },
            ],
          },
          {
            id: 'SEC-AGT-03',
            nama: 'Ilham Fauzi',
            jabatan: 'Anggota Security Pos Barat',
            departemen: 'Regu Penjagaan Pos',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '07:03:00',
            timeStatus: 'Terlambat (Melewati Toleransi)',
            attStatus: 'Terlambat',
            liveOffsetMin: 15,
            waypoints: [
              { time: '07:14:00', lat: -6.0218, lng: 105.9942 },
              { time: '09:25:00', lat: -6.0215, lng: 105.9948 },
              { time: '11:20:00', lat: -6.0219, lng: 105.994 },
            ],
          },
          {
            id: 'SEC-AGT-04',
            nama: 'Maman Abdurrahman',
            jabatan: 'Anggota Security Shift Malam',
            departemen: 'Regu Patroli Malam',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 2,
            locIndices: [0, 1, 2],
            checkInTime: '00:02:00',
            checkOutTime: '07:05:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            waypoints: [{ time: '06:55:00', lat: -6.0082, lng: 106.0068 }],
          },
          {
            id: 'SEC-AGT-05',
            nama: 'Roni Kurniawan',
            jabatan: 'Anggota Security Gerbang Utama',
            departemen: 'Regu Patroli Alpha',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:56:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:15:00', lat: -6.0145, lng: 106.0195 },
              { time: '09:30:00', lat: -6.0148, lng: 106.0192 },
              { time: '11:28:00', lat: -6.0142, lng: 106.0198 },
            ],
          },
          {
            id: 'SEC-AGT-06',
            nama: 'Bagus Prayitno',
            jabatan: 'Anggota Security Pos Gudang',
            departemen: 'Regu Penjagaan Pos',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:55:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 3,
            waypoints: [
              { time: '09:28:00', lat: -6.0082, lng: 106.0068 },
              { time: '11:26:00', lat: -6.0086, lng: 106.0071 },
            ],
          },
          {
            id: 'SEC-AGT-07',
            nama: 'Denny Setiadi',
            jabatan: 'Anggota Patroli Bermotor',
            departemen: 'Regu Patroli Bravo',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:58:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 1,
            waypoints: [
              { time: '09:32:00', lat: -6.0218, lng: 105.9942 },
              { time: '11:30:00', lat: -6.0145, lng: 106.0195 },
            ],
          },
          {
            id: 'SEC-AGT-08',
            nama: 'Wahidin Syah',
            jabatan: 'Anggota Security CCTV & Gate',
            departemen: 'Regu Patroli Bravo',
            levelIdx: 1,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:54:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 16,
            waypoints: [
              { time: '07:58:00', lat: -6.0145, lng: 106.0195 },
              { time: '09:34:00', lat: -6.0144, lng: 106.0196 },
            ],
          },
          {
            id: 'SEC-AGT-09',
            nama: 'Firman Hidayatullah',
            jabatan: 'Anggota Security Shift Malam',
            departemen: 'Regu Patroli Malam',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 2,
            locIndices: [0, 1, 2],
            checkInTime: '00:01:00',
            checkOutTime: '07:03:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            waypoints: [{ time: '06:52:00', lat: -6.0218, lng: 105.9942 }],
          },
          {
            id: 'SEC-DAN-10',
            nama: 'Sugianto',
            jabatan: 'Wakil Danru / Shift Koordinator',
            departemen: 'Keamanan & Patroli',
            levelIdx: 0,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:52:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '09:26:00', lat: -6.0082, lng: 106.0068 },
              { time: '11:29:00', lat: -6.0218, lng: 105.9942 },
            ],
          },
        ],
        event: {
          id: 'EVT-SEC-APEL',
          nama: 'Apel Pergantian Regu & Briefing Pengamanan',
          deskripsi:
            'Serah terima buku mutasi pos, pengecekan HT patroli, dan briefing tamu kawasan.',
          jamMulai: '07:00',
          jamSelesai: '08:00',
          locIdx: 0,
        },
        reports: [
          {
            id: 'REP-SEC-01',
            senderIdx: 2,
            title: 'Lampu Sorot Perimeter Barat Sektor 3 Padam',
            description:
              'Satu unit lampu sorot tiang perimeter sisi barat padam sejak subuh sehingga jarak pandang patroli berkurang.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Terbuka',
            replyText:
              'Diteruskan ke tim teknisi utilitas kawasan untuk penggantian lampu hari ini.',
            waktu: '07:40:00',
            locIdx: 1,
          },
          {
            id: 'REP-SEC-02',
            senderIdx: 1,
            title: 'Pengecekan Pagar Kawat Sisi Utara Gudang',
            description:
              'Ditemukan kawat pengaman agak kendur di dekat saluran air belakang gudang; patroli diperketat setiap 1 jam.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Sedang Diproses',
            replyText:
              'Tim pemeliharaan sedang menuju lokasi dengan material kawat pengikat.',
            waktu: '09:35:00',
            locIdx: 2,
          },
          {
            id: 'REP-SEC-03',
            senderIdx: 0,
            title: 'Penertiban Parkir Tamu & Kontraktor di Gerbang Utama',
            description:
              'Seluruh kendaraan tamu sudah diarahkan ke zona parkir khusus dengan kartu visitor terverifikasi.',
            kategori: 'Penyelesaian Tugas',
            resolutionStatus: 'Selesai',
            replyText: 'Arus keluar-masuk gerbang utama kembali lancar.',
            waktu: '10:50:00',
            locIdx: 0,
          },
        ],
      },
      now
    );
  }

  if (presetId === 'air_bersih') {
    return buildGenericCilegonSectorPreset(
      {
        metaId: 'air_bersih',
        prefix: 'AIR',
        locations: [
          {
            id: 'LOC-AIR-WTP',
            nama_lokasi: 'Instalasi / Pompa Air Utama',
            alamat: 'Kawasan Pengolahan Air Krenceng, Cilegon, Banten',
            latitude: -6.0172,
            longitude: 106.0188,
            radius_meter: 180,
          },
          {
            id: 'LOC-AIR-RES',
            nama_lokasi: 'Reservoir / Titik Distribusi Wilayah',
            alamat: 'Jl. Raya Serang – Cilegon KM 3, Cibeber, Cilegon',
            latitude: -6.0264,
            longitude: 106.0545,
            radius_meter: 160,
          },
          {
            id: 'LOC-AIR-PIPA',
            nama_lokasi: 'Pos Lapangan Jaringan Pipa',
            alamat: 'Jalur Pipa Distribusi Ciwandan, Cilegon, Banten',
            latitude: -6.0315,
            longitude: 105.9785,
            radius_meter: 200,
          },
        ],
        levels: [
          {
            id: 'LVL-AIR-SPV',
            nama_level: 'Supervisor Jaringan & Distribusi',
            toleransi_menit: 15,
          },
          {
            id: 'LVL-AIR-TEK',
            nama_level: 'Teknisi Pompa & Pipa',
            toleransi_menit: 10,
          },
          {
            id: 'LVL-AIR-MTR',
            nama_level: 'Petugas Meter / Lapangan',
            toleransi_menit: 10,
          },
        ],
        gpsAdmin: {
          id: 'ADM-GPS-AIR',
          username: 'monitor_air',
          nama: 'Pemantau Distribusi Air Bersih',
          jabatan: 'Admin GPS Utilitas Air (gps_admin)',
          email: 'monitor.air@cilegon-demo.id',
        },
        group: {
          id: 'GRP-AIR-TIM',
          nama_group: 'Tim Teknis & Distribusi Air',
          deskripsi:
            'Pemantauan 10 karyawan inspeksi pompa utama, reservoir wilayah, dan jaringan pipa distribusi.',
        },
        employees: [
          {
            id: 'AIR-MGR-01',
            nama: 'Ir. Gunawan Wibowo',
            jabatan: 'Supervisor Jaringan & Distribusi',
            departemen: 'Distribusi Air Bersih',
            levelIdx: 0,
            role: 'manager',
            isAdminEvent: true,
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:45:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:46:00', lat: -6.0172, lng: 106.0188 },
              { time: '09:50:00', lat: -6.0264, lng: 106.0545 },
              { time: '13:18:00', lat: -6.0315, lng: 105.9785 },
            ],
          },
          {
            id: 'AIR-TEK-02',
            nama: 'Taufik Hidayat',
            jabatan: 'Teknisi Pompa & Pipa',
            departemen: 'Operasional Instalasi',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:56:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 1,
            waypoints: [
              { time: '07:38:00', lat: -6.0172, lng: 106.0188 },
              { time: '09:52:00', lat: -6.0238, lng: 106.002 },
              { time: '13:22:00', lat: -6.0315, lng: 105.9785 },
            ],
          },
          {
            id: 'AIR-MTR-03',
            nama: 'Rina Marlina',
            jabatan: 'Petugas Meter & Inspeksi Katup',
            departemen: 'Layanan Jaringan Pelanggan',
            levelIdx: 2,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '08:06:00',
            timeStatus: 'Terlambat (Dalam Toleransi)',
            attStatus: 'Hadir',
            isDinasLuar: true,
            dinasLabel: 'Inspeksi Flowmeter Zona Pelanggan',
            liveOffsetMin: 14,
            waypoints: [
              { time: '08:15:00', lat: -6.0264, lng: 106.0545 },
              { time: '09:56:00', lat: -6.0218, lng: 106.036 },
              { time: '13:20:00', lat: -6.0195, lng: 106.0245 },
            ],
          },
          {
            id: 'AIR-TEK-04',
            nama: 'Dedi Setiawan',
            jabatan: 'Operator WTP Shift Pagi',
            departemen: 'Operasional Instalasi',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:54:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:42:00', lat: -6.0172, lng: 106.0188 },
              { time: '09:55:00', lat: -6.0175, lng: 106.0192 },
              { time: '13:24:00', lat: -6.0171, lng: 106.0185 },
            ],
          },
          {
            id: 'AIR-MTR-05',
            nama: 'Sari Puspita',
            jabatan: 'Analis Laboratorium Kualitas Air',
            departemen: 'Quality & Lab WTP',
            levelIdx: 2,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:50:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 16,
            waypoints: [
              { time: '07:52:00', lat: -6.0172, lng: 106.0188 },
              { time: '09:58:00', lat: -6.0264, lng: 106.0545 },
              { time: '13:25:00', lat: -6.0174, lng: 106.0189 },
            ],
          },
          {
            id: 'AIR-TEK-06',
            nama: 'Budianto',
            jabatan: 'Teknisi Kebocoran Pipa Ciwandan',
            departemen: 'Distribusi Air Bersih',
            levelIdx: 1,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:55:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 3,
            waypoints: [
              { time: '07:56:00', lat: -6.0315, lng: 105.9785 },
              { time: '10:00:00', lat: -6.0285, lng: 105.984 },
              { time: '13:26:00', lat: -6.0312, lng: 105.979 },
            ],
          },
          {
            id: 'AIR-TEK-07',
            nama: 'Lukman Hakim',
            jabatan: 'Operator Booster Pump Shift Sore',
            departemen: 'Operasional Instalasi',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:55:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '10:02:00', lat: -6.0264, lng: 106.0545 },
              { time: '13:28:00', lat: -6.0261, lng: 106.0541 },
            ],
          },
          {
            id: 'AIR-MTR-08',
            nama: 'Novianti Rahayu',
            jabatan: 'Petugas Pencatatan Meter Industri',
            departemen: 'Layanan Jaringan Pelanggan',
            levelIdx: 2,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '08:15:00',
            timeStatus: 'Terlambat (Melewati Toleransi)',
            attStatus: 'Terlambat',
            liveOffsetMin: 4,
            waypoints: [
              { time: '09:54:00', lat: -6.0264, lng: 106.0545 },
              { time: '13:22:00', lat: -6.021, lng: 106.032 },
            ],
          },
          {
            id: 'AIR-TEK-09',
            nama: 'Wahyudi',
            jabatan: 'Operator WTP Shift Malam',
            departemen: 'Operasional Instalasi',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 2,
            locIndices: [0, 1, 2],
            checkInTime: '00:04:00',
            checkOutTime: '07:05:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            waypoints: [{ time: '06:50:00', lat: -6.0172, lng: 106.0188 }],
          },
          {
            id: 'AIR-MTR-10',
            nama: 'Iwan Setiabudi',
            jabatan: 'Koordinator Reservoir Wilayah',
            departemen: 'Distribusi Air Bersih',
            levelIdx: 0,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:48:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:50:00', lat: -6.0264, lng: 106.0545 },
              { time: '10:01:00', lat: -6.0172, lng: 106.0188 },
              { time: '13:27:00', lat: -6.0266, lng: 106.0548 },
            ],
          },
        ],
        event: {
          id: 'EVT-AIR-K3',
          nama: 'Koordinasi Teknis & K3 Lapangan',
          deskripsi:
            'Kalibrasi tekanan pipa utama, prosedur K3 ruang pompa, dan jadwal flushing reservoir.',
          jamMulai: '07:30',
          jamSelesai: '09:00',
          locIdx: 0,
        },
        reports: [
          {
            id: 'REP-AIR-01',
            senderIdx: 1,
            title: 'Penurunan Tekanan Pipa Sekunder Zona Ciwandan',
            description:
              'Terdeteksi penurunan tekanan 0.6 bar di jalur percabangan pipa 200mm; tim sedang melakukan pelacakan katup.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Terbuka',
            replyText:
              'Cek tekanan di valve chamber #4 dan siapkan tim perbaikan jika ditemukan rembesan.',
            waktu: '08:50:00',
            locIdx: 2,
          },
          {
            id: 'REP-AIR-02',
            senderIdx: 2,
            title: 'Perawatan Berkala Pompa Dosing Booster #2',
            description:
              'Suara getaran halus terdeteksi pada bearing pompa #2 saat inspeksi pagi; pompa dialihkan ke cadangan #1.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Sedang Diproses',
            replyText:
              'Pompa cadangan sudah beroperasi normal sambil menunggu penggantian seal kit.',
            waktu: '10:10:00',
            locIdx: 0,
          },
          {
            id: 'REP-AIR-03',
            senderIdx: 0,
            title: 'Pembersihan Saringan Intake & Normalisasi Reservoir',
            description:
              'Pembersihan saringan awal selesai dilakukan dan level air reservoir kembali optimal pada 92%.',
            kategori: 'Penyelesaian Tugas',
            resolutionStatus: 'Selesai',
            replyText: 'Debit distribusi terpantau stabil hingga jam siang.',
            waktu: '11:30:00',
            locIdx: 1,
          },
        ],
      },
      now
    );
  }

  if (presetId === 'listrik') {
    return buildGenericCilegonSectorPreset(
      {
        metaId: 'listrik',
        prefix: 'ELK',
        locations: [
          {
            id: 'LOC-ELK-GI',
            nama_lokasi: 'Gardu Induk / Pusat Kontrol',
            alamat: 'Gardu Induk Cilegon Baru, Jl. Raya Anyer, Banten',
            latitude: -6.0285,
            longitude: 105.9742,
            radius_meter: 180,
          },
          {
            id: 'LOC-ELK-DIST',
            nama_lokasi: 'Area Jaringan & Distribusi Industri',
            alamat: 'Koridor SUTM Kawasan Industri Cilegon, Banten',
            latitude: -6.0112,
            longitude: 106.0048,
            radius_meter: 220,
          },
          {
            id: 'LOC-ELK-SIAGA',
            nama_lokasi: 'Pos Siaga Gangguan Lapangan',
            alamat: 'Jl. Ahmad Yani Simpang Cilegon, Banten',
            latitude: -6.0189,
            longitude: 106.0465,
            radius_meter: 160,
          },
        ],
        levels: [
          {
            id: 'LVL-ELK-SPV',
            nama_level: 'Supervisor Operasi & Gangguan',
            toleransi_menit: 10,
          },
          {
            id: 'LVL-ELK-TEK',
            nama_level: 'Teknisi Pemeliharaan Jaringan',
            toleransi_menit: 5,
          },
          { id: 'LVL-ELK-OPR', nama_level: 'Operator Gardu', toleransi_menit: 5 },
        ],
        gpsAdmin: {
          id: 'ADM-GPS-ELK',
          username: 'dispatch_listrik',
          nama: 'Pos Pengatur Beban & Siaga',
          jabatan: 'Admin GPS Operasi Listrik (gps_admin)',
          email: 'dispatch.listrik@cilegon-demo.id',
        },
        group: {
          id: 'GRP-ELK-TIM',
          nama_group: 'Tim Pemeliharaan & Siaga Listrik',
          deskripsi:
            'Pemantauan 10 personel operator gardu, tim pemeliharaan jaringan distribusi, dan unit siaga gangguan.',
        },
        employees: [
          {
            id: 'ELK-MGR-01',
            nama: 'Ir. Bagus Santoso',
            jabatan: 'Supervisor Operasi & Gangguan',
            departemen: 'Operasi Jaringan',
            levelIdx: 0,
            role: 'manager',
            isAdminEvent: true,
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:42:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:44:00', lat: -6.0285, lng: 105.9742 },
              { time: '09:50:00', lat: -6.0112, lng: 106.0048 },
              { time: '13:18:00', lat: -6.0189, lng: 106.0465 },
            ],
          },
          {
            id: 'ELK-TEK-02',
            nama: 'Yogi Permana',
            jabatan: 'Teknisi Pemeliharaan Jaringan',
            departemen: 'Tim Siaga Gangguan',
            levelIdx: 1,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:55:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 1,
            waypoints: [
              { time: '07:56:00', lat: -6.0189, lng: 106.0465 },
              { time: '09:55:00', lat: -6.0145, lng: 106.0215 },
              { time: '13:24:00', lat: -6.0112, lng: 106.0048 },
            ],
          },
          {
            id: 'ELK-OPR-03',
            nama: 'Arief Nugroho',
            jabatan: 'Operator Gardu Shift Pagi',
            departemen: 'Gardu Induk Cilegon',
            levelIdx: 2,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:54:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 17,
            waypoints: [
              { time: '07:35:00', lat: -6.0285, lng: 105.9742 },
              { time: '09:48:00', lat: -6.0286, lng: 105.9741 },
              { time: '13:20:00', lat: -6.0284, lng: 105.9743 },
            ],
          },
          {
            id: 'ELK-TEK-04',
            nama: 'Fikri Ramadhan',
            jabatan: 'Teknisi PDKB Jaringan SUTM',
            departemen: 'Pemeliharaan Jaringan',
            levelIdx: 1,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:51:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '07:52:00', lat: -6.0112, lng: 106.0048 },
              { time: '09:58:00', lat: -6.0124, lng: 106.0062 },
              { time: '13:25:00', lat: -6.0115, lng: 106.0051 },
            ],
          },
          {
            id: 'ELK-OPR-05',
            nama: 'Samsul Arifin',
            jabatan: 'Operator SCADA & Kubikel',
            departemen: 'Gardu Induk Cilegon',
            levelIdx: 2,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 0,
            locIndices: [0, 1, 2],
            checkInTime: '06:57:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 3,
            waypoints: [
              { time: '07:40:00', lat: -6.0285, lng: 105.9742 },
              { time: '10:00:00', lat: -6.0283, lng: 105.9745 },
              { time: '13:21:00', lat: -6.0286, lng: 105.974 },
            ],
          },
          {
            id: 'ELK-TEK-06',
            nama: 'Rendra Kusuma',
            jabatan: 'Teknisi Proteksi & Relay',
            departemen: 'Operasi Jaringan',
            levelIdx: 1,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:56:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            isDinasLuar: true,
            dinasLabel: 'Uji Relay Penyulang Industri B4',
            liveOffsetMin: 1,
            waypoints: [
              { time: '07:58:00', lat: -6.0189, lng: 106.0465 },
              { time: '10:02:00', lat: -6.0112, lng: 106.0048 },
              { time: '13:27:00', lat: -6.0155, lng: 106.019 },
            ],
          },
          {
            id: 'ELK-OPR-07',
            nama: 'Cahyadi Putra',
            jabatan: 'Operator Gardu Shift Sore',
            departemen: 'Gardu Induk Cilegon',
            levelIdx: 2,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '14:55:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 2,
            waypoints: [
              { time: '10:01:00', lat: -6.0285, lng: 105.9742 },
              { time: '13:26:00', lat: -6.0281, lng: 105.9744 },
            ],
          },
          {
            id: 'ELK-TEK-08',
            nama: 'Eko Purnomo',
            jabatan: 'Tim Unit Cepat Gangguan Sore',
            departemen: 'Tim Siaga Gangguan',
            levelIdx: 1,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 1,
            locIndices: [0, 1, 2],
            checkInTime: '15:09:00',
            timeStatus: 'Terlambat (Melewati Toleransi)',
            attStatus: 'Terlambat',
            liveOffsetMin: 4,
            waypoints: [
              { time: '10:04:00', lat: -6.0189, lng: 106.0465 },
              { time: '13:29:00', lat: -6.0186, lng: 106.0461 },
            ],
          },
          {
            id: 'ELK-OPR-09',
            nama: 'Darmawan',
            jabatan: 'Operator Gardu Shift Malam',
            departemen: 'Gardu Induk Cilegon',
            levelIdx: 2,
            role: 'employee',
            workType: 'shift',
            shiftIdx: 2,
            locIndices: [0, 1, 2],
            checkInTime: '00:02:00',
            checkOutTime: '07:04:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            waypoints: [{ time: '06:50:00', lat: -6.0285, lng: 105.9742 }],
          },
          {
            id: 'ELK-SPV-10',
            nama: 'Nugroho Adi',
            jabatan: 'Koordinator K3 & LOTO Lapangan',
            departemen: 'Operasi Jaringan',
            levelIdx: 0,
            role: 'employee',
            workType: 'daily',
            locIndices: [0, 1, 2],
            checkInTime: '07:48:00',
            timeStatus: 'Tepat Waktu',
            attStatus: 'Hadir',
            liveOffsetMin: 15,
            waypoints: [
              { time: '07:50:00', lat: -6.0112, lng: 106.0048 },
              { time: '09:57:00', lat: -6.0189, lng: 106.0465 },
              { time: '13:22:00', lat: -6.0116, lng: 106.0052 },
            ],
          },
        ],
        event: {
          id: 'EVT-ELK-LOTO',
          nama: 'Briefing K3 / Lockout-Tagout (LOTO)',
          deskripsi:
            'Prosedur isolasi tegangan menengah, uji tanpa tegangan, dan grounding kerja sebelum pemeliharaan kubikel.',
          jamMulai: '07:30',
          jamSelesai: '08:45',
          locIdx: 0,
        },
        reports: [
          {
            id: 'REP-ELK-01',
            senderIdx: 1,
            title: 'Hotspot Termovisi pada Koneksi Terminasi Trafo #2',
            description:
              'Pemeriksaan kamera termal mendeteksi kenaikan suhu 78°C pada sepatu kabel fasa S di gardu distribusi industri.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Terbuka',
            replyText:
              'Jadwalkan pengencangan koneksi dan penggantian lug dengan LOTO pada jendela beban rendah.',
            waktu: '09:10:00',
            locIdx: 1,
          },
          {
            id: 'REP-ELK-02',
            senderIdx: 2,
            title: 'Pengecekan Indikator Relay Proteksi Penyulang B4',
            description:
              'Alarm minor arus gangguan sesaat muncul akibat dahan pohon menyentuh SUTM dan sudah diamankan.',
            kategori: 'Insiden / Kendala',
            resolutionStatus: 'Sedang Diproses',
            replyText:
              'Tim pemangkasan jalur sedang membersihkan ruang bebas jaringan.',
            waktu: '10:20:00',
            locIdx: 0,
          },
          {
            id: 'REP-ELK-03',
            senderIdx: 0,
            title: 'Kalibrasi KWH Meter & Uji Beban Pos Siaga Selesai',
            description:
              'Seluruh panel distribusi cadangan dan genset pos siaga telah diuji beban dan berfungsi normal.',
            kategori: 'Penyelesaian Tugas',
            resolutionStatus: 'Selesai',
            replyText: 'Laporan berita acara pengujian telah diarsipkan.',
            waktu: '11:40:00',
            locIdx: 2,
          },
        ],
      },
      now
    );
  }

  // Default: 'pabrik'
  return buildGenericCilegonSectorPreset(
    {
      metaId: 'pabrik',
      prefix: 'FAB',
      locations: [
        {
          id: 'LOC-FAB-GATE',
          nama_lokasi: 'Gerbang Utama Pabrik',
          alamat: 'Kawasan Industri Cilegon Sektor Timur, Banten',
          latitude: -6.0168,
          longitude: 106.0245,
          radius_meter: 140,
        },
        {
          id: 'LOC-FAB-PROD',
          nama_lokasi: 'Lantai Produksi & Utilitas',
          alamat: 'Plant Hall 1–3 Kawasan Industri Cilegon, Banten',
          latitude: -6.0132,
          longitude: 106.0154,
          radius_meter: 180,
        },
        {
          id: 'LOC-FAB-GUDANG',
          nama_lokasi: 'Gudang Bahan Baku & Produk Jadi',
          alamat: 'Warehouse Area Blok C, Cilegon, Banten',
          latitude: -6.0096,
          longitude: 106.0198,
          radius_meter: 160,
        },
        {
          id: 'LOC-FAB-KRM',
          nama_lokasi: 'Area Logistik / Pengiriman Pabrik',
          alamat: 'Loading Bay & Weighbridge Pabrik, Cilegon, Banten',
          latitude: -6.0195,
          longitude: 106.0102,
          radius_meter: 160,
        },
      ],
      levels: [
        {
          id: 'LVL-FAB-KABAG',
          nama_level: 'Kepala Bagian / Supervisor Pabrik',
          toleransi_menit: 15,
        },
        {
          id: 'LVL-FAB-OPR',
          nama_level: 'Operator Produksi / Utilitas',
          toleransi_menit: 5,
        },
        {
          id: 'LVL-FAB-ADM',
          nama_level: 'Staf Kantor / Admin',
          toleransi_menit: 15,
        },
      ],
      gpsAdmin: {
        id: 'ADM-GPS-FAB',
        username: 'area_pabrik',
        nama: 'Pengawas Area Kawasan Pabrik',
        jabatan: 'Admin GPS Area Pabrik (gps_admin)',
        email: 'area.pabrik@cilegon-demo.id',
      },
      group: {
        id: 'GRP-FAB-AREA',
        nama_group: 'Tim Lapangan & Pengawas Area Pabrik',
        deskripsi:
          'Pemantauan 10 personel supervisor, operator produksi, tim gudang, dan pengiriman antar-gedung kawasan pabrik.',
      },
      employees: [
        {
          id: 'FAB-MGR-01',
          nama: 'Drs. Rahmat Hidayat',
          jabatan: 'Kepala Bagian Produksi & Utilitas',
          departemen: 'Produksi Pabrik',
          levelIdx: 0,
          role: 'manager',
          isAdminEvent: true,
          workType: 'daily',
          locIndices: [0, 1, 2, 3],
          checkInTime: '07:45:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 2,
          waypoints: [
            { time: '07:45:00', lat: -6.0168, lng: 106.0245 },
            { time: '09:50:00', lat: -6.0132, lng: 106.0154 },
            { time: '13:20:00', lat: -6.0096, lng: 106.0198 },
          ],
        },
        {
          id: 'FAB-OPR-02',
          nama: 'Andi Wijaya',
          jabatan: 'Operator Utilitas & Boiler',
          departemen: 'Utilitas Pabrik',
          levelIdx: 1,
          role: 'employee',
          workType: 'shift',
          shiftIdx: 0,
          locIndices: [0, 1, 2, 3],
          checkInTime: '06:55:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 1,
          waypoints: [
            { time: '07:38:00', lat: -6.0132, lng: 106.0154 },
            { time: '09:54:00', lat: -6.0135, lng: 106.0158 },
            { time: '13:25:00', lat: -6.0195, lng: 106.0102 },
          ],
        },
        {
          id: 'FAB-ADM-03',
          nama: 'Dewi Anggraini',
          jabatan: 'Koordinator Pengiriman & Gudang',
          departemen: 'PPIC & Logistik Pabrik',
          levelIdx: 2,
          role: 'employee',
          workType: 'daily',
          locIndices: [0, 1, 2, 3],
          checkInTime: '07:58:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 16,
          waypoints: [
            { time: '08:02:00', lat: -6.0096, lng: 106.0198 },
            { time: '09:56:00', lat: -6.0195, lng: 106.0102 },
            { time: '13:22:00', lat: -6.0098, lng: 106.0195 },
          ],
        },
        {
          id: 'FAB-OPR-04',
          nama: 'Galang Prakasa',
          jabatan: 'Operator Line Produksi 1',
          departemen: 'Produksi Pabrik',
          levelIdx: 1,
          role: 'employee',
          workType: 'shift',
          shiftIdx: 0,
          locIndices: [0, 1, 2, 3],
          checkInTime: '06:57:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 2,
          waypoints: [
            { time: '07:42:00', lat: -6.0132, lng: 106.0154 },
            { time: '09:58:00', lat: -6.0134, lng: 106.0151 },
            { time: '13:24:00', lat: -6.013, lng: 106.0156 },
          ],
        },
        {
          id: 'FAB-OPR-05',
          nama: 'Nana Supriatna',
          jabatan: 'Operator Forklift Gudang',
          departemen: 'PPIC & Logistik Pabrik',
          levelIdx: 1,
          role: 'employee',
          workType: 'shift',
          shiftIdx: 0,
          locIndices: [0, 1, 2, 3],
          checkInTime: '07:09:00',
          timeStatus: 'Terlambat (Melewati Toleransi)',
          attStatus: 'Terlambat',
          liveOffsetMin: 3,
          waypoints: [
            { time: '07:44:00', lat: -6.0096, lng: 106.0198 },
            { time: '10:00:00', lat: -6.0195, lng: 106.0102 },
            { time: '13:26:00', lat: -6.0094, lng: 106.0192 },
          ],
        },
        {
          id: 'FAB-ADM-06',
          nama: 'Riska Amelia',
          jabatan: 'Analis QC Produk Jadi',
          departemen: 'Quality Control Pabrik',
          levelIdx: 2,
          role: 'employee',
          workType: 'daily',
          locIndices: [0, 1, 2, 3],
          checkInTime: '07:52:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 1,
          waypoints: [
            { time: '07:54:00', lat: -6.0132, lng: 106.0154 },
            { time: '09:55:00', lat: -6.0096, lng: 106.0198 },
            { time: '13:27:00', lat: -6.0136, lng: 106.0159 },
          ],
        },
        {
          id: 'FAB-ADM-07',
          nama: 'Taufan Kurniawan',
          jabatan: 'Petugas Timbangan & Gate Pabrik',
          departemen: 'PPIC & Logistik Pabrik',
          levelIdx: 2,
          role: 'employee',
          workType: 'daily',
          locIndices: [0, 1, 2, 3],
          checkInTime: '07:50:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 15,
          waypoints: [
            { time: '07:51:00', lat: -6.0168, lng: 106.0245 },
            { time: '10:02:00', lat: -6.0195, lng: 106.0102 },
            { time: '13:21:00', lat: -6.0165, lng: 106.0242 },
          ],
        },
        {
          id: 'FAB-OPR-08',
          nama: 'Subhanallah',
          jabatan: 'Operator Line Produksi Shift Sore',
          departemen: 'Produksi Pabrik',
          levelIdx: 1,
          role: 'employee',
          workType: 'shift',
          shiftIdx: 1,
          locIndices: [0, 1, 2, 3],
          checkInTime: '14:54:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 2,
          waypoints: [
            { time: '10:03:00', lat: -6.0132, lng: 106.0154 },
            { time: '13:28:00', lat: -6.0135, lng: 106.015 },
          ],
        },
        {
          id: 'FAB-OPR-09',
          nama: 'Komarudin',
          jabatan: 'Operator Boiler Shift Malam',
          departemen: 'Utilitas Pabrik',
          levelIdx: 1,
          role: 'employee',
          workType: 'shift',
          shiftIdx: 2,
          locIndices: [0, 1, 2, 3],
          checkInTime: '00:03:00',
          checkOutTime: '07:04:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          waypoints: [{ time: '06:50:00', lat: -6.0132, lng: 106.0154 }],
        },
        {
          id: 'FAB-SPV-10',
          nama: 'Irwan Hermawan',
          jabatan: 'Supervisor Gudang & Pengiriman',
          departemen: 'PPIC & Logistik Pabrik',
          levelIdx: 0,
          role: 'employee',
          workType: 'daily',
          locIndices: [0, 1, 2, 3],
          checkInTime: '07:47:00',
          timeStatus: 'Tepat Waktu',
          attStatus: 'Hadir',
          liveOffsetMin: 3,
          waypoints: [
            { time: '07:49:00', lat: -6.0195, lng: 106.0102 },
            { time: '09:59:00', lat: -6.0096, lng: 106.0198 },
            { time: '13:29:00', lat: -6.0192, lng: 106.0105 },
          ],
        },
      ],
      event: {
        id: 'EVT-FAB-TALK',
        nama: 'Morning Safety Talk Pabrik',
        deskripsi:
          'Briefing target produksi harian, penggunaan earplug/safety shoes, dan jalur forklift area gudang.',
        jamMulai: '07:30',
        jamSelesai: '08:30',
        locIdx: 0,
      },
      reports: [
        {
          id: 'REP-FAB-01',
          senderIdx: 1,
          title: 'Sensor Suhu Conveyor Line 2 Membutuhkan Kalibrasi',
          description:
            'Pembacaan termokopel pada zona pemanasan Line 2 berfluktuasi 4°C dari setpoint standar.',
          kategori: 'Insiden / Kendala',
          resolutionStatus: 'Terbuka',
          replyText:
            'Tim instrumentasi segera jadwalkan pemeriksaan saat pergantian batch.',
          waktu: '08:40:00',
          locIdx: 1,
        },
        {
          id: 'REP-FAB-02',
          senderIdx: 2,
          title: 'Penataan Ulang Pallet Bahan Baku di Rak B3',
          description:
            'Pengiriman bahan baku pagi melebihi kapasitas rak B3 sehingga sebagian dipindahkan ke zona transit.',
          kategori: 'Insiden / Kendala',
          resolutionStatus: 'Sedang Diproses',
          replyText: 'Area transit sudah diberi penanda lot FIFO.',
          waktu: '09:55:00',
          locIdx: 2,
        },
        {
          id: 'REP-FAB-03',
          senderIdx: 0,
          title: 'Verifikasi Timbangan Truk & Loading Pengiriman Siang',
          description:
            'Kalibrasi timbangan jembatan dan pemuatan 3 armada produk jadi berjalan tanpa hambatan.',
          kategori: 'Penyelesaian Tugas',
          resolutionStatus: 'Selesai',
          replyText: 'Surat jalan dan hasil QC lot sudah disetujui.',
          waktu: '11:25:00',
          locIdx: 3,
        },
      ],
    },
    now
  );
}
