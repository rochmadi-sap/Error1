import * as XLSX from 'xlsx';
import {
  AccountStatus,
  AttendanceStoreData,
  Employee,
  EmployeeSchedule,
  RoleType,
} from '../types/attendance';
import { createStandardDaySchedule, exportToCSV } from './attendanceUtils';

export interface BulkColumnSpec {
  key: keyof RawBulkEmployeeRow;
  label: string;
  required: boolean;
  format: string;
  description: string;
}

export interface RawBulkEmployeeRow {
  nama_lengkap: string;
  nik_atau_id_karyawan: string;
  email_atau_username: string;
  no_hp: string;
  role: string;
  level_jabatan: string;
  atasan_nik: string;
  pola_jadwal: string;
  nama_jadwal_atau_shift: string;
  lokasi_diizinkan: string;
  group_gps: string;
  status_aktif: string;
  jabatan?: string;
  departemen?: string;
  password_awal?: string;
}

export type ValidationRowStatus = 'valid' | 'warning' | 'error';

export interface ValidatedBulkRow {
  rowNumber: number; // 1-based data row index (or spreadsheet row number)
  raw: RawBulkEmployeeRow;
  status: ValidationRowStatus;
  errors: string[];
  warnings: string[];
  operation: 'insert' | 'update' | 'skip';
  resolved?: {
    employee: Employee;
    schedule: EmployeeSchedule;
    trackingGroupIds: string[];
    levelName: string;
    locationNames: string[];
    scheduleLabel: string;
    trackingGroupNames: string[];
    managerName?: string;
  };
}

export interface BulkValidationSummary {
  totalRows: number;
  validCount: number;
  warningCount: number;
  readyCount: number;
  errorCount: number;
  insertCount: number;
  updateCount: number;
  rows: ValidatedBulkRow[];
}

export const BULK_IMPORT_COLUMNS: BulkColumnSpec[] = [
  {
    key: 'nama_lengkap',
    label: 'nama_lengkap',
    required: true,
    format: 'Teks (min. 2 karakter)',
    description: 'Nama lengkap karyawan.',
  },
  {
    key: 'nik_atau_id_karyawan',
    label: 'nik_atau_id_karyawan',
    required: true,
    format: 'Teks unik (mis. EMP-001)',
    description: 'NIK atau ID Karyawan unik (otomatis huruf kapital).',
  },
  {
    key: 'email_atau_username',
    label: 'email_atau_username',
    required: true,
    format: 'Email valid atau username',
    description: 'Digunakan untuk login karyawan bersama password awal.',
  },
  {
    key: 'no_hp',
    label: 'no_hp',
    required: false,
    format: 'Nomor telepon (mis. 08123456789)',
    description: 'Nomor WhatsApp/HP aktif karyawan (opsional).',
  },
  {
    key: 'role',
    label: 'role',
    required: true,
    format: 'employee | manager | gps_admin | event_admin | admin',
    description: 'Hak akses utama pengguna pada aplikasi HadirKu.',
  },
  {
    key: 'level_jabatan',
    label: 'level_jabatan',
    required: true,
    format: 'Sesuai Master Level & Toleransi',
    description: 'Nama level jabatan yang terdaftar di Master Level.',
  },
  {
    key: 'atasan_nik',
    label: 'atasan_nik',
    required: false,
    format: 'NIK/ID atasan (mis. MGR-001)',
    description: 'Menghubungkan bawahan ke manager_id atasan langsung.',
  },
  {
    key: 'pola_jadwal',
    label: 'pola_jadwal',
    required: true,
    format: 'harian | shift',
    description: 'Jenis pola kerja karyawan (harian atau shift).',
  },
  {
    key: 'nama_jadwal_atau_shift',
    label: 'nama_jadwal_atau_shift',
    required: true,
    format: 'Nama pola harian / HH:mm-HH:mm / Nama Shift',
    description:
      'Untuk pola harian: nama pola (mis. Reguler Kantor (08:00-17:00)) atau format jam 08:00-17:00. Untuk shift: nama shift di Master Shift (pisahkan ";" jika >1).',
  },
  {
    key: 'lokasi_diizinkan',
    label: 'lokasi_diizinkan',
    required: true,
    format: 'Pisahkan ";" atau "," jika >1',
    description: 'Nama lokasi absen yang terdaftar di Master Lokasi.',
  },
  {
    key: 'group_gps',
    label: 'group_gps',
    required: false,
    format: 'Nama Group Tracking (pisahkan ";")',
    description:
      'Mengaktifkan pemantauan GPS dan memasukkan karyawan ke group terkait.',
  },
  {
    key: 'status_aktif',
    label: 'status_aktif',
    required: false,
    format: 'aktif | nonaktif (default: aktif)',
    description: 'Status akun karyawan saat diimpor.',
  },
];

