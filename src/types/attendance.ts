export type RoleType =
  | 'admin'
  | 'admin_event'
  | 'manager'
  | 'employee'
  | 'gps_admin';

export interface EmployeeLevel {
  id: string;
  nama_level: string;
  toleransi_menit: number;
}

export interface LocationPoint {
  id: string;
  nama_lokasi: string;
  alamat: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
}

export type DayKey =
  | 'senin'
  | 'selasa'
  | 'rabu'
  | 'kamis'
  | 'jumat'
  | 'sabtu'
  | 'minggu';

export type ProfileMode = 'regular';

export type AttendanceStatusSummary =
  | 'Hadir'
  | 'Terlambat'
  | 'Izin'
  | 'Sakit'
  | 'Dinas Luar';

export interface DaySchedule {
  aktif: boolean;
  jam_masuk: string;
  jam_pulang: string;
}

export type WorkType = 'daily' | 'shift';

export interface ShiftDefinition {
  id: string;
  nama_shift: string;
  jam_masuk: string; // HH:mm
  jam_keluar: string; // HH:mm
  lintas_hari: boolean;
  keterangan?: string;
}

export interface EmployeeSchedule {
  employee_id: string;
  nama_pola: string;
  tipe: 'harian' | 'shift';
  jam_masuk_default: string;
  jam_pulang_default: string;
  per_hari: Record<DayKey, DaySchedule>;
}

export type AccountStatus = 'Aktif' | 'Nonaktif';

export interface Employee {
  id_karyawan: string;
  uid?: string;
  nama: string;
  jabatan: string;
  departemen: string;
  level_id: string;
  manager_id?: string;
  allowed_location_ids: string[];
  is_admin_event: boolean;
  base_role: RoleType;
  email: string;
  no_hp?: string;
  password: string;
  status_akun: AccountStatus;
  is_gps_tracked: boolean;
  monitored_group_ids: string[];
  work_type: WorkType;
  allowed_shift_ids?: string[];
  profile_mode?: ProfileMode;
  avatar_url?: string;
}

export interface AdminUser {
  id: string;
  uid?: string;
  username: string;
  nama: string;
  jabatan: string;
  email: string;
  password: string;
  status_akun: AccountStatus;
  role: 'admin' | 'gps_admin';
  monitored_group_ids: string[];
}

export type RadiusStatus = 'Dalam Radius' | 'Di Luar Radius';

export type TimeStatus =
  | 'Tepat Waktu'
  | 'Terlambat (Dalam Toleransi)'
  | 'Terlambat (Melewati Toleransi)';

export interface RegularAttendanceRecord {
  id: string;
  employee_id: string;
  tanggal: string; // YYYY-MM-DD
  profile_mode?: ProfileMode;
  attendance_status?: AttendanceStatusSummary;
  work_type?: WorkType;
  shift_id?: string;
  nama_shift?: string;
  jam_masuk_jadwal?: string; // HH:mm
  jam_pulang_jadwal?: string; // HH:mm
  lintas_hari?: boolean;
  is_dinas_luar?: boolean;
  dinas_luar_note?: string;
  dinas_luar_location_label?: string;
  dinas_luar_verified?: boolean;
  dinas_luar_verified_by?: string;
  dinas_luar_verified_at?: string;
  leave_note?: string;
  check_in_time?: string; // HH:mm:ss
  check_in_iso?: string;
  check_in_photo?: string;
  check_in_lat?: number;
  check_in_lng?: number;
  check_in_location_name?: string;
  check_in_distance_m?: number;
  check_in_radius_status?: RadiusStatus;
  check_in_time_status?: TimeStatus;
  check_out_time?: string; // HH:mm:ss
  check_out_iso?: string;
  check_out_photo?: string;
  check_out_lat?: number;
  check_out_lng?: number;
  check_out_location_name?: string;
  check_out_distance_m?: number;
  check_out_radius_status?: RadiusStatus;
}

