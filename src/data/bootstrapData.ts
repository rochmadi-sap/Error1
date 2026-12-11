import {
  EmployeeLevel,
  LocationPoint,
  ShiftDefinition,
  TrackingGroup,
} from '../types/attendance';
import { DEFAULT_TRACKING_SCHEDULE_WINDOW } from '../utils/attendanceUtils';

export const DEFAULT_MASTER_ADMIN_ID = 'ADM-001';
export const DEFAULT_MASTER_ADMIN_USERNAME = 'admin';
export const DEFAULT_MASTER_ADMIN_PASSWORD = 'admin@123';
export const DEFAULT_MASTER_ADMIN_NAME = 'Master Admin HadirKu';
export const DEFAULT_MASTER_ADMIN_TITLE = 'Master Admin / Administrator Sistem';
export const DEFAULT_MASTER_ADMIN_EMAIL = 'admin@hadirku.local';

export const BOOTSTRAP_SHIFTS: ShiftDefinition[] = [
  {
    id: 'SHIFT-1-PAGI',
    nama_shift: 'Shift 1 (Pagi)',
    jam_masuk: '07:00',
    jam_keluar: '15:00',
    lintas_hari: false,
    keterangan: 'Pola shift pagi operasional reguler',
  },
  {
    id: 'SHIFT-2-SIANG',
    nama_shift: 'Shift 2 (Siang/Sore)',
    jam_masuk: '15:00',
    jam_keluar: '23:00',
    lintas_hari: false,
    keterangan: 'Pola shift siang hingga sore/malam',
  },
  {
    id: 'SHIFT-3-MALAM',
    nama_shift: 'Shift 3 (Malam)',
    jam_masuk: '23:00',
    jam_keluar: '07:00',
    lintas_hari: true,
    keterangan: 'Pola shift malam lintas hari (+1 hari)',
  },
];

export const BOOTSTRAP_LEVELS: EmployeeLevel[] = [
  {
    id: 'LVL-1-OPERASIONAL',
    nama_level: 'Level 1 - Operasional / Lapangan',
    toleransi_menit: 5,
  },
  {
    id: 'LVL-2-STAF-REGULER',
    nama_level: 'Level 2 - Staf / Reguler',
    toleransi_menit: 15,
  },
];

export const BOOTSTRAP_LOCATIONS: LocationPoint[] = [
  {
    id: 'LOC-KANTOR-UTAMA',
    nama_lokasi: 'Kantor Utama',
    alamat: 'Alamat Kantor Utama Perusahaan (Sesuaikan titik koordinat di peta)',
    latitude: -6.208763,
    longitude: 106.845599,
    radius_meter: 150,
  },
];

export const BOOTSTRAP_TRACKING_GROUPS: TrackingGroup[] = [
  {
    id: 'GRP-OPERASIONAL-DASAR',
    nama_group: 'Tim Operasional Lapangan',
    deskripsi:
      'Group pemantauan GPS dasar untuk tim operasional (siap diisi anggota atau ditugaskan ke Admin GPS).',
    tipe_konteks: 'attendance',
    member_ids: [],
    schedule_windows: [DEFAULT_TRACKING_SCHEDULE_WINDOW],
  },
];

export const DEFAULT_DAILY_SCHEDULE_SUMMARY = {
  nama_pola: 'Jam Kerja Reguler Kantor',
  jam_masuk: '08:00',
  jam_pulang: '17:00',
  hari_aktif: 'Senin – Jumat (Sabtu & Minggu Libur)',
};