export const STANDARD_DAILY_SCHEDULE_PRESETS: {
  aliases: string[];
  nama_pola: string;
  jam_masuk: string;
  jam_pulang: string;
  includeWeekend: boolean;
}[] = [
  {
    aliases: [
      'reguler kantor (08:00-17:00)',
      'reguler kantor',
      'jam kerja reguler kantor',
      'jadwal harian karyawan',
      'reguler',
      'kantor reguler',
      'office regular',
    ],
    nama_pola: 'Reguler Kantor (08:00-17:00)',
    jam_masuk: '08:00',
    jam_pulang: '17:00',
    includeWeekend: false,
  },
  {
    aliases: [
      'kantor pagi (07:30-16:30)',
      'kantor pagi',
      'jam kerja pagi',
    ],
    nama_pola: 'Kantor Pagi (07:30-16:30)',
    jam_masuk: '07:30',
    jam_pulang: '16:30',
    includeWeekend: false,
  },
  {
    aliases: [
      'operasional pagi (07:00-14:00)',
      'operasional pagi',
      'jadwal pagi',
    ],
    nama_pola: 'Operasional Pagi (07:00-14:00)',
    jam_masuk: '07:00',
    jam_pulang: '14:00',
    includeWeekend: false,
  },
  {
    aliases: [
      'operasional 6 hari (08:00-16:00)',
      'operasional 6 hari',
      '6 hari kerja',
    ],
    nama_pola: 'Operasional 6 Hari (08:00-16:00)',
    jam_masuk: '08:00',
    jam_pulang: '16:00',
    includeWeekend: true,
  },
];

const ROLE_ALIASES: Record<string, { baseRole: RoleType; isAdminEvent: boolean }> = {
  employee: { baseRole: 'employee', isAdminEvent: false },
  karyawan: { baseRole: 'employee', isAdminEvent: false },
  staff: { baseRole: 'employee', isAdminEvent: false },
  manager: { baseRole: 'manager', isAdminEvent: false },
  manajer: { baseRole: 'manager', isAdminEvent: false },
  gps_admin: { baseRole: 'gps_admin', isAdminEvent: false },
  'admin gps': { baseRole: 'gps_admin', isAdminEvent: false },
  event_admin: { baseRole: 'admin_event', isAdminEvent: true },
  admin_event: { baseRole: 'admin_event', isAdminEvent: true },
  'admin event': { baseRole: 'admin_event', isAdminEvent: true },
  admin: { baseRole: 'admin', isAdminEvent: false },
  super_admin: { baseRole: 'admin', isAdminEvent: false },
};

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const HEADER_ALIAS_MAP: Record<string, keyof RawBulkEmployeeRow> = {
  nama_lengkap: 'nama_lengkap',
  nama: 'nama_lengkap',
  full_name: 'nama_lengkap',
  nik_atau_id_karyawan: 'nik_atau_id_karyawan',
  nik: 'nik_atau_id_karyawan',
  id_karyawan: 'nik_atau_id_karyawan',
  nik_id_karyawan: 'nik_atau_id_karyawan',
  email_atau_username: 'email_atau_username',
  email: 'email_atau_username',
  username: 'email_atau_username',
  no_hp: 'no_hp',
  hp: 'no_hp',
  telepon: 'no_hp',
  no_telp: 'no_hp',
  whatsapp: 'no_hp',
  role: 'role',
  peran: 'role',
  level_jabatan: 'level_jabatan',
  level: 'level_jabatan',
  atasan_nik: 'atasan_nik',
  nik_atasan: 'atasan_nik',
  manager_id: 'atasan_nik',
  id_atasan: 'atasan_nik',
  pola_jadwal: 'pola_jadwal',
  pola_kerja: 'pola_jadwal',
  work_type: 'pola_jadwal',
  nama_jadwal_atau_shift: 'nama_jadwal_atau_shift',
  jadwal_atau_shift: 'nama_jadwal_atau_shift',
  nama_jadwal: 'nama_jadwal_atau_shift',
  nama_shift: 'nama_jadwal_atau_shift',
  lokasi_diizinkan: 'lokasi_diizinkan',
  lokasi: 'lokasi_diizinkan',
  lokasi_absen: 'lokasi_diizinkan',
  group_gps: 'group_gps',
  grup_gps: 'group_gps',
  tracking_group: 'group_gps',
  status_aktif: 'status_aktif',
  status: 'status_aktif',
  status_akun: 'status_aktif',
  jabatan: 'jabatan',
  departemen: 'departemen',
  password_awal: 'password_awal',
  password: 'password_awal',
};