export type EventStatus = 'Aktif' | 'Selesai';

export type EventTimeStatus = 'Hadir Tepat Waktu' | 'Hadir Terlambat';

export interface CompanyEvent {
  id: string;
  nama_event: string;
  deskripsi: string;
  tanggal: string; // YYYY-MM-DD
  jam_mulai: string; // HH:mm
  jam_selesai: string; // HH:mm
  nama_lokasi_event: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  toleransi_menit: number;
  status_event: EventStatus;
  participant_ids: string[];
  created_by: string;
}

export interface EventAttendanceRecord {
  id: string;
  event_id: string;
  employee_id: string;
  tanggal: string; // YYYY-MM-DD
  check_in_time: string; // HH:mm:ss
  check_in_iso: string;
  photo: string;
  lat: number;
  lng: number;
  distance_m: number;
  radius_status: RadiusStatus;
  time_status: EventTimeStatus;
}

export type ReportCategory =
  | 'Kunjungan Pelanggan'
  | 'Penyelesaian Tugas'
  | 'Insiden / Kendala'
  | 'Lainnya';

export type ReportStatus = 'Belum Dibaca' | 'Sudah Ditinjau';

export type ReportResolutionStatus = 'Terbuka' | 'Sedang Diproses' | 'Selesai';

export interface FieldReportReply {
  id: string;
  report_id: string;
  sender_id: string;
  sender_name: string;
  sender_role_label: string;
  message: string;
  created_at: string; // YYYY-MM-DD HH:mm:ss
  created_iso: string;
  is_status_log?: boolean;
}

export interface FieldReport {
  id: string;
  employee_id: string;
  manager_id?: string;
  recipient_ids?: string[];
  kategori: ReportCategory;
  title: string;
  description: string;
  photo: string;
  photos?: string[];
  lat: number;
  lng: number;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:mm:ss
  created_iso: string;
  status: ReportStatus;
  resolution_status: ReportResolutionStatus;
  status_updated_by?: string;
  status_updated_at?: string;
  manager_note?: string;
  reviewed_at?: string;
  replies?: FieldReportReply[];
  read_by_ids?: string[];
}

export type TrackingGroupContext = 'attendance' | 'event';

export type OutOfScheduleRule = 'auto_pause' | 'allow_with_label';

export interface TrackingGroupScheduleWindow {
  mode: 'days' | 'specific_date';
  active_days: DayKey[];
  specific_date?: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  out_of_schedule_rule: OutOfScheduleRule;
}

export interface TrackingGroup {
  id: string;
  nama_group: string;
  deskripsi: string;
  tipe_konteks: TrackingGroupContext;
  event_id?: string;
  member_ids: string[];
  schedule_windows: TrackingGroupScheduleWindow[];
}

export type GpsTrackSource = 'attendance' | 'event';

export interface GpsTrackPoint {
  id: string;
  employee_id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:mm:ss
  timestamp: string; // ISO
  source: GpsTrackSource;
  event_id?: string;
  out_of_schedule?: boolean;
  schedule_label?: 'Sesuai Jadwal' | 'Di Luar Jadwal';
}

export interface GpsAdaptiveConfig {
  movingIntervalSec: number; // Default 60 detik
  stationaryIntervalSec: number; // Default 150 detik (rentang 120-180)
  distanceThresholdMeters: number; // Default 15 meter
}

export interface AttendanceStoreData {
  adminUsers: AdminUser[];
  levels: EmployeeLevel[];
  locations: LocationPoint[];
  shifts: ShiftDefinition[];
  employees: Employee[];
  schedules: EmployeeSchedule[];
  regularAttendances: RegularAttendanceRecord[];
  events: CompanyEvent[];
  eventAttendances: EventAttendanceRecord[];
  fieldReports: FieldReport[];
  trackingGroups: TrackingGroup[];
  gpsTracks: GpsTrackPoint[];
  gpsAdaptiveConfig?: GpsAdaptiveConfig;
}