function sanitizeCsvCell(value: string): string {
  const trimmed = value.trim();
  // Prevent CSV formula injection when exporting back to Excel
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function splitListTokens(raw: string): string[] {
  if (!raw.trim()) return [];
  const separator = raw.includes(';') ? ';' : ',';
  return raw
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildTemplateSampleRows(data: AttendanceStoreData): RawBulkEmployeeRow[] {
  const defaultLevel = data.levels[0]?.nama_level || 'Staff Operasional';
  const managerLevel =
    data.levels.find((l) => /manager|kepala|supervisor|lead/i.test(l.nama_level))
      ?.nama_level ||
    data.levels[1]?.nama_level ||
    defaultLevel;

  const loc1 = data.locations[0]?.nama_lokasi || 'Kantor Pusat';
  const loc2 = data.locations[1]?.nama_lokasi || '';
  const multiLoc = loc2 ? `${loc1}; ${loc2}` : loc1;

  const shift1 = data.shifts[0]?.nama_shift || 'Shift Pagi (07:00-15:00)';
  const shift2 = data.shifts[1]?.nama_shift || '';
  const shiftSample = shift2 ? `${shift1}; ${shift2}` : shift1;

  const group1 = data.trackingGroups[0]?.nama_group || 'Tim Operasional Lapangan';

  return [
    {
      nama_lengkap: 'Rendra Pratama',
      nik_atau_id_karyawan: 'EMP-101',
      email_atau_username: 'rendra.pratama@perusahaan.co.id',
      no_hp: '081234567801',
      role: 'manager',
      level_jabatan: managerLevel,
      atasan_nik: '',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: multiLoc,
      group_gps: '',
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Dewi Anggraini',
      nik_atau_id_karyawan: 'EMP-102',
      email_atau_username: 'dewi.anggraini@perusahaan.co.id',
      no_hp: '081234567802',
      role: 'employee',
      level_jabatan: defaultLevel,
      atasan_nik: 'EMP-101',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: loc1,
      group_gps: group1,
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Bagus Santoso',
      nik_atau_id_karyawan: 'EMP-103',
      email_atau_username: 'bagus.santoso@perusahaan.co.id',
      no_hp: '081234567803',
      role: 'employee',
      level_jabatan: defaultLevel,
      atasan_nik: 'EMP-101',
      pola_jadwal: 'shift',
      nama_jadwal_atau_shift: shiftSample,
      lokasi_diizinkan: multiLoc,
      group_gps: group1,
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Nadia Kusuma',
      nik_atau_id_karyawan: 'EMP-104',
      email_atau_username: 'nadia.kusuma@perusahaan.co.id',
      no_hp: '',
      role: 'event_admin',
      level_jabatan: defaultLevel,
      atasan_nik: 'EMP-101',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Kantor Pagi (07:30-16:30)',
      lokasi_diizinkan: loc1,
      group_gps: '',
      status_aktif: 'aktif',
    },
  ];
}

export function buildSampleTestImportRows(
  data: AttendanceStoreData
): RawBulkEmployeeRow[] {
  const defaultLevel = data.levels[0]?.nama_level || 'Staff Operasional';
  const managerLevel =
    data.levels.find((l) => /manager|kepala|supervisor|lead/i.test(l.nama_level))
      ?.nama_level ||
    data.levels[1]?.nama_level ||
    defaultLevel;
  const loc1 = data.locations[0]?.nama_lokasi || 'Kantor Pusat';
  const loc2 = data.locations[1]?.nama_lokasi || '';
  const multiLoc = loc2 ? `${loc1}; ${loc2}` : loc1;
  const shift1 = data.shifts[0]?.nama_shift || 'Shift Pagi';
  const group1 = data.trackingGroups[0]?.nama_group || '';

  return [
    {
      nama_lengkap: 'Hendro Wijaya',
      nik_atau_id_karyawan: 'IMP-001',
      email_atau_username: 'hendro.wijaya@perusahaan.co.id',
      no_hp: '081280001001',
      role: 'manager',
      level_jabatan: managerLevel,
      atasan_nik: '',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: multiLoc,
      group_gps: group1,
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Rina Marlina',
      nik_atau_id_karyawan: 'IMP-002',
      email_atau_username: 'rina.marlina@perusahaan.co.id',
      no_hp: '081280001002',
      role: 'employee',
      level_jabatan: defaultLevel,
      atasan_nik: 'IMP-001',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: loc1,
      group_gps: group1,
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Fajar Nugroho',
      nik_atau_id_karyawan: 'IMP-003',
      email_atau_username: 'fajar.nugroho@perusahaan.co.id',
      no_hp: '',
      role: 'employee',
      level_jabatan: defaultLevel,
      atasan_nik: 'IMP-001',
      pola_jadwal: data.shifts.length > 0 ? 'shift' : 'harian',
      nama_jadwal_atau_shift:
        data.shifts.length > 0 ? shift1 : 'Kantor Pagi (07:30-16:30)',
      lokasi_diizinkan: loc1,
      group_gps: '',
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Sari Puspita',
      nik_atau_id_karyawan: 'IMP-004',
      email_atau_username: 'sari.puspita@perusahaan.co.id',
      no_hp: '081280001004',
      role: 'event_admin',
      level_jabatan: defaultLevel,
      atasan_nik: 'IMP-001',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: loc1,
      group_gps: 'Group Contoh Tidak Ada',
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Dodi Kurniawan',
      nik_atau_id_karyawan: 'IMP-002',
      email_atau_username: 'dodi.kurniawan@perusahaan.co.id',
      no_hp: '081280001005',
      role: 'employee',
      level_jabatan: defaultLevel,
      atasan_nik: 'IMP-001',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: loc1,
      group_gps: '',
      status_aktif: 'aktif',
    },
    {
      nama_lengkap: 'Tono Prasetyo',
      nik_atau_id_karyawan: 'IMP-006',
      email_atau_username: 'tono.prasetyo@perusahaan.co.id',
      no_hp: '081280001006',
      role: 'employee',
      level_jabatan: 'Level Tidak Terdaftar',
      atasan_nik: '',
      pola_jadwal: 'harian',
      nama_jadwal_atau_shift: 'Reguler Kantor (08:00-17:00)',
      lokasi_diizinkan: 'Lokasi Belum Terdaftar',
      group_gps: '',
      status_aktif: 'aktif',
    },
  ];
}

export function downloadEmployeeTemplateCSV(data: AttendanceStoreData): void {
  const headers = BULK_IMPORT_COLUMNS.map((c) => c.label);
  const sampleRows = buildTemplateSampleRows(data);

  const infoRow = BULK_IMPORT_COLUMNS.map(
    (c) => `# [${c.required ? 'WAJIB' : 'OPSIONAL'}] ${c.format}`
  );

  const rows = [
    infoRow,
    ...sampleRows.map((row) => BULK_IMPORT_COLUMNS.map((c) => row[c.key] || '')),
  ];

  exportToCSV('template-import-karyawan-hadirku.csv', headers, rows);
}

export function downloadEmployeeTemplateXLSX(data: AttendanceStoreData): void {
  const headers = BULK_IMPORT_COLUMNS.map((c) => c.label);
  const sampleRows = buildTemplateSampleRows(data);

  const sheet1Data = [
    headers,
    ...sampleRows.map((row) => BULK_IMPORT_COLUMNS.map((c) => row[c.key] || '')),
  ];

  const wsTemplate = XLSX.utils.aoa_to_sheet(sheet1Data);
  wsTemplate['!cols'] = [
    { wch: 24 },
    { wch: 22 },
    { wch: 32 },
    { wch: 16 },
    { wch: 15 },
    { wch: 22 },
    { wch: 16 },
    { wch: 14 },
    { wch: 28 },
    { wch: 30 },
    { wch: 24 },
    { wch: 14 },
  ];

  const guideRows: (string | number)[][] = [
    ['Nama Kolom', 'Status', 'Format / Nilai Valid', 'Keterangan'],
    ...BULK_IMPORT_COLUMNS.map((c) => [
      c.label,
      c.required ? 'WAJIB' : 'OPSIONAL',
      c.format,
      c.description,
    ]),
    [],
    ['REFERENSI MASTER DATA SAAT INI', '', '', ''],
    [
      'Master Level & Toleransi',
      'Referensi',
      data.levels.map((l) => `${l.nama_level} (${l.toleransi_menit}m)`).join('; ') ||
        'Belum ada master level',
      'Gunakan nama level persis untuk kolom level_jabatan.',
    ],
    [
      'Master Lokasi Absen',
      'Referensi',
      data.locations.map((l) => l.nama_lokasi).join('; ') ||
        'Belum ada master lokasi',
      'Pisahkan dengan ";" atau "," jika lebih dari 1 lokasi.',
    ],
    [
      'Master Shift',
      'Referensi',
      data.shifts.map((s) => `${s.nama_shift} (${s.jam_masuk}-${s.jam_keluar})`).join('; ') ||
        'Belum ada master shift',
      'Digunakan jika pola_jadwal bernilai shift.',
    ],
    [
      'Pola Jadwal Harian Tersedia',
      'Referensi',
      STANDARD_DAILY_SCHEDULE_PRESETS.map((p) => p.nama_pola).join('; '),
      'Atau tulis rentang jam seperti "08:00-17:00".',
    ],
    [
      'Master Group GPS',
      'Referensi',
      data.trackingGroups.map((g) => g.nama_group).join('; ') ||
        'Belum ada group GPS',
      'Opsional. Menghubungkan karyawan ke pemantauan GPS.',
    ],
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [
    { wch: 28 },
    { wch: 14 },
    { wch: 48 },
    { wch: 52 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template_Karyawan');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Keterangan_Kolom');
  XLSX.writeFile(wb, 'template-import-karyawan-hadirku.xlsx');
}

function splitCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  // Detect primary delimiter from first non-empty non-comment line
  const firstLine =
    clean
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0 && !line.trim().startsWith('#')) || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export async function parseBulkEmployeeFile(
  file: File
): Promise<{ rows: RawBulkEmployeeRow[]; detectedColumns: string[]; sheetName?: string }> {
  const lowerName = file.name.toLowerCase();
  let matrix: string[][] = [];
  let sheetName: string | undefined;

  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    matrix = splitCsvLines(text);
  } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
    }
    const sheet = workbook.Sheets[sheetName];
    const rawAoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    matrix = rawAoa.map((row) =>
      Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []
    );
  } else {
    throw new Error('Format file tidak didukung. Gunakan file .csv atau .xlsx.');
  }

  if (matrix.length === 0) {
    throw new Error('File kosong atau tidak memiliki baris data.');
  }

  // Locate header row (first row that contains at least 2 recognizable column headers, or row 0)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, matrix.length); i += 1) {
    const matchedCount = matrix[i].filter(
      (cell) => HEADER_ALIAS_MAP[normalizeHeaderKey(cell)] !== undefined
    ).length;
    if (matchedCount >= 2) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaders = matrix[headerRowIdx];
  const mappedHeaders = rawHeaders.map(
    (h) => HEADER_ALIAS_MAP[normalizeHeaderKey(h)] || null
  );
  const detectedColumns = rawHeaders.filter(Boolean);

  if (!mappedHeaders.some(Boolean)) {
    throw new Error(
      'Header kolom tidak dikenali. Pastikan menggunakan template HadirKu (nama_lengkap, nik_atau_id_karyawan, email_atau_username, dst).'
    );
  }

  const parsedRows: RawBulkEmployeeRow[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
    const rowCells = matrix[r];
    if (!rowCells || rowCells.every((c) => !c.trim())) continue;
    // Skip template instruction comment row starting with "#"
    const firstNonEmpty = rowCells.find((c) => c.trim().length > 0) || '';
    if (firstNonEmpty.trim().startsWith('#')) continue;

    const record: RawBulkEmployeeRow = {
      nama_lengkap: '',
      nik_atau_id_karyawan: '',
      email_atau_username: '',
      no_hp: '',
      role: '',
      level_jabatan: '',
      atasan_nik: '',
      pola_jadwal: '',
      nama_jadwal_atau_shift: '',
      lokasi_diizinkan: '',
      group_gps: '',
      status_aktif: '',
    };

    mappedHeaders.forEach((fieldKey, idx) => {
      if (!fieldKey) return;
      const val = String(rowCells[idx] ?? '').trim();
      record[fieldKey] = val;
    });

    parsedRows.push(record);
  }

  if (parsedRows.length === 0) {
    throw new Error('File tidak berisi baris data karyawan setelah baris header.');
  }

  return { rows: parsedRows, detectedColumns, sheetName };
}

function resolveDailySchedulePattern(
  rawName: string,
  existingSchedules: EmployeeSchedule[]
): {
  nama_pola: string;
  jam_masuk: string;
  jam_pulang: string;
  includeWeekend: boolean;
} | null {
  const trimmed = rawName.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed) return null;

  // 1. Match standard daily schedule presets
  const presetMatch = STANDARD_DAILY_SCHEDULE_PRESETS.find((p) =>
    p.aliases.includes(lower)
  );
  if (presetMatch) {
    return {
      nama_pola: presetMatch.nama_pola,
      jam_masuk: presetMatch.jam_masuk,
      jam_pulang: presetMatch.jam_pulang,
      includeWeekend: presetMatch.includeWeekend,
    };
  }

  // 2. Match any existing daily schedule nama_pola already used in store
  const existingMatch = existingSchedules.find(
    (s) => s.tipe === 'harian' && s.nama_pola.toLowerCase() === lower
  );
  if (existingMatch) {
    return {
      nama_pola: existingMatch.nama_pola,
      jam_masuk: existingMatch.jam_masuk_default,
      jam_pulang: existingMatch.jam_pulang_default,
      includeWeekend: Boolean(existingMatch.per_hari.sabtu?.aktif),
    };
  }

  // 3. Match explicit HH:mm-HH:mm or HH:mm - HH:mm pattern
  const timeMatch = trimmed.match(/(\d{1,2})[:.](\d{2})\s*[-–s/d]+\s*(\d{1,2})[:.](\d{2})/i);
  if (timeMatch) {
    const h1 = parseInt(timeMatch[1], 10);
    const m1 = parseInt(timeMatch[2], 10);
    const h2 = parseInt(timeMatch[3], 10);
    const m2 = parseInt(timeMatch[4], 10);
    if (h1 >= 0 && h1 <= 23 && h2 >= 0 && h2 <= 23 && m1 >= 0 && m1 <= 59 && m2 >= 0 && m2 <= 59) {
      const start = `${String(h1).padStart(2, '0')}:${String(m1).padStart(2, '0')}`;
      const end = `${String(h2).padStart(2, '0')}:${String(m2).padStart(2, '0')}`;
      const includeWeekend = /6\s*hari|sabtu/i.test(trimmed);
      return {
        nama_pola: trimmed,
        jam_masuk: start,
        jam_pulang: end,
        includeWeekend,
      };
    }
  }

  return null;
}

export function validateBulkEmployeeRows(
  rawRows: RawBulkEmployeeRow[],
  data: AttendanceStoreData,
  options: {
    allowUpdateExisting: boolean;
    defaultPassword: string;
  }
): BulkValidationSummary {
  const existingByNik = new Map(
    data.employees.map((e) => [e.id_karyawan.trim().toUpperCase(), e])
  );
  const existingEmailOwner = new Map<string, string>();
  data.employees.forEach((e) => {
    existingEmailOwner.set(e.email.trim().toLowerCase(), e.id_karyawan.trim().toUpperCase());
  });
  data.adminUsers.forEach((a) => {
    existingEmailOwner.set(a.email.trim().toLowerCase(), `ADMIN:${a.id}`);
    existingEmailOwner.set(a.username.trim().toLowerCase(), `ADMIN:${a.id}`);
  });

  const seenNiksInFile = new Map<string, number>();
  const seenEmailsInFile = new Map<string, number>();

  interface DraftValidation {
    rowNumber: number;
    raw: RawBulkEmployeeRow;
    errors: string[];
    warnings: string[];
    nik: string;
    email: string;
    atasanNik: string;
    existingEmp?: Employee;
    operation: 'insert' | 'update' | 'skip';
    baseRole: RoleType;
    isAdminEvent: boolean;
    levelId: string;
    levelName: string;
    locationIds: string[];
    locationNames: string[];
    workType: 'daily' | 'shift';
    schedule?: EmployeeSchedule;
    allowedShiftIds: string[];
    scheduleLabel: string;
    trackingGroupIds: string[];
    trackingGroupNames: string[];
    accountStatus: AccountStatus;
  }

  // Pass 1: Validate individual fields, master lookups, and intra-file duplicates
  const drafts: DraftValidation[] = rawRows.map((raw, idx) => {
    const rowNumber = idx + 1;
    const errors: string[] = [];
    const warnings: string[] = [];

    const nama = raw.nama_lengkap.trim();
    const nik = raw.nik_atau_id_karyawan.trim().toUpperCase();
    const email = raw.email_atau_username.trim();
    const emailLower = email.toLowerCase();
    const noHp = raw.no_hp.trim();
    const roleRaw = raw.role.trim().toLowerCase();
    const levelRaw = raw.level_jabatan.trim();
    const atasanNik = raw.atasan_nik.trim().toUpperCase();
    const polaRaw = raw.pola_jadwal.trim().toLowerCase();
    const schedRaw = raw.nama_jadwal_atau_shift.trim();
    const locRaw = raw.lokasi_diizinkan.trim();
    const groupRaw = raw.group_gps.trim();
    const statusRaw = raw.status_aktif.trim().toLowerCase();

    if (!nama || nama.length < 2) {
      errors.push('nama_lengkap wajib diisi (minimal 2 karakter).');
    }

    if (!nik) {
      errors.push('nik_atau_id_karyawan wajib diisi.');
    } else if (seenNiksInFile.has(nik)) {
      errors.push(
        `NIK/ID "${nik}" duplikat di dalam file (sama dengan baris #${seenNiksInFile.get(nik)}).`
      );
    } else {
      seenNiksInFile.set(nik, rowNumber);
    }

    const existingEmp = nik ? existingByNik.get(nik) : undefined;
    if (existingEmp && !options.allowUpdateExisting) {
      errors.push(
        `NIK/ID "${nik}" sudah terdaftar di sistem (${existingEmp.nama}). Aktifkan opsi perbarui data atau gunakan NIK lain.`
      );
    }

    if (!email) {
      errors.push('email_atau_username wajib diisi.');
    } else {
      const validFormat =
        email.includes('@')
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          : /^[a-zA-Z0-9._-]{3,}$/.test(email);
      if (!validFormat) {
        errors.push(
          `Format email_atau_username "${email}" tidak valid.`
        );
      } else if (seenEmailsInFile.has(emailLower)) {
        errors.push(
          `Email/username "${email}" duplikat di dalam file (baris #${seenEmailsInFile.get(emailLower)}).`
        );
      } else {
        seenEmailsInFile.set(emailLower, rowNumber);
        const owner = existingEmailOwner.get(emailLower);
        if (owner && owner !== nik) {
          errors.push(
            `Email/username "${email}" sudah dipakai oleh akun lain (${owner}).`
          );
        }
      }
    }

    // Role
    const matchedRole = ROLE_ALIASES[roleRaw];
    if (!roleRaw) {
      errors.push('role wajib diisi (employee, manager, gps_admin, event_admin, atau admin).');
    } else if (!matchedRole) {
      errors.push(
        `Role "${raw.role}" tidak valid. Gunakan: employee, manager, gps_admin, event_admin, atau admin.`
      );
    }

    // Level Jabatan
    const matchedLevel = data.levels.find(
      (l) =>
        l.nama_level.toLowerCase() === levelRaw.toLowerCase() ||
        l.id.toLowerCase() === levelRaw.toLowerCase()
    );
    if (!levelRaw) {
      errors.push('level_jabatan wajib diisi.');
    } else if (!matchedLevel) {
      errors.push(
        `Level jabatan "${levelRaw}" tidak ditemukan di Master Level & Toleransi.`
      );
    }

    // Pola jadwal & Nama Jadwal/Shift
    let workType: 'daily' | 'shift' = 'daily';
    let allowedShiftIds: string[] = [];
    let resolvedSchedule: EmployeeSchedule | undefined;
    let scheduleLabel = '';

    if (!polaRaw) {
      errors.push('pola_jadwal wajib diisi (harian atau shift).');
    } else if (polaRaw === 'harian' || polaRaw === 'daily') {
      workType = 'daily';
      if (!schedRaw) {
        errors.push('nama_jadwal_atau_shift wajib diisi untuk pola harian.');
      } else {
        const dailyPattern = resolveDailySchedulePattern(schedRaw, data.schedules);
        if (!dailyPattern) {
          errors.push(
            `Jadwal harian "${schedRaw}" tidak dikenali. Gunakan nama pola (mis. Reguler Kantor (08:00-17:00)) atau format jam HH:mm-HH:mm.`
          );
        } else {
          scheduleLabel = `${dailyPattern.nama_pola} (${dailyPattern.jam_masuk}–${dailyPattern.jam_pulang})`;
          resolvedSchedule = {
            employee_id: nik || `TMP-${rowNumber}`,
            nama_pola: dailyPattern.nama_pola,
            tipe: 'harian',
            jam_masuk_default: dailyPattern.jam_masuk,
            jam_pulang_default: dailyPattern.jam_pulang,
            per_hari: createStandardDaySchedule(
              dailyPattern.jam_masuk,
              dailyPattern.jam_pulang,
              dailyPattern.includeWeekend
            ),
          };
        }
      }
    } else if (polaRaw === 'shift') {
      workType = 'shift';
      if (!schedRaw) {
        errors.push('nama_jadwal_atau_shift wajib diisi dengan nama shift dari Master Shift.');
      } else if (data.shifts.length === 0) {
        errors.push(
          'Master Shift masih kosong. Tambahkan shift di menu Master Shift terlebih dahulu.'
        );
      } else if (/^(semua|semua shift|semua shift aktif|all)$/i.test(schedRaw)) {
        allowedShiftIds = data.shifts.map((s) => s.id);
        const firstShift = data.shifts[0];
        scheduleLabel = `Semua Shift (${data.shifts.length})`;
        resolvedSchedule = {
          employee_id: nik || `TMP-${rowNumber}`,
          nama_pola: 'Pola Shift Operasional',
          tipe: 'shift',
          jam_masuk_default: firstShift.jam_masuk,
          jam_pulang_default: firstShift.jam_keluar,
          per_hari: createStandardDaySchedule(
            firstShift.jam_masuk,
            firstShift.jam_keluar,
            true
          ),
        };
      } else {
        const tokens = splitListTokens(schedRaw);
        const matchedShifts = tokens.map((token) => ({
          token,
          shift: data.shifts.find(
            (s) =>
              s.nama_shift.toLowerCase() === token.toLowerCase() ||
              s.id.toLowerCase() === token.toLowerCase()
          ),
        }));
        const missingShifts = matchedShifts
          .filter((item) => !item.shift)
          .map((item) => item.token);
        if (missingShifts.length > 0) {
          errors.push(
            `Shift tidak ditemukan di Master Shift: ${missingShifts.join(', ')}.`
          );
        } else {
          const validShifts = matchedShifts
            .map((m) => m.shift!)
            .filter(Boolean);
          allowedShiftIds = validShifts.map((s) => s.id);
          const firstShift = validShifts[0];
          scheduleLabel = validShifts.map((s) => s.nama_shift).join(', ');
          resolvedSchedule = {
            employee_id: nik || `TMP-${rowNumber}`,
            nama_pola: `Shift: ${scheduleLabel}`,
            tipe: 'shift',
            jam_masuk_default: firstShift.jam_masuk,
            jam_pulang_default: firstShift.jam_keluar,
            per_hari: createStandardDaySchedule(
              firstShift.jam_masuk,
              firstShift.jam_keluar,
              true
            ),
          };
        }
      }
    } else {
      errors.push(
        `pola_jadwal "${raw.pola_jadwal}" tidak valid. Gunakan "harian" atau "shift".`
      );
    }

    // Lokasi Diizinkan (wajib)
    const locationIds: string[] = [];
    const locationNames: string[] = [];
    if (!locRaw) {
      errors.push('lokasi_diizinkan wajib diisi minimal 1 lokasi absen.');
    } else if (data.locations.length === 0) {
      errors.push(
        'Master Lokasi masih kosong. Tambahkan lokasi di menu Master Lokasi terlebih dahulu.'
      );
    } else {
      const tokens = splitListTokens(locRaw);
      const missingLocs: string[] = [];
      tokens.forEach((token) => {
        const match = data.locations.find(
          (l) =>
            l.nama_lokasi.toLowerCase() === token.toLowerCase() ||
            l.id.toLowerCase() === token.toLowerCase()
        );
        if (!match) {
          missingLocs.push(token);
        } else if (!locationIds.includes(match.id)) {
          locationIds.push(match.id);
          locationNames.push(match.nama_lokasi);
        }
      });
      if (missingLocs.length > 0) {
        errors.push(
          `Lokasi tidak ditemukan di Master Lokasi: ${missingLocs.join(', ')}.`
        );
      }
    }

    // Group GPS (opsional)
    const trackingGroupIds: string[] = [];
    const trackingGroupNames: string[] = [];
    if (groupRaw) {
      const tokens = splitListTokens(groupRaw);
      const missingGroups: string[] = [];
      tokens.forEach((token) => {
        const match = data.trackingGroups.find(
          (g) =>
            g.nama_group.toLowerCase() === token.toLowerCase() ||
            g.id.toLowerCase() === token.toLowerCase()
        );
        if (!match) {
          missingGroups.push(token);
        } else if (!trackingGroupIds.includes(match.id)) {
          trackingGroupIds.push(match.id);
          trackingGroupNames.push(match.nama_group);
        }
      });
      if (missingGroups.length > 0) {
        warnings.push(
          `Group GPS tidak ditemukan (dilewati): ${missingGroups.join(', ')}.`
        );
      }
    }

    // Optional field warnings
    if (!noHp) {
      warnings.push('no_hp kosong (opsional).');
    }

    // Status aktif (opsional, default aktif)
    let accountStatus: AccountStatus = 'Aktif';
    if (!statusRaw) {
      accountStatus = 'Aktif';
    } else if (['aktif', 'active', 'ya', '1', 'true'].includes(statusRaw)) {
      accountStatus = 'Aktif';
    } else if (['nonaktif', 'inactive', 'tidak', '0', 'false'].includes(statusRaw)) {
      accountStatus = 'Nonaktif';
    } else {
      warnings.push(
        `Nilai status_aktif "${raw.status_aktif}" tidak dikenali, disetel ke Aktif.`
      );
      accountStatus = 'Aktif';
    }

    // Self-manager check
    if (atasanNik && nik && atasanNik === nik) {
      errors.push('atasan_nik tidak boleh menunjuk ke NIK karyawan itu sendiri.');
    }

    return {
      rowNumber,
      raw,
      errors,
      warnings,
      nik,
      email,
      atasanNik,
      existingEmp,
      operation: existingEmp
        ? options.allowUpdateExisting
          ? 'update'
          : 'skip'
        : 'insert',
      baseRole: matchedRole?.baseRole || 'employee',
      isAdminEvent: matchedRole?.isAdminEvent || false,
      levelId: matchedLevel?.id || '',
      levelName: matchedLevel?.nama_level || '',
      locationIds,
      locationNames,
      workType,
      schedule: resolvedSchedule,
      allowedShiftIds,
      scheduleLabel,
      trackingGroupIds,
      trackingGroupNames,
      accountStatus,
    };
  });

  // Pass 2: Verify atasan_nik against existing employees + valid NIKs in same batch
  const batchValidNikMap = new Map<string, string>();
  drafts.forEach((d) => {
    if (d.nik && d.errors.length === 0) {
      batchValidNikMap.set(d.nik, d.raw.nama_lengkap.trim());
    }
  });

  const validatedRows: ValidatedBulkRow[] = drafts.map((d) => {
    let managerName: string | undefined;
    if (d.atasanNik && d.atasanNik !== d.nik) {
      const existingMgr = existingByNik.get(d.atasanNik);
      const batchMgrName = batchValidNikMap.get(d.atasanNik);
      if (existingMgr) {
        managerName = existingMgr.nama;
      } else if (batchMgrName) {
        managerName = batchMgrName;
      } else {
        d.errors.push(
          `atasan_nik "${d.atasanNik}" tidak ditemukan di data karyawan maupun baris valid dalam file.`
        );
      }
    }

    const status: ValidationRowStatus =
      d.errors.length > 0
        ? 'error'
        : d.warnings.length > 0
          ? 'warning'
          : 'valid';

    if (status === 'error') {
      return {
        rowNumber: d.rowNumber,
        raw: d.raw,
        status,
        errors: d.errors,
        warnings: d.warnings,
        operation: 'skip',
      };
    }

    const cleanPassword =
      d.raw.password_awal?.trim() ||
      (d.operation === 'update'
        ? d.existingEmp?.password || ''
        : options.defaultPassword.trim() || 'Hadirku123');

    const roleLabelFallback =
      d.baseRole === 'manager'
        ? 'Manager'
        : d.baseRole === 'gps_admin'
          ? 'Admin GPS'
          : d.baseRole === 'admin_event'
            ? 'Admin Event'
            : d.baseRole === 'admin'
              ? 'Super Admin'
              : d.levelName;

    const existingGroupIds = d.existingEmp?.monitored_group_ids || [];
    const nextMonitoredGroupIds =
      d.baseRole === 'gps_admin'
        ? Array.from(new Set([...existingGroupIds, ...d.trackingGroupIds]))
        : existingGroupIds;

    const employee: Employee = {
      id_karyawan: d.nik,
      nama: d.raw.nama_lengkap.trim(),
      jabatan: d.raw.jabatan?.trim() || d.existingEmp?.jabatan || roleLabelFallback,
      departemen:
        d.raw.departemen?.trim() ||
        d.existingEmp?.departemen ||
        (d.baseRole === 'admin' ? 'Manajemen' : 'Operasional'),
      level_id: d.levelId,
      manager_id: d.atasanNik || undefined,
      allowed_location_ids: d.locationIds,
      is_admin_event:
        d.isAdminEvent || Boolean(d.existingEmp?.is_admin_event && d.baseRole !== 'gps_admin'),
      base_role: d.baseRole,
      email: d.email,
      no_hp: d.raw.no_hp.trim() || undefined,
      password: cleanPassword,
      status_akun: d.accountStatus,
      is_gps_tracked:
        d.baseRole === 'gps_admin'
          ? false
          : d.trackingGroupIds.length > 0 || Boolean(d.existingEmp?.is_gps_tracked),
      monitored_group_ids: nextMonitoredGroupIds,
      work_type: d.workType,
      allowed_shift_ids: d.workType === 'shift' ? d.allowedShiftIds : [],
      profile_mode: 'regular',
      avatar_url: d.existingEmp?.avatar_url,
    };

    const schedule: EmployeeSchedule = {
      ...(d.schedule || {
        employee_id: d.nik,
        nama_pola: 'Reguler Kantor (08:00-17:00)',
        tipe: 'harian',
        jam_masuk_default: '08:00',
        jam_pulang_default: '17:00',
        per_hari: createStandardDaySchedule('08:00', '17:00', false),
      }),
      employee_id: d.nik,
    };

    return {
      rowNumber: d.rowNumber,
      raw: d.raw,
      status,
      errors: d.errors,
      warnings: d.warnings,
      operation: d.operation,
      resolved: {
        employee,
        schedule,
        trackingGroupIds: d.trackingGroupIds,
        levelName: d.levelName,
        locationNames: d.locationNames,
        scheduleLabel: d.scheduleLabel,
        trackingGroupNames: d.trackingGroupNames,
        managerName,
      },
    };
  });

  const validCount = validatedRows.filter((r) => r.status === 'valid').length;
  const warningCount = validatedRows.filter((r) => r.status === 'warning').length;
  const errorCount = validatedRows.filter((r) => r.status === 'error').length;
  const insertCount = validatedRows.filter(
    (r) => r.status !== 'error' && r.operation === 'insert'
  ).length;
  const updateCount = validatedRows.filter(
    (r) => r.status !== 'error' && r.operation === 'update'
  ).length;

  return {
    totalRows: validatedRows.length,
    validCount,
    warningCount,
    readyCount: validCount + warningCount,
    errorCount,
    insertCount,
    updateCount,
    rows: validatedRows,
  };
}

export interface BulkImportOutcome {
  inserted: number;
  updated: number;
  failed: number;
  rowResults: Record<
    number,
    {
      outcome: 'Berhasil Ditambahkan' | 'Diperbarui' | 'Gagal';
      note: string;
    }
  >;
}

export function downloadImportResultCSV(
  rows: ValidatedBulkRow[],
  outcome: BulkImportOutcome
): void {
  const headers = [
    'baris',
    'status_impor',
    'keterangan_atau_alasan',
    ...BULK_IMPORT_COLUMNS.map((c) => c.label),
  ];

  const csvRows = rows.map((row) => {
    const res = outcome.rowResults[row.rowNumber];
    const statusLabel =
      res?.outcome || (row.status === 'error' ? 'Gagal' : 'Dilewati');
    const note =
      res?.note ||
      [...row.errors, ...row.warnings].join(' | ') ||
      'Valid';

    return [
      row.rowNumber,
      sanitizeCsvCell(statusLabel),
      sanitizeCsvCell(note),
      ...BULK_IMPORT_COLUMNS.map((c) => sanitizeCsvCell(row.raw[c.key] || '')),
    ];
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  exportToCSV(`laporan-hasil-import-karyawan-${dateStamp}.csv`, headers, csvRows);
}
