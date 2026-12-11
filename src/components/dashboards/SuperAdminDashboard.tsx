import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  KeyRound,
  Layers,
  MapPin,
  Navigation,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_DAILY_SCHEDULE_SUMMARY,
  DEFAULT_MASTER_ADMIN_PASSWORD,
  DEFAULT_MASTER_ADMIN_USERNAME,
} from '../../data/bootstrapData';
import { DEMO_PRESET_METAS, DemoPresetId } from '../../data/demoPresets';
import { useAttendance } from '../../context/AttendanceContext';
import {
  AccountStatus,
  AdminUser,
  DayKey,
  Employee,
  EmployeeLevel,
  EmployeeSchedule,
  FieldReport,
  LocationPoint,
  ReportCategory,
  ReportResolutionStatus,
  ReportStatus,
  RoleType,
  ShiftDefinition,
} from '../../types/attendance';
import {
  ALL_DAYS,
  createStandardDaySchedule,
  DAY_LABELS,
  deriveAttendanceStatus,
  evaluateCheckOutComparison,
  evaluateMonthlyAttendanceSummary,
  exportToCSV,
  formatDistanceMeters,
  formatRecordWorkPattern,
  formatTanggalID,
  getFieldReportPhotos,
  getTodayDateKey,
  isShiftCrossDay,
} from '../../utils/attendanceUtils';
import { FieldReportDetailModal } from '../FieldReportDetailModal';
import { FieldReportPhotoGallery } from '../FieldReportPhotoGallery';
import {
  getAttendanceStatusBadge,
  getRadiusStatusTone,
  getResolutionStatusBadge,
  getTimeStatusTone,
  StatusIndicator,
} from '../StatusText';
import { BulkImportEmployeesModal } from '../BulkImportEmployeesModal';
import { LocationMapPicker } from '../LocationMapPicker';
import { TrackingGroupManager } from '../TrackingGroupManager';
import { AdminEventDashboard } from './AdminEventDashboard';

export type AdminTab =
  | 'rekap_reguler'
  | 'rekap_event'
  | 'laporan_lapangan'
  | 'kelola_event'
  | 'group_tracking'
  | 'karyawan'
  | 'admin_users'
  | 'level'
  | 'lokasi'
  | 'shift'
  | 'jadwal';

const ADMIN_TABS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'rekap_reguler', label: 'Rekap Absensi Reguler', icon: Clock },
  { id: 'rekap_event', label: 'Rekap Event', icon: Calendar },
  { id: 'laporan_lapangan', label: 'Log Laporan Lapangan', icon: FileText },
  { id: 'kelola_event', label: 'Kelola Event', icon: ShieldCheck },
  { id: 'group_tracking', label: 'Group Tracking GPS', icon: Navigation },
  { id: 'karyawan', label: 'Data Karyawan', icon: Users },
  { id: 'admin_users', label: 'Akun Admin & GPS', icon: UserCog },
  { id: 'level', label: 'Level & Toleransi', icon: Layers },
  { id: 'lokasi', label: 'Master Lokasi', icon: MapPin },
  { id: 'shift', label: 'Master Shift', icon: Repeat },
  { id: 'jadwal', label: 'Jadwal Karyawan', icon: CalendarClock },
];

export const SuperAdminDashboard: React.FC = () => {
  const {
    data,
    currentAdmin,
    clearCompanyData,
    seedSpecialMasterData,
    ensureBootstrapAdminAndMasterData,
    resetDefaultAdminPassword,
    lastLoadedPreset,
    loadDemoPreset,
    resetToStandardBootstrap,
    addAdminUser,
    updateAdminUser,
    deleteAdminUser,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    addLevel,
    updateLevel,
    deleteLevel,
    addLocation,
    updateLocation,
    deleteLocation,
    addShift,
    updateShift,
    deleteShift,
    updateSchedule,
    updateFieldReportResolutionStatus,
    verifyDinasLuar,
    setPhotoPreview,
    showToast,
  } = useAttendance();

  const [activeTab, setActiveTab] = useState<AdminTab>('rekap_reguler');

  // Filter Rekap Reguler & Bulanan
  const [regViewMode, setRegViewMode] = useState<'daily' | 'monthly'>('daily');
  const [regDateFilter, setRegDateFilter] = useState<string>('');
  const [regMonthFilter, setRegMonthFilter] = useState<string>(
    getTodayDateKey().slice(0, 7)
  );
  const [regNameFilter, setRegNameFilter] = useState<string>('');
  const [regDeptFilter, setRegDeptFilter] = useState<string>('Semua');
  const [regRoleFilter, setRegRoleFilter] = useState<string>('Semua');
  const [regStatusFilter, setRegStatusFilter] = useState<string>('Semua');

  // Filter Rekap Event
  const [evFilterId, setEvFilterId] = useState<string>('Semua');
  const [evDateFilter, setEvDateFilter] = useState<string>('');
  const [evNameFilter, setEvNameFilter] = useState<string>('');
  const [evStatusFilter, setEvStatusFilter] = useState<string>('Semua');

  // Filter Log Laporan Lapangan
  const [repDateFilter, setRepDateFilter] = useState<string>('');
  const [repSearchFilter, setRepSearchFilter] = useState<string>('');
  const [repDeptFilter, setRepDeptFilter] = useState<string>('Semua');
  const [repCatFilter, setRepCatFilter] = useState<'Semua' | ReportCategory>(
    'Semua'
  );
  const [repStatusFilter, setRepStatusFilter] = useState<
    'Semua' | ReportStatus
  >('Semua');
  const [repResolutionFilter, setRepResolutionFilter] = useState<
    'Semua' | ReportResolutionStatus
  >('Semua');
  const [selectedFieldReport, setSelectedFieldReport] =
    useState<FieldReport | null>(null);

  // Modal Employee CRUD & Bulk Import
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empEditMode, setEmpEditMode] = useState(false);
  const [empForm, setEmpForm] = useState<Employee>({
    id_karyawan: '',
    nama: '',
    jabatan: '',
    departemen: '',
    level_id: data.levels[0]?.id || '',
    manager_id: '',
    allowed_location_ids: [],
    is_admin_event: false,
    base_role: 'employee',
    email: '',
    no_hp: '',
    password: '',
    status_akun: 'Aktif',
    is_gps_tracked: false,
    monitored_group_ids: [],
    work_type: 'daily',
    allowed_shift_ids: [],
    profile_mode: 'regular',
  });

  // Modal Admin User CRUD (Terpisah dari Karyawan)
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [adminForm, setAdminForm] = useState<Omit<AdminUser, 'id'>>({
    username: '',
    nama: '',
    jabatan: 'Administrator Sistem',
    email: '',
    password: '',
    status_akun: 'Aktif',
    role: 'admin',
    monitored_group_ids: [],
  });

  // Modal Ubah Password Terpisah
  const [passwordTarget, setPasswordTarget] = useState<
    | { type: 'employee'; record: Employee }
    | { type: 'admin'; record: AdminUser }
    | null
  >(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');

  // Modal Konfirmasi Ganda Pembersihan Data (Khusus Master Admin)
  const [resetFlow, setResetFlow] = useState<{
    mode: 'operational_only' | 'factory_reset';
    step: 1 | 2;
  } | null>(null);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [bootstrapBusy, setBootstrapBusy] = useState<
    'seed_master' | 'ensure_bootstrap' | 'reset_default_pass' | null
  >(null);
  const [presetBusy, setPresetBusy] = useState<
    DemoPresetId | 'reset_standard' | null
  >(null);
  const [confirmDefaultPassModal, setConfirmDefaultPassModal] = useState(false);

  // Modal Level CRUD
  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [editingLevel, setEditingLevel] = useState<EmployeeLevel | null>(null);
  const [levelName, setLevelName] = useState('');
  const [levelTolerance, setLevelTolerance] = useState('15');

  // Modal Location CRUD
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<LocationPoint | null>(null);
  const [locForm, setLocForm] = useState({
    nama_lokasi: '',
    alamat: '',
    latitude: '',
    longitude: '',
    radius_meter: '150',
  });
  const [assignNewLocToAll, setAssignNewLocToAll] = useState(false);

  // Modal Master Shift CRUD
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftDefinition | null>(
    null
  );
  const [shiftForm, setShiftForm] = useState({
    nama_shift: '',
    jam_masuk: '07:00',
    jam_keluar: '15:00',
    keterangan: '',
  });

  // Modal Jadwal CRUD
  const [scheduleModalEmpId, setScheduleModalEmpId] = useState<string | null>(
    null
  );
  const [draftSchedule, setDraftSchedule] = useState<EmployeeSchedule | null>(
    null
  );
  const [draftAllowedShiftIds, setDraftAllowedShiftIds] = useState<string[]>(
    []
  );

  const departments = Array.from(
    new Set(data.employees.map((e) => e.departemen))
  );
  const roleGroupOptions = Array.from(
    new Set(data.employees.map((e) => e.jabatan))
  );
  const managers = data.employees.filter((e) => e.base_role === 'manager');

  // Filtered Regular Attendance
  const filteredRegular = data.regularAttendances
    .filter((rec) => {
      const emp = data.employees.find((e) => e.id_karyawan === rec.employee_id);
      if (!emp) return false;
      if (regDateFilter && rec.tanggal !== regDateFilter) return false;
      if (
        regNameFilter &&
        !emp.nama.toLowerCase().includes(regNameFilter.toLowerCase().trim()) &&
        !emp.id_karyawan
          .toLowerCase()
          .includes(regNameFilter.toLowerCase().trim())
      ) {
        return false;
      }
      if (regDeptFilter !== 'Semua' && emp.departemen !== regDeptFilter) {
        return false;
      }
      if (regRoleFilter !== 'Semua' && emp.jabatan !== regRoleFilter) {
        return false;
      }
      if (regStatusFilter !== 'Semua') {
        const derived = deriveAttendanceStatus(rec);
        if (regStatusFilter === 'Di Luar Radius') {
          if (rec.check_in_radius_status !== 'Di Luar Radius') return false;
        } else if (
          regStatusFilter === 'Hadir' ||
          regStatusFilter === 'Terlambat' ||
          regStatusFilter === 'Izin' ||
          regStatusFilter === 'Sakit' ||
          regStatusFilter === 'Dinas Luar'
        ) {
          if (derived !== regStatusFilter) return false;
        } else if (rec.check_in_time_status !== regStatusFilter) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const monthlyAdminEmployees = data.employees.filter((emp) => {
    if (regDeptFilter !== 'Semua' && emp.departemen !== regDeptFilter) {
      return false;
    }
    if (regRoleFilter !== 'Semua' && emp.jabatan !== regRoleFilter) {
      return false;
    }
    if (
      regNameFilter &&
      !emp.nama.toLowerCase().includes(regNameFilter.toLowerCase().trim()) &&
      !emp.id_karyawan
        .toLowerCase()
        .includes(regNameFilter.toLowerCase().trim())
    ) {
      return false;
    }
    return true;
  });

  const monthlyAdminRows = evaluateMonthlyAttendanceSummary(
    monthlyAdminEmployees,
    data.regularAttendances,
    regMonthFilter
  );

  // Filtered Event Attendance
  const filteredEventLogs = data.eventAttendances
    .filter((ea) => {
      const emp = data.employees.find((e) => e.id_karyawan === ea.employee_id);
      if (!emp) return false;
      if (evFilterId !== 'Semua' && ea.event_id !== evFilterId) return false;
      if (evDateFilter && ea.tanggal !== evDateFilter) return false;
      if (
        evNameFilter &&
        !emp.nama.toLowerCase().includes(evNameFilter.toLowerCase().trim())
      ) {
        return false;
      }
      if (evStatusFilter !== 'Semua') {
        if (evStatusFilter === 'Di Luar Radius') {
          if (ea.radius_status !== 'Di Luar Radius') return false;
        } else if (ea.time_status !== evStatusFilter) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.check_in_iso.localeCompare(a.check_in_iso));

  const handleExportRegularCSV = () => {
    exportToCSV(
      `rekap-absensi-reguler-${regDateFilter || 'semua'}.csv`,
      [
        'Tanggal',
        'ID Karyawan',
        'Nama',
        'Departemen',
        'Jabatan',
        'Pola Kerja / Shift',
        'Jam Jadwal',
        'Catatan Tugas / Keterangan',
        'Status Kehadiran',
        'Jam Masuk',
        'Status Waktu Masuk',
        'Lokasi Masuk',
        'Jarak Masuk (m)',
        'Status Radius Masuk',
        'Verifikasi Dinas Luar',
        'Jam Pulang',
        'Perbandingan Jam Pulang',
        'Lokasi Pulang',
      ],
      filteredRegular.map((rec) => {
        const emp = data.employees.find(
          (e) => e.id_karyawan === rec.employee_id
        );
        const sched = data.schedules.find(
          (s) => s.employee_id === rec.employee_id
        );
        const pattern = formatRecordWorkPattern(rec, emp, sched);
        const derived = deriveAttendanceStatus(rec);
        const outComp =
          rec.check_out_time && rec.jam_pulang_jadwal
            ? evaluateCheckOutComparison(
                rec.check_out_time,
                rec.jam_pulang_jadwal
              ).statusLabel
            : '-';
        const noteText = [rec.dinas_luar_note, rec.leave_note]
          .filter(Boolean)
          .join(' | ');
        return [
          rec.tanggal,
          rec.employee_id,
          emp?.nama || '-',
          emp?.departemen || '-',
          emp?.jabatan || '-',
          pattern.modeLabel === 'Shift' ? pattern.primaryText : 'Harian',
          pattern.hoursRange,
          noteText || '-',
          derived,
          rec.check_in_time || '-',
          rec.check_in_time_status || '-',
          rec.dinas_luar_location_label || rec.check_in_location_name || '-',
          rec.check_in_distance_m ?? '-',
          rec.check_in_radius_status || '-',
          rec.is_dinas_luar
            ? rec.dinas_luar_verified
              ? `Terverifikasi (${rec.dinas_luar_verified_by || '-'})`
              : 'Menunggu Verifikasi'
            : '-',
          rec.check_out_time || '-',
          outComp,
          rec.check_out_location_name || '-',
        ];
      })
    );
  };

  const handleExportMonthlyRegularCSV = () => {
    exportToCSV(
      `rekap-bulanan-kehadiran-${regMonthFilter}.csv`,
      [
        'ID',
        'Nama',
        'Departemen',
        'Jabatan',
        'Hadir',
        'Terlambat',
        'Izin',
        'Sakit',
        'Dinas Luar',
        'Dinas Luar Terverifikasi',
        'Total Tercatat',
        'Persentase Kehadiran (%)',
      ],
      monthlyAdminRows.map((row) => [
        row.employee.id_karyawan,
        row.employee.nama,
        row.employee.departemen,
        row.employee.jabatan,
        row.hadir,
        row.terlambat,
        row.izin,
        row.sakit,
        row.dinasLuar,
        row.dinasLuarVerified,
        row.totalTercatat,
        `${row.hadirPersen}%`,
      ])
    );
  };

  const handleExportEventLogsCSV = () => {
    exportToCSV(
      `rekap-kehadiran-event-${evDateFilter || 'semua'}.csv`,
      [
        'Tanggal',
        'Event',
        'ID Karyawan',
        'Nama',
        'Departemen',
        'Jam Check-In',
        'Status Waktu',
        'Jarak (m)',
        'Status Radius',
      ],
      filteredEventLogs.map((ea) => {
        const emp = data.employees.find(
          (e) => e.id_karyawan === ea.employee_id
        );
        const ev = data.events.find((item) => item.id === ea.event_id);
        return [
          ea.tanggal,
          ev?.nama_event || ea.event_id,
          ea.employee_id,
          emp?.nama || '-',
          emp?.departemen || '-',
          ea.check_in_time,
          ea.time_status,
          ea.distance_m,
          ea.radius_status,
        ];
      })
    );
  };

  // Filtered Field Reports
  const resolutionReportCounts = {
    Terbuka: data.fieldReports.filter(
      (r) => (r.resolution_status || 'Terbuka') === 'Terbuka'
    ).length,
    'Sedang Diproses': data.fieldReports.filter(
      (r) => r.resolution_status === 'Sedang Diproses'
    ).length,
    Selesai: data.fieldReports.filter((r) => r.resolution_status === 'Selesai')
      .length,
  };

  const filteredFieldReports = data.fieldReports
    .filter((rep) => {
      const emp = data.employees.find((e) => e.id_karyawan === rep.employee_id);
      if (!emp) return false;
      if (repDateFilter && rep.tanggal !== repDateFilter) return false;
      if (repDeptFilter !== 'Semua' && emp.departemen !== repDeptFilter) {
        return false;
      }
      if (repCatFilter !== 'Semua' && rep.kategori !== repCatFilter) {
        return false;
      }
      if (repStatusFilter !== 'Semua' && rep.status !== repStatusFilter) {
        return false;
      }
      if (
        repResolutionFilter !== 'Semua' &&
        (rep.resolution_status || 'Terbuka') !== repResolutionFilter
      ) {
        return false;
      }
      if (
        repSearchFilter &&
        !emp.nama
          .toLowerCase()
          .includes(repSearchFilter.toLowerCase().trim()) &&
        !rep.title.toLowerCase().includes(repSearchFilter.toLowerCase().trim())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.created_iso.localeCompare(a.created_iso));

  const handleExportFieldReportsCSV = () => {
    exportToCSV(
      `log-laporan-lapangan-${repDateFilter || 'semua'}.csv`,
      [
        'Tanggal',
        'Waktu',
        'ID Karyawan',
        'Nama Karyawan',
        'Departemen',
        'Atasan',
        'Penerima Tambahan',
        'Kategori',
        'Judul Laporan',
        'Penjelasan',
        'Latitude',
        'Longitude',
        'Status Tinjauan',
        'Status Penyelesaian',
        'Diperbarui Oleh',
        'Waktu Pembaruan Status',
        'Jumlah Foto',
        'Jumlah Balasan',
        'Catatan Manager',
      ],
      filteredFieldReports.map((rep) => {
        const emp = data.employees.find(
          (e) => e.id_karyawan === rep.employee_id
        );
        const mgr = data.employees.find(
          (m) => m.id_karyawan === rep.manager_id
        );
        const extraNames = (rep.recipient_ids || [])
          .map((id) => data.employees.find((e) => e.id_karyawan === id)?.nama)
          .filter(Boolean)
          .join('; ');
        const replyCount =
          rep.replies && rep.replies.length > 0
            ? rep.replies.length
            : rep.manager_note
              ? 1
              : 0;
        const photoCount = getFieldReportPhotos(rep).length;
        return [
          rep.tanggal,
          rep.waktu,
          rep.employee_id,
          emp?.nama || '-',
          emp?.departemen || '-',
          mgr?.nama || '-',
          extraNames || '-',
          rep.kategori,
          rep.title,
          rep.description,
          rep.lat,
          rep.lng,
          rep.status,
          rep.resolution_status || 'Terbuka',
          rep.status_updated_by || '-',
          rep.status_updated_at || '-',
          photoCount,
          replyCount,
          rep.manager_note || '-',
        ];
      })
    );
  };

  // Admin User CRUD handlers (Terpisah dari Karyawan)
  const openAddAdminUser = () => {
    setEditingAdmin(null);
    setAdminForm({
      username: '',
      nama: '',
      jabatan: 'Admin GPS / Pemantau Group',
      email: '',
      password: '',
      status_akun: 'Aktif',
      role: 'gps_admin',
      monitored_group_ids: [],
    });
    setAdminModalOpen(true);
  };

  const openEditAdminUser = (adm: AdminUser) => {
    setEditingAdmin(adm);
    setAdminForm({
      username: adm.username,
      nama: adm.nama,
      jabatan: adm.jabatan,
      email: adm.email,
      password: '',
      status_akun: adm.status_akun || 'Aktif',
      role: adm.role === 'gps_admin' ? 'gps_admin' : 'admin',
      monitored_group_ids: Array.isArray(adm.monitored_group_ids)
        ? adm.monitored_group_ids
        : [],
    });
    setAdminModalOpen(true);
  };

  const handleSaveAdminUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = adminForm.username.trim().toLowerCase();
    const cleanEmail = adminForm.email.trim().toLowerCase();
    const cleanNama = adminForm.nama.trim();
    const cleanJabatan = adminForm.jabatan.trim();
    const cleanPassword = adminForm.password.trim();

    if (!cleanUsername || !cleanNama || !cleanEmail) {
      showToast('Username, nama, dan email akun wajib diisi.', 'error');
      return;
    }

    if (!editingAdmin && cleanPassword.length < 6) {
      showToast('Password akun baru wajib diisi minimal 6 karakter.', 'error');
      return;
    }

    if (editingAdmin && cleanPassword && cleanPassword.length < 6) {
      showToast('Password baru minimal 6 karakter.', 'error');
      return;
    }

    const dupUsername = data.adminUsers.some(
      (a) =>
        a.username.toLowerCase() === cleanUsername &&
        a.id !== editingAdmin?.id
    );
    if (dupUsername) {
      showToast('Username sudah digunakan. Pilih username lain.', 'error');
      return;
    }

    const dupEmail =
      data.adminUsers.some(
        (a) =>
          a.email.toLowerCase() === cleanEmail && a.id !== editingAdmin?.id
      ) ||
      data.employees.some((emp) => emp.email.toLowerCase() === cleanEmail);

    if (dupEmail) {
      showToast('Email sudah terdaftar pada akun lain.', 'error');
      return;
    }

    if (
      editingAdmin &&
      currentAdmin?.id === editingAdmin.id &&
      (adminForm.status_akun === 'Nonaktif' || adminForm.role !== editingAdmin.role)
    ) {
      showToast(
        'Tidak dapat menonaktifkan atau mengubah role akun admin yang sedang login.',
        'error'
      );
      return;
    }

    const finalPassword = cleanPassword || editingAdmin?.password || '';

    const payload: Omit<AdminUser, 'id'> = {
      username: cleanUsername,
      nama: cleanNama,
      jabatan:
        cleanJabatan ||
        (adminForm.role === 'gps_admin'
          ? 'Admin GPS / Pemantau Group'
          : 'Administrator Sistem'),
      email: adminForm.email.trim(),
      password: finalPassword,
      status_akun: adminForm.status_akun,
      role: adminForm.role,
      monitored_group_ids:
        adminForm.role === 'gps_admin'
          ? adminForm.monitored_group_ids
          : data.trackingGroups.map((g) => g.id),
    };

    if (editingAdmin) {
      updateAdminUser({ ...payload, id: editingAdmin.id });
    } else {
      addAdminUser(payload);
    }
    setAdminModalOpen(false);
  };

  // Employee CRUD handlers
  const openAddEmployee = () => {
    const maxNum = data.employees.reduce((max, emp) => {
      const match = emp.id_karyawan.match(/^EMP-(\d+)$/i);
      const num = match ? parseInt(match[1], 10) : 0;
      return num > max ? num : max;
    }, 0);
    const nextNum = Math.max(maxNum + 1, data.employees.length + 1);
    setEmpEditMode(false);
    setEmpForm({
      id_karyawan: `EMP-${String(nextNum).padStart(3, '0')}`,
      nama: '',
      jabatan: '',
      departemen: '',
      level_id: data.levels[0]?.id || '',
      manager_id: managers[0]?.id_karyawan || '',
      allowed_location_ids: data.locations[0] ? [data.locations[0].id] : [],
      is_admin_event: false,
      base_role: 'employee',
      email: '',
      no_hp: '',
      password: '',
      status_akun: 'Aktif',
      is_gps_tracked: false,
      monitored_group_ids: [],
      work_type: 'daily',
      allowed_shift_ids: [],
      profile_mode: 'regular',
    });
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    setEmpEditMode(true);
    setEmpForm({
      ...emp,
      manager_id: emp.manager_id || '',
      no_hp: emp.no_hp || '',
      password: '',
      status_akun: emp.status_akun || 'Aktif',
      is_gps_tracked: Boolean(emp.is_gps_tracked),
      monitored_group_ids: Array.isArray(emp.monitored_group_ids)
        ? emp.monitored_group_ids
        : [],
      work_type: emp.work_type === 'shift' ? 'shift' : 'daily',
      allowed_shift_ids: Array.isArray(emp.allowed_shift_ids)
        ? emp.allowed_shift_ids
        : [],
      profile_mode: 'regular',
    });
    setEmpModalOpen(true);
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPassword = empForm.password.trim();
    const existingEmployee = empEditMode
      ? data.employees.find(
          (item) => item.id_karyawan === empForm.id_karyawan.trim().toUpperCase()
        )
      : undefined;

    if (!empEditMode && cleanPassword.length < 6) {
      showToast('Password karyawan baru wajib diisi minimal 6 karakter.', 'error');
      return;
    }

    if (empEditMode && cleanPassword && cleanPassword.length < 6) {
      showToast('Password baru minimal 6 karakter.', 'error');
      return;
    }

    const finalPassword = cleanPassword || existingEmployee?.password || '';
    const cleaned: Employee = {
      ...empForm,
      id_karyawan: empForm.id_karyawan.trim().toUpperCase(),
      nama: empForm.nama.trim(),
      jabatan: empForm.jabatan.trim(),
      departemen: empForm.departemen.trim(),
      email: empForm.email.trim(),
      no_hp: empForm.no_hp?.trim() || undefined,
      password: finalPassword,
      status_akun: empForm.status_akun || 'Aktif',
      manager_id: empForm.manager_id ? empForm.manager_id : undefined,
      work_type: empForm.work_type === 'shift' ? 'shift' : 'daily',
      allowed_shift_ids:
        empForm.work_type === 'shift' ? empForm.allowed_shift_ids || [] : [],
      profile_mode: 'regular',
    };

    if (empEditMode) {
      updateEmployee(cleaned);
    } else {
      if (
        data.employees.some((item) => item.id_karyawan === cleaned.id_karyawan)
      ) {
        showToast('ID Karyawan sudah terdaftar. Gunakan ID lain.', 'error');
        return;
      }
      addEmployee(cleaned);
    }
    setEmpModalOpen(false);
  };

  const openPasswordModal = (
    target:
      | { type: 'employee'; record: Employee }
      | { type: 'admin'; record: AdminUser }
  ) => {
    setPasswordTarget(target);
    setNewPasswordInput('');
    setConfirmPasswordInput('');
  };

  const handleSaveCustomPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    const nextPass = newPasswordInput.trim();
    if (nextPass.length < 6) {
      showToast('Password baru minimal 6 karakter.', 'error');
      return;
    }
    if (nextPass !== confirmPasswordInput.trim()) {
      showToast('Konfirmasi password tidak cocok.', 'error');
      return;
    }
    if (passwordTarget.type === 'employee') {
      updateEmployee({
        ...passwordTarget.record,
        password: nextPass,
      });
      showToast(
        `Password untuk ${passwordTarget.record.nama} berhasil diperbarui.`,
        'success'
      );
    } else {
      updateAdminUser({
        ...passwordTarget.record,
        password: nextPass,
      });
      showToast(
        `Password admin ${passwordTarget.record.nama} berhasil diperbarui.`,
        'success'
      );
    }
    setPasswordTarget(null);
  };

  const handleConfirmCompanyReset = () => {
    if (!resetFlow) return;
    if (resetConfirmText.trim().toUpperCase() !== 'KONFIRMASI RESET') {
      showToast('Ketik KONFIRMASI RESET dengan benar untuk melanjutkan.', 'error');
      return;
    }
    const res = clearCompanyData(resetFlow.mode);
    if (res.ok) {
      setResetFlow(null);
      setResetConfirmText('');
    }
  };

  // Level CRUD handlers
  const openAddLevel = () => {
    setEditingLevel(null);
    setLevelName('');
    setLevelTolerance('15');
    setLevelModalOpen(true);
  };

  const openEditLevel = (lvl: EmployeeLevel) => {
    setEditingLevel(lvl);
    setLevelName(lvl.nama_level);
    setLevelTolerance(String(lvl.toleransi_menit));
    setLevelModalOpen(true);
  };

  const handleSaveLevel = (e: React.FormEvent) => {
    e.preventDefault();
    const tol = Math.max(0, parseInt(levelTolerance, 10) || 0);
    if (editingLevel) {
      updateLevel({
        ...editingLevel,
        nama_level: levelName.trim(),
        toleransi_menit: tol,
      });
    } else {
      addLevel({ nama_level: levelName.trim(), toleransi_menit: tol });
    }
    setLevelModalOpen(false);
  };

  // Location CRUD handlers
  const openAddLocation = () => {
    setEditingLoc(null);
    setLocForm({
      nama_lokasi: '',
      alamat: '',
      latitude: '',
      longitude: '',
      radius_meter: '150',
    });
    setAssignNewLocToAll(false);
    setLocModalOpen(true);
  };

  const openEditLocation = (loc: LocationPoint) => {
    setEditingLoc(loc);
    setLocForm({
      nama_lokasi: loc.nama_lokasi,
      alamat: loc.alamat,
      latitude: String(loc.latitude),
      longitude: String(loc.longitude),
      radius_meter: String(loc.radius_meter),
    });
    setAssignNewLocToAll(false);
    setLocModalOpen(true);
  };

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(locForm.latitude.trim().replace(',', '.'));
    const lng = parseFloat(locForm.longitude.trim().replace(',', '.'));
    const radius = Math.max(10, parseInt(locForm.radius_meter, 10) || 100);
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      showToast(
        'Latitude (-90 s/d 90) & Longitude (-180 s/d 180) harus berupa angka valid.',
        'error'
      );
      return;
    }

    if (editingLoc) {
      updateLocation({
        ...editingLoc,
        nama_lokasi: locForm.nama_lokasi.trim(),
        alamat: locForm.alamat.trim(),
        latitude: lat,
        longitude: lng,
        radius_meter: radius,
      });
    } else {
      addLocation(
        {
          nama_lokasi: locForm.nama_lokasi.trim(),
          alamat: locForm.alamat.trim(),
          latitude: lat,
          longitude: lng,
          radius_meter: radius,
        },
        assignNewLocToAll
      );
    }
    setLocModalOpen(false);
  };

  // Shift CRUD handlers
  const openAddShift = () => {
    setEditingShift(null);
    setShiftForm({
      nama_shift: '',
      jam_masuk: '07:00',
      jam_keluar: '15:00',
      keterangan: '',
    });
    setShiftModalOpen(true);
  };

  const openEditShift = (sh: ShiftDefinition) => {
    setEditingShift(sh);
    setShiftForm({
      nama_shift: sh.nama_shift,
      jam_masuk: sh.jam_masuk,
      jam_keluar: sh.jam_keluar,
      keterangan: sh.keterangan || '',
    });
    setShiftModalOpen(true);
  };

  const handleSaveShift = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = shiftForm.nama_shift.trim();
    if (!cleanName) {
      showToast('Nama shift wajib diisi.', 'error');
      return;
    }
    const crossDay = isShiftCrossDay(shiftForm.jam_masuk, shiftForm.jam_keluar);
    if (editingShift) {
      updateShift({
        ...editingShift,
        nama_shift: cleanName,
        jam_masuk: shiftForm.jam_masuk,
        jam_keluar: shiftForm.jam_keluar,
        lintas_hari: crossDay,
        keterangan: shiftForm.keterangan.trim() || undefined,
      });
    } else {
      addShift({
        nama_shift: cleanName,
        jam_masuk: shiftForm.jam_masuk,
        jam_keluar: shiftForm.jam_keluar,
        lintas_hari: crossDay,
        keterangan: shiftForm.keterangan.trim() || undefined,
      });
    }
    setShiftModalOpen(false);
  };

  // Schedule CRUD handlers
  const openEditSchedule = (empId: string) => {
    const emp = data.employees.find((e) => e.id_karyawan === empId);
    const existing = data.schedules.find((s) => s.employee_id === empId);
    setScheduleModalEmpId(empId);
    setDraftAllowedShiftIds(
      Array.isArray(emp?.allowed_shift_ids) ? emp.allowed_shift_ids : []
    );
    const inferredTipe: 'harian' | 'shift' =
      emp?.work_type === 'shift'
        ? 'shift'
        : existing?.tipe || 'harian';
    setDraftSchedule(
      existing
        ? { ...JSON.parse(JSON.stringify(existing)), tipe: inferredTipe }
        : {
            employee_id: empId,
            nama_pola:
              inferredTipe === 'shift'
                ? 'Pola Shift Operasional'
                : 'Jam Kerja Reguler Kantor',
            tipe: inferredTipe,
            jam_masuk_default: '08:00',
            jam_pulang_default: '17:00',
            per_hari: createStandardDaySchedule('08:00', '17:00', false),
          }
    );
  };

  const applyScheduleTemplate = (
    namaPola: string,
    tipe: 'harian' | 'shift',
    masuk: string,
    pulang: string,
    weekend: boolean
  ) => {
    if (!draftSchedule) return;
    setDraftSchedule({
      ...draftSchedule,
      nama_pola: namaPola,
      tipe,
      jam_masuk_default: masuk,
      jam_pulang_default: pulang,
      per_hari: createStandardDaySchedule(masuk, pulang, weekend),
    });
  };

  const copyDaySchedule = (
    sourceDay: DayKey,
    targetMode: 'weekdays' | 'all_active'
  ) => {
    if (!draftSchedule) return;
    const source = draftSchedule.per_hari[sourceDay];
    if (!source) return;
    const weekdayKeys: DayKey[] = ['senin', 'selasa', 'rabu', 'kamis', 'jumat'];
    const nextPerHari = { ...draftSchedule.per_hari };
    ALL_DAYS.forEach((d) => {
      if (targetMode === 'weekdays') {
        if (weekdayKeys.includes(d)) {
          nextPerHari[d] = { ...source };
        }
      } else if (nextPerHari[d]?.aktif) {
        nextPerHari[d] = { ...source, aktif: true };
      }
    });
    setDraftSchedule({
      ...draftSchedule,
      per_hari: nextPerHari,
    });
    showToast(
      targetMode === 'weekdays'
        ? `Jadwal ${DAY_LABELS[sourceDay]} disalin ke Senin–Jumat.`
        : `Jadwal ${DAY_LABELS[sourceDay]} disalin ke seluruh hari aktif.`,
      'info'
    );
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftSchedule) return;
    updateSchedule(
      draftSchedule,
      draftSchedule.tipe === 'shift' ? draftAllowedShiftIds : []
    );
    setScheduleModalEmpId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigasi Desktop + Horizontal Tabs Mobile */}
        <aside className="lg:w-64 shrink-0 space-y-4">
          <nav
            aria-label="Navigasi Super Admin"
            className="bg-white border border-slate-200 rounded-xl p-2 flex lg:flex-col gap-1 overflow-x-auto"
          >
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 text-left ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 space-y-6">
        {/* Panduan Pengaturan Awal Perusahaan (Onboarding Checklist) */}
        {!onboardingDismissed &&
          (data.locations.length === 0 ||
            data.levels.length === 0 ||
            data.employees.length === 0) && (
            <section className="bg-white border border-blue-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Panduan Awal Operasional Perusahaan</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    Lengkapi Data Master Sebelum Karyawan Mulai Presensi
                  </h2>
                  <p className="text-xs text-slate-600">
                    Ikuti langkah di bawah ini secara berurutan agar validasi radius GPS, batas toleransi, jadwal kerja, dan akun karyawan siap digunakan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {currentAdmin?.role === 'admin' && (
                    <>
                      <button
                        type="button"
                        disabled={bootstrapBusy !== null || presetBusy !== null}
                        onClick={async () => {
                          setPresetBusy('ten_per_model');
                          try {
                            await loadDemoPreset('ten_per_model');
                          } finally {
                            setPresetBusy(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {presetBusy === 'ten_per_model'
                            ? 'Memuat 10/Model...'
                            : 'Muat 10 Karyawan per Model Data'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={bootstrapBusy !== null || presetBusy !== null}
                        onClick={async () => {
                          setPresetBusy('perusahaan_proyek');
                          try {
                            await loadDemoPreset('perusahaan_proyek');
                          } finally {
                            setPresetBusy(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>
                          {presetBusy === 'perusahaan_proyek'
                            ? 'Memuat Proyek...'
                            : 'Muat Sample: Perusahaan Proyek'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={bootstrapBusy !== null || presetBusy !== null}
                        onClick={async () => {
                          setBootstrapBusy('seed_master');
                          try {
                            await seedSpecialMasterData();
                          } finally {
                            setBootstrapBusy(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {bootstrapBusy === 'seed_master'
                            ? 'Mengisi...'
                            : 'Isi Data Master Awal (3 Shift, 2 Level, 1 Lokasi)'}
                        </span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setOnboardingDismissed(true)}
                    className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap"
                  >
                    Sembunyikan
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {[
                  {
                    title: '1. Master Lokasi & Radius',
                    desc: 'Tentukan koordinat GPS kantor/site dan radius presensi.',
                    done: data.locations.length > 0,
                    tab: 'lokasi' as AdminTab,
                    cta: 'Tambah Lokasi',
                  },
                  {
                    title: '2. Level & Toleransi',
                    desc: 'Atur batas toleransi keterlambatan per level jabatan.',
                    done: data.levels.length > 0,
                    tab: 'level' as AdminTab,
                    cta: 'Atur Level',
                  },
                  {
                    title: '3. Data Karyawan & Akun',
                    desc: 'Daftarkan karyawan, atasan, lokasi diizinkan, dan password.',
                    done: data.employees.length > 0,
                    tab: 'karyawan' as AdminTab,
                    cta: 'Tambah Karyawan',
                  },
                  {
                    title: '4. Shift, Group GPS & Event',
                    desc: 'Opsional: buat shift kerja, group tracking, atau agenda event.',
                    done:
                      data.shifts.length > 0 ||
                      data.trackingGroups.length > 0 ||
                      data.events.length > 0,
                    tab: 'group_tracking' as AdminTab,
                    cta: 'Kelola Tracking',
                  },
                ].map((step) => (
                  <div
                    key={step.tab}
                    className={`p-3.5 rounded-lg border flex flex-col justify-between gap-3 ${
                      step.done
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {step.title}
                        </span>
                        {step.done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <span className="text-[11px] font-medium text-amber-700">
                            Belum
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab(step.tab)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border text-center transition-colors ${
                        activeTab === step.tab
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {step.done ? 'Kelola Menu →' : `${step.cta} →`}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

        {/* TAB 1: REKAP ABSENSI REGULER */}
        {activeTab === 'rekap_reguler' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Rekap Absensi Reguler
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Seluruh catatan check-in, check-out, izin/sakit, dan dinas luar beserta validasi radius, toleransi, serta rekap bulanan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setRegViewMode('daily')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      regViewMode === 'daily'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Log Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegViewMode('monthly')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      regViewMode === 'monthly'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rekap Bulanan
                  </button>
                </div>
                <button
                  type="button"
                  onClick={
                    regViewMode === 'daily'
                      ? handleExportRegularCSV
                      : handleExportMonthlyRegularCSV
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {regViewMode === 'monthly'
                      ? 'Export CSV / Excel'
                      : 'Export CSV'}
                  </span>
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {regViewMode === 'daily' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={regDateFilter}
                    onChange={(e) => setRegDateFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Bulan Rekap
                  </label>
                  <input
                    type="month"
                    value={regMonthFilter}
                    onChange={(e) => setRegMonthFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Cari Karyawan
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={regNameFilter}
                    onChange={(e) => setRegNameFilter(e.target.value)}
                    placeholder="Nama atau ID..."
                    className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Jabatan
                </label>
                <select
                  value={regRoleFilter}
                  onChange={(e) => setRegRoleFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="Semua">Semua Jabatan</option>
                  {roleGroupOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Departemen
                </label>
                <select
                  value={regDeptFilter}
                  onChange={(e) => setRegDeptFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="Semua">Semua Departemen</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              {regViewMode === 'daily' && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Status Kehadiran
                  </label>
                  <select
                    value={regStatusFilter}
                    onChange={(e) => setRegStatusFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Hadir">Hadir</option>
                    <option value="Terlambat">Terlambat</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Dinas Luar">Dinas Luar</option>
                    <option value="Tepat Waktu">Waktu: Tepat Waktu</option>
                    <option value="Terlambat (Dalam Toleransi)">
                      Waktu: Dalam Toleransi
                    </option>
                    <option value="Terlambat (Melewati Toleransi)">
                      Waktu: Melewati Toleransi
                    </option>
                    <option value="Di Luar Radius">Di Luar Radius</option>
                  </select>
                </div>
              )}
            </div>

            {regViewMode === 'daily' ? (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredRegular.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Tidak ada data absensi reguler yang cocok dengan filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Tanggal</th>
                          <th className="py-3 px-4">Karyawan</th>
                          <th className="py-3 px-4">Pola Kerja / Jadwal</th>
                          <th className="py-3 px-4">Masuk / Pulang</th>
                          <th className="py-3 px-4">Lokasi, Tugas &amp; Verifikasi</th>
                          <th className="py-3 px-4">Status Kehadiran</th>
                          <th className="py-3 px-4 text-right">Bukti</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredRegular.map((rec) => {
                          const emp = data.employees.find(
                            (e) => e.id_karyawan === rec.employee_id
                          );
                          const sched = data.schedules.find(
                            (s) => s.employee_id === rec.employee_id
                          );
                          const pattern = formatRecordWorkPattern(
                            rec,
                            emp,
                            sched
                          );
                          const derived = deriveAttendanceStatus(rec);
                          const statusBadge = getAttendanceStatusBadge(derived);
                          const isLeave =
                            derived === 'Izin' || derived === 'Sakit';
                          const outComp =
                            rec.check_out_time && rec.jam_pulang_jadwal
                              ? evaluateCheckOutComparison(
                                  rec.check_out_time,
                                  rec.jam_pulang_jadwal
                                )
                              : null;
                          return (
                            <tr key={rec.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                                {formatTanggalID(rec.tanggal)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">
                                  {emp?.nama || rec.employee_id}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {emp?.id_karyawan} · {emp?.jabatan} · {emp?.departemen}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div
                                  className={`text-xs font-semibold whitespace-nowrap ${
                                    pattern.modeLabel === 'Shift'
                                      ? 'text-blue-700'
                                      : 'text-slate-800'
                                  }`}
                                >
                                  {pattern.modeLabel === 'Shift'
                                    ? pattern.primaryText
                                    : 'Harian'}
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                  {pattern.hoursRange}
                                  {pattern.isCrossDay ? ' · Lintas Hari' : ''}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                                <div>
                                  <span className="text-slate-500">M: </span>
                                  <span className="font-semibold text-slate-900">
                                    {rec.check_in_time || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">P: </span>
                                  <span>{rec.check_out_time || '-'}</span>
                                </div>
                                {outComp && (
                                  <div
                                    className={`text-[11px] font-sans ${
                                      outComp.tone === 'warning'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {outComp.shortLabel}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                {isLeave ? (
                                  <div className="text-xs text-slate-700 max-w-xs">
                                    {rec.leave_note || '-'}
                                  </div>
                                ) : rec.is_dinas_luar ? (
                                  <div className="space-y-1 text-xs max-w-xs">
                                    <div className="font-medium text-slate-900">
                                      {rec.dinas_luar_location_label ||
                                        rec.check_in_location_name ||
                                        'Dinas Luar'}
                                    </div>
                                    {rec.dinas_luar_note && (
                                      <div className="text-slate-600">
                                        {rec.dinas_luar_note}
                                      </div>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                      <span
                                        className={`text-[11px] font-semibold ${
                                          rec.dinas_luar_verified
                                            ? 'text-emerald-700'
                                            : 'text-amber-700'
                                        }`}
                                      >
                                        {rec.dinas_luar_verified
                                          ? `Terverifikasi${rec.dinas_luar_verified_by ? ` (${rec.dinas_luar_verified_by})` : ''}`
                                          : 'Menunggu Verifikasi'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          verifyDinasLuar({
                                            recordId: rec.id,
                                            verified: !rec.dinas_luar_verified,
                                          })
                                        }
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors ${
                                          rec.dinas_luar_verified
                                            ? 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                            : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                                        }`}
                                      >
                                        <Check className="w-3 h-3" />
                                        <span>
                                          {rec.dinas_luar_verified
                                            ? 'Batalkan'
                                            : 'Verifikasi'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="text-xs font-medium text-slate-900">
                                      {rec.check_in_location_name || '-'}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <span className="font-mono text-xs tabular-nums text-slate-500">
                                        {formatDistanceMeters(
                                          rec.check_in_distance_m
                                        )}
                                      </span>
                                      {rec.check_in_radius_status && (
                                        <StatusIndicator
                                          label={rec.check_in_radius_status}
                                          tone={getRadiusStatusTone(
                                            rec.check_in_radius_status
                                          )}
                                          icon="map"
                                        />
                                      )}
                                    </div>
                                  </>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="space-y-1">
                                  <StatusIndicator
                                    label={statusBadge.label}
                                    tone={statusBadge.tone}
                                    icon={statusBadge.icon}
                                  />
                                  {rec.check_in_time_status &&
                                    derived !== 'Dinas Luar' &&
                                    !isLeave && (
                                      <div className="text-[11px] text-slate-500">
                                        {rec.check_in_time_status}
                                      </div>
                                    )}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {rec.check_in_photo && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPhotoPreview({
                                        title: isLeave
                                          ? `Lampiran ${derived} · ${emp?.nama}`
                                          : rec.is_dinas_luar
                                            ? `Bukti Dinas Luar · ${emp?.nama}`
                                            : `Absen Masuk · ${emp?.nama}`,
                                        subtitle: `${emp?.departemen} · ${formatTanggalID(rec.tanggal)}`,
                                        photoUrl: rec.check_in_photo!,
                                        waktu: rec.check_in_time || '-',
                                        lokasi:
                                          rec.dinas_luar_location_label ||
                                          rec.check_in_location_name ||
                                          '-',
                                        jarakM: rec.check_in_distance_m,
                                        radiusStatus: rec.check_in_radius_status,
                                        timeStatus:
                                          rec.check_in_time_status || derived,
                                        lat: rec.check_in_lat,
                                        lng: rec.check_in_lng,
                                        extraNote:
                                          rec.dinas_luar_note || rec.leave_note,
                                        verificationBadge: rec.is_dinas_luar
                                          ? rec.dinas_luar_verified
                                            ? `Dinas Luar Terverifikasi${rec.dinas_luar_verified_by ? ` oleh ${rec.dinas_luar_verified_by}` : ''}`
                                            : 'Dinas Luar — Menunggu Verifikasi'
                                          : undefined,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Foto</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {monthlyAdminRows.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Tidak ada karyawan yang cocok dengan filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Karyawan</th>
                          <th className="py-3 px-4 text-center">Hadir</th>
                          <th className="py-3 px-4 text-center">Terlambat</th>
                          <th className="py-3 px-4 text-center">Izin</th>
                          <th className="py-3 px-4 text-center">Sakit</th>
                          <th className="py-3 px-4 text-center">Dinas Luar</th>
                          <th className="py-3 px-4 text-center">Total</th>
                          <th className="py-3 px-4 text-right">% Kehadiran</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {monthlyAdminRows.map((row) => (
                            <tr
                              key={row.employee.id_karyawan}
                              className="hover:bg-slate-50/70"
                            >
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">
                                  {row.employee.nama}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {row.employee.id_karyawan} · {row.employee.jabatan} ·{' '}
                                  {row.employee.departemen}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center font-mono font-semibold text-emerald-700 tabular-nums">
                                {row.hadir}
                              </td>
                              <td className="py-3 px-4 text-center font-mono font-semibold text-amber-700 tabular-nums">
                                {row.terlambat}
                              </td>
                              <td className="py-3 px-4 text-center font-mono font-semibold text-blue-700 tabular-nums">
                                {row.izin}
                              </td>
                              <td className="py-3 px-4 text-center font-mono font-semibold text-red-700 tabular-nums">
                                {row.sakit}
                              </td>
                              <td className="py-3 px-4 text-center font-mono tabular-nums">
                                <span className="font-semibold text-slate-900">
                                  {row.dinasLuar}
                                </span>
                                {row.dinasLuar > 0 && (
                                  <span className="block text-[10px] text-emerald-700">
                                    ({row.dinasLuarVerified} terverifikasi)
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center font-mono text-slate-700 tabular-nums">
                                {row.totalTercatat}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {row.hadirPersen}%
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: REKAP EVENT */}
        {activeTab === 'rekap_event' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Rekap Kehadiran Event
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Log presensi seluruh peserta pada event perusahaan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportEventLogsCSV}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 self-start sm:self-auto whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Pilih Event
                </label>
                <select
                  value={evFilterId}
                  onChange={(e) => setEvFilterId(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="Semua">Semua Event</option>
                  {data.events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.nama_event}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Tanggal
                </label>
                <input
                  type="date"
                  value={evDateFilter}
                  onChange={(e) => setEvDateFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Cari Nama
                </label>
                <input
                  type="text"
                  value={evNameFilter}
                  onChange={(e) => setEvNameFilter(e.target.value)}
                  placeholder="Nama karyawan..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Status Kehadiran
                </label>
                <select
                  value={evStatusFilter}
                  onChange={(e) => setEvStatusFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Hadir Tepat Waktu">Hadir Tepat Waktu</option>
                  <option value="Hadir Terlambat">Hadir Terlambat</option>
                  <option value="Di Luar Radius">Di Luar Radius</option>
                </select>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {filteredEventLogs.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Tidak ada catatan kehadiran event sesuai filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Tanggal & Jam</th>
                        <th className="py-3 px-4">Event</th>
                        <th className="py-3 px-4">Peserta</th>
                        <th className="py-3 px-4">Jarak & Radius</th>
                        <th className="py-3 px-4">Status Waktu</th>
                        <th className="py-3 px-4 text-right">Foto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredEventLogs.map((ea) => {
                        const emp = data.employees.find(
                          (e) => e.id_karyawan === ea.employee_id
                        );
                        const ev = data.events.find(
                          (item) => item.id === ea.event_id
                        );
                        return (
                          <tr key={ea.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-medium text-slate-900">
                                {formatTanggalID(ea.tanggal)}
                              </div>
                              <div className="font-mono text-xs text-slate-500 tabular-nums">
                                {ea.check_in_time}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {ev?.nama_event || ea.event_id}
                              </div>
                              <div className="text-xs text-slate-500">
                                {ev?.nama_lokasi_event}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">
                                {emp?.nama || ea.employee_id}
                              </div>
                              <div className="text-xs text-slate-500">
                                {emp?.departemen}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono text-xs tabular-nums text-slate-700 mb-0.5">
                                {formatDistanceMeters(ea.distance_m)}
                              </div>
                              <StatusIndicator
                                label={ea.radius_status}
                                tone={getRadiusStatusTone(ea.radius_status)}
                                icon="map"
                              />
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <StatusIndicator
                                label={ea.time_status}
                                tone={getTimeStatusTone(ea.time_status)}
                                icon="clock"
                              />
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setPhotoPreview({
                                    title: `${ev?.nama_event} · ${emp?.nama}`,
                                    subtitle: `${emp?.departemen} · ${formatTanggalID(ea.tanggal)}`,
                                    photoUrl: ea.photo,
                                    waktu: ea.check_in_time,
                                    lokasi: ev?.nama_lokasi_event || '-',
                                    jarakM: ea.distance_m,
                                    radiusStatus: ea.radius_status,
                                    timeStatus: ea.time_status,
                                    lat: ea.lat,
                                    lng: ea.lng,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Foto</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: KELOLA EVENT (Full AdminEventDashboard capabilities for Super Admin) */}
        {activeTab === 'kelola_event' && <AdminEventDashboard />}

        {/* TAB 4: DATA KARYAWAN */}
        {activeTab === 'karyawan' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Master Data Karyawan
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola profil karyawan perusahaan beserta atasan, lokasi absen, pelacakan GPS, dan hak akses Admin Event.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setBulkImportOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Import Massal (CSV / Excel)</span>
                </button>
                <button
                  type="button"
                  onClick={openAddEmployee}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Pengguna</span>
                </button>
              </div>
            </div>

            {data.employees.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <Users className="w-9 h-9 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Belum ada data karyawan
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tambahkan karyawan secara satuan atau unggah file CSV / Excel untuk import massal puluhan hingga ratusan karyawan sekaligus.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkImportOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Upload className="w-4 h-4 text-slate-600" />
                    <span>Import Massal (CSV / Excel)</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddEmployee}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Pengguna Pertama</span>
                  </button>
                </div>
              </div>
            ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Nama &amp; Email</th>
                      <th className="py-3 px-4">Level & Toleransi</th>
                      <th className="py-3 px-4">Pola Kerja</th>
                      <th className="py-3 px-4">Atasan Langsung</th>
                      <th className="py-3 px-4">Lokasi Diizinkan</th>
                      <th className="py-3 px-4">Pelacakan GPS</th>
                      <th className="py-3 px-4">Pantau GPS Group</th>
                      <th className="py-3 px-4">Status Akun</th>
                      <th className="py-3 px-4">Admin Event</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.employees.map((emp) => {
                      const lvl = data.levels.find(
                        (l) => l.id === emp.level_id
                      );
                      const mgr = data.employees.find(
                        (m) => m.id_karyawan === emp.manager_id
                      );
                      const locNames = data.locations
                        .filter((l) => emp.allowed_location_ids.includes(l.id))
                        .map((l) => l.nama_lokasi);
                      const monitoredGroupNames = data.trackingGroups
                        .filter((g) =>
                          (emp.monitored_group_ids || []).includes(g.id)
                        )
                        .map((g) => g.nama_group);
                      const allowedShiftNames =
                        emp.work_type === 'shift'
                          ? (emp.allowed_shift_ids || []).length === 0
                            ? ['Semua Shift Aktif']
                            : data.shifts
                                .filter((sh) =>
                                  (emp.allowed_shift_ids || []).includes(sh.id)
                                )
                                .map((sh) => sh.nama_shift)
                          : [];

                      return (
                        <tr key={emp.id_karyawan} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {emp.nama}
                            </div>
                            <div className="text-xs text-slate-500">
                              <span className="font-mono">{emp.id_karyawan}</span>{' '}
                              · {emp.jabatan} · {emp.departemen}
                              {emp.base_role === 'gps_admin'
                                ? ' · Admin GPS'
                                : emp.base_role === 'manager'
                                  ? ' · Manager'
                                  : emp.base_role === 'admin_event'
                                    ? ' · Admin Event'
                                    : emp.base_role === 'admin'
                                      ? ' · Admin'
                                      : ''}
                            </div>
                            <div className="text-xs text-slate-500 truncate max-w-[260px]">
                              {emp.email}
                              {emp.no_hp ? ` · ${emp.no_hp}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-medium text-slate-800">
                              {lvl?.nama_level || '-'}
                            </div>
                            <div className="text-xs font-mono text-slate-500 tabular-nums">
                              {lvl?.toleransi_menit ?? 0} menit
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div
                              className={`text-xs font-semibold ${
                                emp.work_type === 'shift'
                                  ? 'text-blue-700'
                                  : 'text-slate-800'
                              }`}
                            >
                              {emp.work_type === 'shift' ? 'Shift' : 'Harian'}
                            </div>
                            <div className="text-[11px] text-slate-500 max-w-[160px] truncate">
                              {emp.work_type === 'shift'
                                ? allowedShiftNames.join(', ') || 'Semua Shift'
                                : 'Per Hari (Sen–Min)'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {mgr ? mgr.nama : '-'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">
                            {locNames.length > 0 ? locNames.join(', ') : '-'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                updateEmployee({
                                  ...emp,
                                  is_gps_tracked: !emp.is_gps_tracked,
                                })
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                                emp.is_gps_tracked
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                              title="Klik untuk aktifkan/nonaktifkan pelacakan GPS karyawan ini"
                            >
                              {emp.is_gps_tracked ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Dilacak</span>
                                </>
                              ) : (
                                <span>Tidak Dilacak</span>
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">
                            {monitoredGroupNames.length > 0 ? (
                              <span className="font-medium text-blue-700">
                                {monitoredGroupNames.join(', ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">Tidak ada</span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                updateEmployee({
                                  ...emp,
                                  status_akun:
                                    emp.status_akun === 'Aktif'
                                      ? 'Nonaktif'
                                      : 'Aktif',
                                })
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                                emp.status_akun === 'Aktif'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                              }`}
                              title="Klik untuk ubah status akun"
                            >
                              <span>{emp.status_akun}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                updateEmployee({
                                  ...emp,
                                  is_admin_event: !emp.is_admin_event,
                                })
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                                emp.is_admin_event
                                  ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {emp.is_admin_event ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Aktif</span>
                                </>
                              ) : (
                                <span>Nonaktif</span>
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  openPasswordModal({
                                    type: 'employee',
                                    record: emp,
                                  })
                                }
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                title="Ubah Password Karyawan"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditEmployee(emp)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                title="Edit Karyawan"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteEmployee(emp.id_karyawan)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                                title="Hapus Karyawan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        )}

        {/* TAB: AKUN ADMIN & ADMIN GPS (TERPISAH DARI KARYAWAN) */}
        {activeTab === 'admin_users' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Manajemen Akun Admin & Admin GPS
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola akun Master Admin serta akun khusus Admin GPS / Pemantau Group beserta hak akses group GPS-nya.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddAdminUser}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 self-start sm:self-auto whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Akun Admin / GPS</span>
              </button>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 leading-relaxed">
              <strong>Pemisahan Hak Akses Admin:</strong> Akun <strong>Master Admin</strong> memiliki akses penuh seluruh master data &amp; group GPS, sedangkan akun <strong>Admin GPS (gps_admin)</strong> hanya dapat mengakses halaman <strong>GPS Monitoring (Live &amp; Historis)</strong> untuk group-group yang ditugaskan.
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">ID &amp; Username</th>
                      <th className="py-3 px-4">Nama &amp; Jabatan</th>
                      <th className="py-3 px-4">Role Akun</th>
                      <th className="py-3 px-4">Group GPS Diizinkan</th>
                      <th className="py-3 px-4">Email Login</th>
                      <th className="py-3 px-4">Status Akun</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.adminUsers.map((adm) => {
                      const isSelf = currentAdmin?.id === adm.id;
                      const isGpsRole = adm.role === 'gps_admin';
                      const activeSuperAdminCount = data.adminUsers.filter(
                        (a) => a.role !== 'gps_admin'
                      ).length;
                      const isLastSuperAdmin =
                        !isGpsRole && activeSuperAdminCount <= 1;
                      const assignedGroupNames = data.trackingGroups
                        .filter((g) =>
                          (adm.monitored_group_ids || []).includes(g.id)
                        )
                        .map((g) => g.nama_group);

                      return (
                        <tr key={adm.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-slate-900">
                              {adm.id}
                            </div>
                            <div className="font-mono text-xs text-slate-500">
                              @{adm.username}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">
                                {adm.nama}
                              </span>
                              {isSelf && (
                                <span className="text-[11px] font-medium text-blue-700">
                                  · Sedang Login
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {adm.jabatan}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs">
                            {isGpsRole ? (
                              <span className="font-semibold text-blue-700">
                                Admin GPS / Pemantau Group
                              </span>
                            ) : (
                              <span className="font-semibold text-slate-800">
                                Master Admin
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs max-w-xs">
                            {!isGpsRole ? (
                              <span className="text-slate-600">
                                Semua Group (Akses Penuh)
                              </span>
                            ) : assignedGroupNames.length > 0 ? (
                              <span className="font-medium text-slate-800">
                                {assignedGroupNames.join(', ')}
                              </span>
                            ) : (
                              <span className="text-amber-700 font-medium">
                                Belum ada group ditugaskan
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {adm.email}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() =>
                                updateAdminUser({
                                  ...adm,
                                  status_akun:
                                    adm.status_akun === 'Aktif'
                                      ? 'Nonaktif'
                                      : 'Aktif',
                                })
                              }
                              title={
                                isSelf
                                  ? 'Tidak dapat menonaktifkan akun yang sedang login'
                                  : 'Klik untuk ubah status akun admin'
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                                adm.status_akun === 'Aktif'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                              }`}
                            >
                              <span>{adm.status_akun}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  openPasswordModal({
                                    type: 'admin',
                                    record: adm,
                                  })
                                }
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                title="Ubah Password Akun Admin"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditAdminUser(adm)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                title="Edit Akun & Hak Akses Group"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={isSelf || isLastSuperAdmin}
                                onClick={() => deleteAdminUser(adm.id)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-35 disabled:cursor-not-allowed"
                                title={
                                  isSelf
                                    ? 'Tidak dapat menghapus akun yang sedang login'
                                    : isLastSuperAdmin
                                      ? 'Minimal harus ada 1 akun Master Admin'
                                      : 'Hapus Akun'
                                }
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {currentAdmin?.role === 'admin' && (
              <div className="space-y-4">
                {/* Panel Paket Sample Data / Preset Skenario Demo */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <Building2 className="w-4 h-4" />
                        <span>Paket Sample Data &amp; Skenario Demo Siap Pakai</span>
                      </div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Muat Preset Perusahaan Proyek &amp; Multi-Sektor Cilegon
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                        Pilih skenario demo di bawah ini untuk mengisi otomatis lokasi koordinat Cilegon/proyek, level &amp; toleransi, pola jadwal harian &amp; shift lintas hari, akun karyawan/manager/gps_admin, event safety briefing, laporan insiden, serta riwayat titik GPS (Live, Historis &amp; Snapshot Waktu).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={presetBusy !== null || bootstrapBusy !== null}
                      onClick={async () => {
                        setPresetBusy('reset_standard');
                        try {
                          await resetToStandardBootstrap();
                        } finally {
                          setPresetBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-60 self-start whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {presetBusy === 'reset_standard'
                          ? 'Mereset ke Standar...'
                          : 'Reset / Kembali ke Data Standar'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {DEMO_PRESET_METAS.map((preset) => {
                      const isTenPerModel = preset.id === 'ten_per_model';
                      const isProject = preset.id === 'perusahaan_proyek';
                      const isActive = lastLoadedPreset?.id === preset.id;
                      const isBusy = presetBusy === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                            isTenPerModel ? 'md:col-span-2 xl:col-span-3' : ''
                          } ${
                            isActive
                              ? 'border-blue-500 bg-blue-50/40'
                              : isTenPerModel
                                ? 'border-blue-300 bg-blue-50/30'
                                : isProject
                                  ? 'border-slate-300 bg-slate-50/70'
                                  : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-slate-900">
                                  {preset.title}
                                </span>
                                {isTenPerModel && (
                                  <span className="text-[10px] font-semibold text-blue-800 bg-blue-100 px-2 py-0.5 rounded shrink-0">
                                    Kuota 10 Karyawan / Model
                                  </span>
                                )}
                              </div>
                              {isActive && (
                                <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded shrink-0">
                                  Aktif
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {preset.subtitle}
                            </p>
                            <div className="text-[11px] font-mono text-slate-500 pt-0.5">
                              Snapshot: {preset.snapshotHints.join(', ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={presetBusy !== null || bootstrapBusy !== null}
                            onClick={async () => {
                              setPresetBusy(preset.id);
                              try {
                                await loadDemoPreset(preset.id);
                              } finally {
                                setPresetBusy(null);
                              }
                            }}
                            className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 ${
                              isProject
                                ? 'bg-slate-900 text-white hover:bg-slate-800'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            {isTenPerModel ? (
                              <Users className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {isBusy ? 'Memuat Data...' : preset.buttonLabel}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {lastLoadedPreset && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-emerald-950">
                          Preset Aktif · {lastLoadedPreset.title}
                        </div>
                        <div className="text-[11px] font-mono text-emerald-800">
                          Jam Snapshot Disarankan: {lastLoadedPreset.snapshotHints.join(' · ')}
                        </div>
                      </div>

                      {/* Ringkasan Jumlah Karyawan per Model Data */}
                      <div className="bg-white/90 border border-emerald-200 rounded-lg p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-900">
                            Ringkasan Jumlah Karyawan per Model Data
                          </span>
                          <span className="text-[11px] font-mono text-slate-600">
                            {lastLoadedPreset.modelSummary.eventsCount} Event ·{' '}
                            {lastLoadedPreset.modelSummary.reportsCount} Laporan ·{' '}
                            {lastLoadedPreset.modelSummary.tracksCount} Titik GPS
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-[11px]">
                          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                            <div className="font-semibold text-slate-800 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-blue-600" />
                              <span>Model Jadwal Kerja</span>
                            </div>
                            <div className="flex justify-between text-slate-700">
                              <span>Jadwal Harian</span>
                              <span className="font-bold text-slate-900">
                                {lastLoadedPreset.modelSummary.dailyEmployees} org
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-700">
                              <span>Jadwal Shift</span>
                              <span className="font-bold text-slate-900">
                                {lastLoadedPreset.modelSummary.shiftEmployees} org
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-0.5 text-slate-900 font-semibold">
                              <span>Total Karyawan</span>
                              <span>{lastLoadedPreset.modelSummary.totalEmployees} org</span>
                            </div>
                          </div>

                          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                            <div className="font-semibold text-slate-800 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-emerald-600" />
                              <span>Model per Lokasi Absen</span>
                            </div>
                            {lastLoadedPreset.modelSummary.perLocationCounts.map((loc) => (
                              <div
                                key={loc.id}
                                className="flex justify-between gap-2 text-slate-700"
                              >
                                <span className="truncate">{loc.name}</span>
                                <span className="font-bold text-slate-900 shrink-0">
                                  {loc.count} org
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                            <div className="font-semibold text-slate-800 flex items-center gap-1">
                              <Navigation className="w-3 h-3 text-indigo-600" />
                              <span>Model per Tracking Group</span>
                            </div>
                            {lastLoadedPreset.modelSummary.perGroupCounts.map((grp) => (
                              <div
                                key={grp.id}
                                className="flex justify-between gap-2 text-slate-700"
                              >
                                <span className="truncate">{grp.name}</span>
                                <span className="font-bold text-slate-900 shrink-0">
                                  {grp.count} org
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                            <div className="font-semibold text-slate-800 flex items-center gap-1">
                              <Layers className="w-3 h-3 text-amber-600" />
                              <span>Model per Level &amp; Toleransi</span>
                            </div>
                            {lastLoadedPreset.modelSummary.perLevelCounts.map((lvl) => (
                              <div
                                key={lvl.id}
                                className="flex justify-between gap-2 text-slate-700"
                              >
                                <span className="truncate">{lvl.name}</span>
                                <span className="font-bold text-slate-900 shrink-0">
                                  {lvl.count} org
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {lastLoadedPreset.sampleAccounts.map((acc) => (
                          <div
                            key={`${acc.roleLabel}-${acc.identifier}`}
                            className="bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs space-y-0.5"
                          >
                            <div className="font-semibold text-slate-900">
                              {acc.roleLabel}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {acc.nama}
                            </div>
                            <div className="font-mono text-[11px] text-slate-800">
                              ID/User: <strong>{acc.identifier}</strong> · Pass:{' '}
                              <strong>{acc.password}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Setting Data Awal / Bootstrap & Pengisian Data Master Khusus */}
                <div className="bg-white border border-blue-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                        <Sparkles className="w-4 h-4" />
                        <span>Setting Data Awal (Bootstrap) &amp; Master Awal Khusus</span>
                      </div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Inisialisasi Data Master Bersih &amp; Akun Admin Default
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                        Proses ini bersifat <strong>idempotent</strong> (aman dijalankan berulang tanpa menggandakan data yang sudah ada) dan <strong>tidak</strong> membuat data dummy karyawan, riwayat absensi, jejak GPS, event, maupun laporan insiden.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="font-semibold text-slate-900">
                        Data Master Awal Siap Pakai
                      </div>
                      <ul className="space-y-1 text-slate-600 list-disc list-inside">
                        <li>
                          <strong>3 Pola Shift:</strong> Shift 1 Pagi (07:00–15:00), Shift 2 Siang/Sore (15:00–23:00), Shift 3 Malam Lintas Hari (23:00–07:00)
                        </li>
                        <li>
                          <strong>2 Level &amp; Toleransi:</strong> Level 1 Operasional / Lapangan (5 menit), Level 2 Staf / Reguler (15 menit)
                        </li>
                        <li>
                          <strong>1 Lokasi Kantor Utama:</strong> Kantor Utama (radius 150 m, koordinat dapat disesuaikan di peta)
                        </li>
                        <li>
                          <strong>Jadwal Harian &amp; Tracking Group:</strong> Standar harian 08:00–17:00 &amp; 1 Tracking Group dasar kosong
                        </li>
                      </ul>
                    </div>

                    <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1.5">
                      <div className="font-semibold text-amber-950">
                        Info Kredensial Bootstrap Internal (Area Admin)
                      </div>
                      <p className="text-amber-900 leading-relaxed">
                        Username awal: <strong className="font-mono">{DEFAULT_MASTER_ADMIN_USERNAME}</strong> · Password default: <strong className="font-mono">{DEFAULT_MASTER_ADMIN_PASSWORD}</strong> (disimpan dalam bentuk hash terenkripsi).
                      </p>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        <strong>Peringatan Keamanan:</strong> Password default hanya untuk bootstrap awal/pengembangan. Segera ubah password akun <code className="font-mono">@admin</code> melalui tombol ikon kunci di tabel akun admin sebelum masuk ke operasional produksi.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={bootstrapBusy !== null}
                      onClick={async () => {
                        setBootstrapBusy('seed_master');
                        try {
                          await seedSpecialMasterData();
                        } finally {
                          setBootstrapBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {bootstrapBusy === 'seed_master'
                          ? 'Mengisi Data Master...'
                          : 'Isi Data Master Awal (3 Shift, 2 Level, 1 Lokasi)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={bootstrapBusy !== null}
                      onClick={async () => {
                        setBootstrapBusy('ensure_bootstrap');
                        try {
                          await ensureBootstrapAdminAndMasterData();
                        } finally {
                          setBootstrapBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {bootstrapBusy === 'ensure_bootstrap'
                          ? 'Memverifikasi...'
                          : 'Inisialisasi / Pastikan Data Awal'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={bootstrapBusy !== null}
                      onClick={() => setConfirmDefaultPassModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Password Admin Awal ke Default</span>
                    </button>
                  </div>
                </div>

                {/* Pemeliharaan & Pembersihan Data */}
                <div className="bg-white border border-red-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h2 className="text-sm font-bold text-slate-900">
                        Pemeliharaan &amp; Pembersihan Data Operasional (Khusus Master Admin)
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Gunakan opsi di bawah ini hanya bila Anda perlu membersihkan catatan transaksi (absensi, laporan, dan jejak GPS) atau mengatur ulang seluruh database perusahaan. Tindakan ini memerlukan konfirmasi ganda.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setResetConfirmText('');
                        setResetFlow({ mode: 'operational_only', step: 1 });
                      }}
                      className="px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
                    >
                      Bersihkan Riwayat Transaksi (Pertahankan Data Master)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetConfirmText('');
                        setResetFlow({ mode: 'factory_reset', step: 1 });
                      }}
                      className="px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                    >
                      Reset Total Database Perusahaan
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: LEVEL & TOLERANSI */}
        {activeTab === 'level' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Level Karyawan & Toleransi
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Aturan batas keterlambatan dalam menit untuk setiap level jabatan.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddLevel}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 self-start sm:self-auto whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Level</span>
              </button>
            </div>

            {data.levels.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <Layers className="w-9 h-9 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Belum ada level jabatan &amp; toleransi
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Buat level jabatan (misalnya Staff, Supervisor, atau Manager) beserta batas toleransi keterlambatan dalam menit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddLevel}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Level Pertama</span>
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.levels.map((lvl) => {
                const count = data.employees.filter(
                  (e) => e.level_id === lvl.id
                ).length;
                return (
                  <div
                    key={lvl.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs text-slate-500">
                        {count} karyawan terdaftar
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-1">
                        {lvl.nama_level}
                      </h3>
                      <p className="text-sm text-slate-600 mt-2">
                        Toleransi keterlambatan:{' '}
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {lvl.toleransi_menit} menit
                        </span>
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditLevel(lvl)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLevel(lvl.id)}
                        className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {/* TAB 6: MASTER LOKASI */}
        {activeTab === 'lokasi' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Master Lokasi Kantor & Site
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Titik koordinat GPS dan batas radius absen reguler (dalam meter).
                </p>
              </div>
              <button
                type="button"
                onClick={openAddLocation}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 self-start sm:self-auto whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Lokasi</span>
              </button>
            </div>

            {data.locations.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <MapPin className="w-9 h-9 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Belum ada lokasi absen terdaftar
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tambahkan koordinat kantor, cabang, gudang, atau site operasional beserta radius GPS yang diizinkan untuk presensi karyawan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddLocation}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Lokasi Pertama</span>
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {data.locations.map((loc) => (
                <div
                  key={loc.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{loc.nama_lokasi}</span>
                      </h3>
                      <span className="font-mono text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded tabular-nums shrink-0">
                        Radius {loc.radius_meter} m
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{loc.alamat}</p>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      Lat: {loc.latitude.toFixed(6)} · Lng:{' '}
                      {loc.longitude.toFixed(6)}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditLocation(loc)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                    >
                      Edit Lokasi
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLocation(loc.id)}
                      className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        )}

        {/* TAB MASTER SHIFT */}
        {activeTab === 'shift' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Master Shift Kerja
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola definisi shift operasional beserta deteksi otomatis shift lintas hari (jam keluar &lt; jam masuk).
                </p>
              </div>
              <button
                type="button"
                onClick={openAddShift}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 self-start sm:self-auto whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Shift</span>
              </button>
            </div>

            {data.shifts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <Repeat className="w-9 h-9 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Belum ada master shift kerja
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tambahkan definisi shift (pagi, siang, atau malam lintas hari) apabila perusahaan Anda memiliki karyawan dengan pola kerja bergilir.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddShift}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Shift Pertama</span>
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.shifts.map((sh) => {
                const assignedCount = data.employees.filter(
                  (e) =>
                    e.work_type === 'shift' &&
                    ((e.allowed_shift_ids || []).length === 0 ||
                      (e.allowed_shift_ids || []).includes(sh.id))
                ).length;

                return (
                  <div
                    key={sh.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {sh.id}
                          </div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {sh.nama_shift}
                          </h3>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium rounded border shrink-0 ${
                            sh.lintas_hari
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {sh.lintas_hari ? 'Lintas Hari (+1h)' : 'Hari Sama'}
                        </span>
                      </div>

                      <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {sh.jam_masuk} – {sh.jam_keluar}
                      </div>

                      {sh.keterangan && (
                        <p className="text-xs text-slate-600">{sh.keterangan}</p>
                      )}

                      <div className="text-xs text-slate-500">
                        Dapat dipilih oleh{' '}
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {assignedCount}
                        </span>{' '}
                        karyawan pola shift
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEditShift(sh)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                      >
                        Edit Shift
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteShift(sh.id)}
                        className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {/* TAB 7: JADWAL KARYAWAN */}
        {activeTab === 'jadwal' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Jadwal Kerja Karyawan
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur pola kerja Harian (jam masuk/keluar per hari Senin–Minggu) atau pola Shift.
                </p>
              </div>
            </div>

            {data.employees.length === 0 ? (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-blue-700">
                      Standar Jadwal Harian Dasar
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {DEFAULT_DAILY_SCHEDULE_SUMMARY.nama_pola}
                    </div>
                    <div className="text-xs font-mono text-slate-700">
                      {DEFAULT_DAILY_SCHEDULE_SUMMARY.jam_masuk} –{' '}
                      {DEFAULT_DAILY_SCHEDULE_SUMMARY.jam_pulang} ·{' '}
                      {DEFAULT_DAILY_SCHEDULE_SUMMARY.hari_aktif}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Otomatis diterapkan sebagai jadwal awal ketika karyawan harian baru ditambahkan atau diimpor.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700">
                      Pola Shift Operasional Tersedia ({data.shifts.length})
                    </div>
                    {data.shifts.length > 0 ? (
                      <ul className="text-xs text-slate-600 space-y-0.5">
                        {data.shifts.map((sh) => (
                          <li key={sh.id} className="font-mono">
                            {sh.nama_shift}: {sh.jam_masuk} – {sh.jam_keluar}
                            {sh.lintas_hari ? ' (Lintas Hari)' : ''}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Belum ada pola shift. Tambahkan melalui menu Master Shift atau tombol Isi Data Master Awal.
                      </p>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                  <CalendarClock className="w-9 h-9 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      Belum ada karyawan untuk diatur jadwalnya
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Tambahkan data karyawan terlebih dahulu di menu Data Karyawan sebelum menyesuaikan jam masuk dan keluar harian mereka.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('karyawan')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                  >
                    <Users className="w-4 h-4" />
                    <span>Buka Data Karyawan</span>
                  </button>
                </div>
              </div>
            ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Karyawan</th>
                      <th className="py-3 px-4">Pola Kerja</th>
                      <th className="py-3 px-4">Rincian Jam / Shift</th>
                      <th className="py-3 px-4">Hari Aktif</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.employees.map((emp) => {
                      const sched = data.schedules.find(
                        (s) => s.employee_id === emp.id_karyawan
                      );
                      const isShiftMode =
                        emp.work_type === 'shift' || sched?.tipe === 'shift';
                      const activeDaysList = sched
                        ? ALL_DAYS.filter((d) => sched.per_hari[d]?.aktif)
                        : [];
                      const activeDaysText = activeDaysList
                        .map((d) => DAY_LABELS[d].slice(0, 3))
                        .join(', ');
                      const dailySampleSummary = sched
                        ? activeDaysList
                            .slice(0, 3)
                            .map(
                              (d) =>
                                `${DAY_LABELS[d].slice(0, 3)} ${sched.per_hari[d].jam_masuk}–${sched.per_hari[d].jam_pulang}`
                            )
                            .join(' · ')
                        : '08:00–17:00';
                      const allowedShiftNames =
                        (emp.allowed_shift_ids || []).length === 0
                          ? data.shifts.map((s) => s.nama_shift)
                          : data.shifts
                              .filter((s) =>
                                (emp.allowed_shift_ids || []).includes(s.id)
                              )
                              .map((s) => s.nama_shift);

                      return (
                        <tr key={emp.id_karyawan} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {emp.nama}
                            </div>
                            <div className="text-xs text-slate-500">
                              {emp.jabatan} · {emp.departemen}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div
                              className={`text-xs font-semibold ${
                                isShiftMode ? 'text-blue-700' : 'text-slate-900'
                              }`}
                            >
                              {isShiftMode ? 'Shift (Pilih Saat Absen)' : 'Harian (Per Hari)'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {sched?.nama_pola || 'Reguler'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">
                            {isShiftMode ? (
                              <span>
                                {allowedShiftNames.length > 0
                                  ? allowedShiftNames.join(', ')
                                  : 'Semua Shift Aktif'}
                              </span>
                            ) : (
                              <span className="font-mono tabular-nums text-slate-700">
                                {dailySampleSummary}
                                {activeDaysList.length > 3 ? ' ...' : ''}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {isShiftMode
                              ? 'Mengikuti shift dipilih'
                              : activeDaysText || 'Semua Libur'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditSchedule(emp.id_karyawan)}
                              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                            >
                              Atur Jadwal
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        )}

        {/* TAB: LOG LAPORAN LAPANGAN */}
        {activeTab === 'laporan_lapangan' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Log Laporan Aktivitas & Insiden Lapangan
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau seluruh laporan kunjungan, tugas, dan insiden lapangan lintas departemen.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportFieldReportsCSV}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 self-start sm:self-auto whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={repDateFilter}
                    onChange={(e) => setRepDateFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Cari Nama / Judul
                  </label>
                  <input
                    type="text"
                    value={repSearchFilter}
                    onChange={(e) => setRepSearchFilter(e.target.value)}
                    placeholder="Nama atau judul..."
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Departemen
                  </label>
                  <select
                    value={repDeptFilter}
                    onChange={(e) => setRepDeptFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Semua">Semua Departemen</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Kategori
                  </label>
                  <select
                    value={repCatFilter}
                    onChange={(e) =>
                      setRepCatFilter(
                        e.target.value as 'Semua' | ReportCategory
                      )
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Semua">Semua Kategori</option>
                    <option value="Kunjungan Pelanggan">
                      Kunjungan Pelanggan
                    </option>
                    <option value="Penyelesaian Tugas">Penyelesaian Tugas</option>
                    <option value="Insiden / Kendala">Insiden / Kendala</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Status Tinjauan
                  </label>
                  <select
                    value={repStatusFilter}
                    onChange={(e) =>
                      setRepStatusFilter(
                        e.target.value as 'Semua' | ReportStatus
                      )
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Belum Dibaca">Belum Dibaca</option>
                    <option value="Sudah Ditinjau">Sudah Ditinjau</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Status Penyelesaian
                  </label>
                  <select
                    value={repResolutionFilter}
                    onChange={(e) =>
                      setRepResolutionFilter(
                        e.target.value as 'Semua' | ReportResolutionStatus
                      )
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Semua">
                      Semua ({data.fieldReports.length})
                    </option>
                    <option value="Terbuka">
                      Terbuka ({resolutionReportCounts.Terbuka})
                    </option>
                    <option value="Sedang Diproses">
                      Sedang Diproses ({resolutionReportCounts['Sedang Diproses']})
                    </option>
                    <option value="Selesai">
                      Selesai ({resolutionReportCounts.Selesai})
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                  <span className="font-sans text-slate-500 font-medium mr-1">
                    Ringkasan Penyelesaian:
                  </span>
                  <span className="px-2 py-0.5 rounded border bg-red-50 text-red-700 border-red-200">
                    Terbuka: {resolutionReportCounts.Terbuka}
                  </span>
                  <span className="px-2 py-0.5 rounded border bg-blue-50 text-blue-700 border-blue-200">
                    Sedang Diproses: {resolutionReportCounts['Sedang Diproses']}
                  </span>
                  <span className="px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                    Selesai: {resolutionReportCounts.Selesai}
                  </span>
                </div>
                <span className="text-slate-500">
                  Menampilkan <strong className="text-slate-900">{filteredFieldReports.length}</strong> laporan
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {filteredFieldReports.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Tidak ada laporan lapangan yang cocok dengan filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Waktu</th>
                        <th className="py-3 px-4">Pelapor & Penerima</th>
                        <th className="py-3 px-4">Foto Bukti</th>
                        <th className="py-3 px-4">Kategori & Judul</th>
                        <th className="py-3 px-4">Koordinat GPS</th>
                        <th className="py-3 px-4">Penyelesaian</th>
                        <th className="py-3 px-4">Tinjauan & Balasan</th>
                        <th className="py-3 px-4 text-right">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredFieldReports.map((rep) => {
                        const emp = data.employees.find(
                          (e) => e.id_karyawan === rep.employee_id
                        );
                        const mgr = data.employees.find(
                          (m) => m.id_karyawan === rep.manager_id
                        );
                        const extraRecipients = (rep.recipient_ids || [])
                          .map((id) =>
                            data.employees.find((e) => e.id_karyawan === id)
                          )
                          .filter((e): e is NonNullable<typeof e> => Boolean(e));
                        const replyCount =
                          rep.replies && rep.replies.length > 0
                            ? rep.replies.length
                            : rep.manager_note
                              ? 1
                              : 0;
                        const resolutionBadge = getResolutionStatusBadge(
                          rep.resolution_status
                        );
                        const reportPhotos = getFieldReportPhotos(rep);
                        return (
                          <tr key={rep.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-medium text-slate-900">
                                {formatTanggalID(rep.tanggal)}
                              </div>
                              <div className="font-mono text-xs text-slate-500 tabular-nums">
                                {rep.waktu}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {emp?.nama || rep.employee_id}
                              </div>
                              <div className="text-xs text-slate-500">
                                {emp?.departemen} · Atasan:{' '}
                                {mgr ? mgr.nama : '-'}
                              </div>
                              {extraRecipients.length > 0 && (
                                <div className="text-[11px] text-blue-700 mt-0.5">
                                  Penerima:{' '}
                                  {extraRecipients.map((r) => r.nama).join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <FieldReportPhotoGallery
                                photos={reportPhotos}
                                title={rep.title}
                                size="sm"
                                onOpenLightbox={(photoIdx) =>
                                  setPhotoPreview({
                                    title: rep.title,
                                    subtitle: `${emp?.nama || rep.employee_id} · ${rep.kategori}`,
                                    photoUrl: reportPhotos[photoIdx] || rep.photo,
                                    photos: reportPhotos,
                                    initialPhotoIndex: photoIdx,
                                    waktu: `${formatTanggalID(rep.tanggal)} ${rep.waktu}`,
                                    lokasi: `${rep.lat.toFixed(5)}, ${rep.lng.toFixed(5)}`,
                                    lat: rep.lat,
                                    lng: rep.lng,
                                    extraNote: rep.description,
                                  })
                                }
                              />
                            </td>
                            <td className="py-3 px-4 max-w-xs">
                              <div className="text-xs font-medium text-slate-500">
                                {rep.kategori}
                              </div>
                              <div className="font-semibold text-slate-900 truncate">
                                {rep.title}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <a
                                href={`https://www.google.com/maps?q=${rep.lat},${rep.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-mono text-blue-600 hover:text-blue-700 tabular-nums"
                              >
                                <span>
                                  {rep.lat.toFixed(4)}, {rep.lng.toFixed(4)}
                                </span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="space-y-1">
                                <StatusIndicator
                                  label={resolutionBadge.label}
                                  tone={resolutionBadge.tone}
                                  icon={resolutionBadge.icon}
                                />
                                <div>
                                  <select
                                    value={rep.resolution_status || 'Terbuka'}
                                    onChange={(e) =>
                                      updateFieldReportResolutionStatus({
                                        reportId: rep.id,
                                        nextStatus: e.target
                                          .value as ReportResolutionStatus,
                                      })
                                    }
                                    aria-label={`Ubah status penyelesaian ${rep.title}`}
                                    className="px-2 py-0.5 text-[11px] font-medium border border-slate-200 rounded bg-white text-slate-800 focus:outline-none focus:border-blue-600"
                                  >
                                    <option value="Terbuka">Terbuka</option>
                                    <option value="Sedang Diproses">
                                      Sedang Diproses
                                    </option>
                                    <option value="Selesai">Selesai</option>
                                  </select>
                                </div>
                                {rep.status_updated_by && (
                                  <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                    Oleh: {rep.status_updated_by}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <StatusIndicator
                                label={rep.status}
                                tone={
                                  rep.status === 'Sudah Ditinjau'
                                    ? 'success'
                                    : 'warning'
                                }
                                icon={
                                  rep.status === 'Sudah Ditinjau'
                                    ? 'check'
                                    : 'clock'
                                }
                              />
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                {replyCount} balasan
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedFieldReport(rep)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Detail & Balas</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: GROUP TRACKING GPS */}
        {activeTab === 'group_tracking' && <TrackingGroupManager />}
      </div>
      </div>

      <FieldReportDetailModal
        report={selectedFieldReport}
        canReview={false}
        onClose={() => setSelectedFieldReport(null)}
      />

      {/* MODAL KARYAWAN */}
      {empModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {empEditMode ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveEmployee}
              className="p-5 space-y-4 text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Karyawan *
                  </label>
                  <input
                    required
                    disabled={empEditMode}
                    type="text"
                    value={empForm.id_karyawan}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, id_karyawan: e.target.value })
                    }
                    className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    required
                    type="text"
                    value={empForm.nama}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, nama: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jabatan *
                  </label>
                  <input
                    required
                    type="text"
                    value={empForm.jabatan}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, jabatan: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Departemen / Bidang *
                  </label>
                  <input
                    required
                    type="text"
                    value={empForm.departemen}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, departemen: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Level *
                  </label>
                  <select
                    required
                    value={empForm.level_id}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, level_id: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {data.levels.length === 0 ? (
                      <option value="">Belum ada level — buat di tab Level &amp; Toleransi</option>
                    ) : (
                      data.levels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.nama_level} ({l.toleransi_menit}m)
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Atasan (Manager)
                  </label>
                  <select
                    value={empForm.manager_id || ''}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, manager_id: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Tidak ada</option>
                    {managers
                      .filter((m) => m.id_karyawan !== empForm.id_karyawan)
                      .map((m) => (
                        <option key={m.id_karyawan} value={m.id_karyawan}>
                          {m.nama}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role Utama
                  </label>
                  <select
                    value={empForm.base_role}
                    onChange={(e) => {
                      const nextRole = e.target.value as RoleType;
                      setEmpForm({
                        ...empForm,
                        base_role: nextRole,
                        is_admin_event:
                          nextRole === 'gps_admin' ? false : empForm.is_admin_event,
                        is_gps_tracked:
                          nextRole === 'gps_admin' ? false : empForm.is_gps_tracked,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="employee">Karyawan</option>
                    <option value="manager">Manager</option>
                    <option value="admin_event">Admin Event</option>
                    <option value="gps_admin">Admin GPS / Pemantau Group</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email / Username *
                  </label>
                  <input
                    required
                    type="text"
                    value={empForm.email}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, email: e.target.value })
                    }
                    placeholder="nama@perusahaan.co.id"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    No. HP (Opsional)
                  </label>
                  <input
                    type="text"
                    value={empForm.no_hp || ''}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, no_hp: e.target.value })
                    }
                    placeholder="08123456789"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="emp-password-input"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    {empEditMode ? 'Password Baru (opsional)' : 'Password (min. 6 karakter) *'}
                  </label>
                  <input
                    id="emp-password-input"
                    required={!empEditMode}
                    minLength={empForm.password.trim() ? 6 : undefined}
                    type="password"
                    autoComplete="new-password"
                    value={empForm.password}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, password: e.target.value })
                    }
                    placeholder={
                      empEditMode
                        ? 'Kosongkan jika tidak diubah'
                        : 'Min. 6 karakter'
                    }
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status Akun *
                  </label>
                  <select
                    value={empForm.status_akun}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        status_akun: e.target.value as AccountStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Lokasi Absen yang Diizinkan
                </label>
                {data.locations.length === 0 ? (
                  <p className="text-xs text-slate-500 p-2.5 border border-dashed border-slate-200 rounded-lg bg-slate-50">
                    Belum ada lokasi kantor terdaftar. Tambahkan lokasi di tab Lokasi &amp; Radius agar dapat ditugaskan ke karyawan.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {data.locations.map((loc) => {
                      const checked = empForm.allowed_location_ids.includes(
                        loc.id
                      );
                      return (
                        <label
                          key={loc.id}
                          className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEmpForm((prev) => ({
                                ...prev,
                                allowed_location_ids: checked
                                  ? prev.allowed_location_ids.filter(
                                      (id) => id !== loc.id
                                    )
                                  : [...prev.allowed_location_ids, loc.id],
                              }))
                            }
                            className="w-4 h-4 rounded text-blue-600"
                          />
                          <span className="text-xs font-medium text-slate-800">
                            {loc.nama_lokasi}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div
                className={
                  empForm.base_role === 'gps_admin'
                    ? 'p-3 rounded-lg bg-blue-50/70 border border-blue-200'
                    : ''
                }
              >
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Hak Akses Pantau GPS Group (assigned_group_ids)
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setEmpForm((prev) => ({
                          ...prev,
                          monitored_group_ids: data.trackingGroups.map(
                            (g) => g.id
                          ),
                        }))
                      }
                      className="text-blue-600 hover:text-blue-700 font-medium"
                    >
                      Pilih Semua
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEmpForm((prev) => ({
                          ...prev,
                          monitored_group_ids: [],
                        }))
                      }
                      className="text-slate-500 hover:text-slate-800 font-medium"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
                {empForm.base_role === 'gps_admin' && (
                  <p className="text-[11px] text-blue-800 mb-2">
                    Akun dengan role Admin GPS hanya dapat melihat halaman GPS Monitoring (Live &amp; Historis) untuk group yang dicentang di bawah ini.
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.trackingGroups.map((grp) => {
                    const checked = (empForm.monitored_group_ids || []).includes(
                      grp.id
                    );
                    return (
                      <label
                        key={grp.id}
                        className="flex items-center gap-2 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEmpForm((prev) => {
                              const current = prev.monitored_group_ids || [];
                              return {
                                ...prev,
                                monitored_group_ids: checked
                                  ? current.filter((id) => id !== grp.id)
                                  : [...current, grp.id],
                              };
                            })
                          }
                          className="w-4 h-4 rounded text-blue-600"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-800 truncate">
                            {grp.nama_group}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {grp.tipe_konteks === 'event'
                              ? 'Event Khusus'
                              : 'Absensi Reguler'}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {empForm.base_role !== 'gps_admin' && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-800">
                      Pola Jam Kerja (work_type) *
                    </label>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEmpForm({ ...empForm, work_type: 'daily' })
                        }
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          empForm.work_type === 'daily'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Harian (Daily)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEmpForm({ ...empForm, work_type: 'shift' })
                        }
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          empForm.work_type === 'shift'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Shift
                      </button>
                    </div>
                  </div>

                  {empForm.work_type === 'shift' ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600">
                          Shift yang diizinkan (kosong = semua shift aktif):
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEmpForm((prev) => ({
                                ...prev,
                                allowed_shift_ids: data.shifts.map((s) => s.id),
                              }))
                            }
                            className="text-blue-600 hover:text-blue-700 font-medium"
                          >
                            Pilih Semua
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() =>
                              setEmpForm((prev) => ({
                                ...prev,
                                allowed_shift_ids: [],
                              }))
                            }
                            className="text-slate-500 hover:text-slate-800 font-medium"
                          >
                            Kosongkan
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {data.shifts.map((sh) => {
                          const checked = (
                            empForm.allowed_shift_ids || []
                          ).includes(sh.id);
                          return (
                            <label
                              key={sh.id}
                              className="flex items-center gap-2 p-2 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEmpForm((prev) => {
                                    const current =
                                      prev.allowed_shift_ids || [];
                                    return {
                                      ...prev,
                                      allowed_shift_ids: checked
                                        ? current.filter((id) => id !== sh.id)
                                        : [...current, sh.id],
                                    };
                                  })
                                }
                                className="w-4 h-4 rounded text-blue-600"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-800 truncate">
                                  {sh.nama_shift}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                  {sh.jam_masuk}–{sh.jam_keluar}
                                  {sh.lintas_hari ? ' (+1h)' : ''}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Jam masuk &amp; keluar per hari (Senin–Minggu) dapat disesuaikan pada menu Jadwal Karyawan.
                      </span>
                      {empEditMode && (
                        <button
                          type="button"
                          onClick={() => {
                            const id = empForm.id_karyawan;
                            setEmpModalOpen(false);
                            openEditSchedule(id);
                          }}
                          className="text-blue-600 hover:text-blue-700 font-semibold whitespace-nowrap"
                        >
                          Atur Jadwal Harian →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {empForm.base_role !== 'gps_admin' && (
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={empForm.is_gps_tracked}
                      onChange={(e) =>
                        setEmpForm({
                          ...empForm,
                          is_gps_tracked: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    <span className="text-xs font-medium text-slate-800">
                      Aktifkan Pelacakan GPS Berkala untuk karyawan ini (hanya karyawan terpilih yang dilacak saat hadir)
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={empForm.is_admin_event}
                      onChange={(e) =>
                        setEmpForm({
                          ...empForm,
                          is_admin_event: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    <span className="text-xs font-medium text-slate-800">
                      Tunjuk sebagai Admin Event (dapat mengelola & memantau event)
                    </span>
                  </label>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Karyawan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL AKUN ADMIN & ADMIN GPS */}
      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingAdmin
                  ? 'Edit Akun Admin / Admin GPS'
                  : 'Tambah Akun Admin / Admin GPS'}
              </h3>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveAdminUser}
              className="p-5 space-y-4 text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role Akun *
                  </label>
                  <select
                    value={adminForm.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as 'admin' | 'gps_admin';
                      setAdminForm((prev) => ({
                        ...prev,
                        role: nextRole,
                        jabatan:
                          nextRole === 'gps_admin' &&
                          (prev.jabatan === 'Administrator Sistem' ||
                            prev.jabatan === 'Administrator HR & Sistem')
                            ? 'Admin GPS / Pemantau Group'
                            : nextRole === 'admin' &&
                                prev.jabatan === 'Admin GPS / Pemantau Group'
                              ? 'Administrator Sistem'
                              : prev.jabatan,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="gps_admin">
                      Admin GPS / Pemantau Group
                    </option>
                    <option value="admin">Master Admin / Super Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Username Login *
                  </label>
                  <input
                    required
                    type="text"
                    value={adminForm.username}
                    onChange={(e) =>
                      setAdminForm({
                        ...adminForm,
                        username: e.target.value.replace(/\s+/g, ''),
                      })
                    }
                    placeholder="misal: gps.wilayah1"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    required
                    type="text"
                    value={adminForm.nama}
                    onChange={(e) =>
                      setAdminForm({ ...adminForm, nama: e.target.value })
                    }
                    placeholder="Contoh: Raka Pratama"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jabatan / Peran *
                  </label>
                  <input
                    required
                    type="text"
                    value={adminForm.jabatan}
                    onChange={(e) =>
                      setAdminForm({ ...adminForm, jabatan: e.target.value })
                    }
                    placeholder="Admin GPS / Pemantau Group"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Login *
                  </label>
                  <input
                    required
                    type="email"
                    value={adminForm.email}
                    onChange={(e) =>
                      setAdminForm({ ...adminForm, email: e.target.value })
                    }
                    placeholder="gps@perusahaan.co.id"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-password-input"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    {editingAdmin ? 'Password Baru (opsional)' : 'Password (min. 6 karakter) *'}
                  </label>
                  <input
                    id="admin-password-input"
                    required={!editingAdmin}
                    minLength={adminForm.password.trim() ? 6 : undefined}
                    type="password"
                    autoComplete="new-password"
                    value={adminForm.password}
                    onChange={(e) =>
                      setAdminForm({ ...adminForm, password: e.target.value })
                    }
                    placeholder={
                      editingAdmin
                        ? 'Kosongkan jika tidak diubah'
                        : 'Min. 6 karakter'
                    }
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status Akun *
                  </label>
                  <select
                    value={adminForm.status_akun}
                    onChange={(e) =>
                      setAdminForm({
                        ...adminForm,
                        status_akun: e.target.value as AccountStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              {adminForm.role === 'gps_admin' ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-800">
                      Group Tracking GPS yang Diberikan (assigned_group_ids)
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setAdminForm((prev) => ({
                            ...prev,
                            monitored_group_ids: data.trackingGroups.map(
                              (g) => g.id
                            ),
                          }))
                        }
                        className="text-blue-600 hover:text-blue-700 font-medium"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAdminForm((prev) => ({
                            ...prev,
                            monitored_group_ids: [],
                          }))
                        }
                        className="text-slate-500 hover:text-slate-800 font-medium"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Admin GPS hanya dapat memantau GPS Live &amp; Historis dari group yang dicentang di bawah ini.
                  </p>
                  {data.trackingGroups.length === 0 ? (
                    <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2.5">
                      Belum ada Tracking Group. Buat group terlebih dahulu pada tab Group Tracking GPS.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                      {data.trackingGroups.map((grp) => {
                        const checked = (
                          adminForm.monitored_group_ids || []
                        ).includes(grp.id);
                        return (
                          <label
                            key={grp.id}
                            className="flex items-center gap-2 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setAdminForm((prev) => {
                                  const current =
                                    prev.monitored_group_ids || [];
                                  return {
                                    ...prev,
                                    monitored_group_ids: checked
                                      ? current.filter((id) => id !== grp.id)
                                      : [...current, grp.id],
                                  };
                                })
                              }
                              className="w-4 h-4 rounded text-blue-600"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-800 truncate">
                                {grp.nama_group}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {grp.tipe_konteks === 'event'
                                  ? 'Event Khusus'
                                  : 'Absensi Reguler'}{' '}
                                · {grp.member_ids.length} anggota
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                  Akun <strong>Master Admin</strong> otomatis memiliki akses penuh ke seluruh menu sistem serta seluruh Tracking Group GPS.
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdminModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LEVEL */}
      {levelModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingLevel ? 'Edit Level Karyawan' : 'Tambah Level Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setLevelModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveLevel} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Level *
                </label>
                <input
                  required
                  type="text"
                  value={levelName}
                  onChange={(e) => setLevelName(e.target.value)}
                  placeholder="Contoh: Senior Staff"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Toleransi Keterlambatan (Menit) *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={levelTolerance}
                  onChange={(e) => setLevelTolerance(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLevelModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Level
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LOKASI */}
      {locModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingLoc ? 'Edit Master Lokasi' : 'Tambah Lokasi Absen'}
              </h3>
              <button
                type="button"
                onClick={() => setLocModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveLocation}
              className="p-5 space-y-4 text-sm overflow-y-auto"
            >
              <LocationMapPicker
                latitude={locForm.latitude}
                longitude={locForm.longitude}
                radiusMeter={parseInt(locForm.radius_meter, 10) || 150}
                accentColor="blue"
                onCoordinatesChange={({
                  lat,
                  lng,
                  suggestedName,
                  suggestedAddress,
                  source,
                }) => {
                  setLocForm((prev) => ({
                    ...prev,
                    latitude: lat.toFixed(6),
                    longitude: lng.toFixed(6),
                    nama_lokasi:
                      source === 'search' && !prev.nama_lokasi.trim() && suggestedName
                        ? suggestedName
                        : prev.nama_lokasi,
                    alamat:
                      source === 'search' && !prev.alamat.trim() && suggestedAddress
                        ? suggestedAddress
                        : prev.alamat,
                  }));
                }}
                onApplyPlaceDetails={({ name, address }) => {
                  setLocForm((prev) => ({
                    ...prev,
                    nama_lokasi: name || prev.nama_lokasi,
                    alamat: address || prev.alamat,
                  }));
                }}
                onRadiusChange={(r) =>
                  setLocForm((prev) => ({ ...prev, radius_meter: String(r) }))
                }
              />

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lokasi *
                </label>
                <input
                  required
                  type="text"
                  value={locForm.nama_lokasi}
                  onChange={(e) =>
                    setLocForm({ ...locForm, nama_lokasi: e.target.value })
                  }
                  placeholder="Contoh: Kantor Cabang Surabaya"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Lengkap *
                </label>
                <input
                  required
                  type="text"
                  value={locForm.alamat}
                  onChange={(e) =>
                    setLocForm({ ...locForm, alamat: e.target.value })
                  }
                  placeholder="Alamat gedung, jalan, kota..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Latitude *
                  </label>
                  <input
                    required
                    type="text"
                    value={locForm.latitude}
                    onChange={(e) =>
                      setLocForm({ ...locForm, latitude: e.target.value })
                    }
                    placeholder="-6.200000"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Longitude *
                  </label>
                  <input
                    required
                    type="text"
                    value={locForm.longitude}
                    onChange={(e) =>
                      setLocForm({ ...locForm, longitude: e.target.value })
                    }
                    placeholder="106.800000"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Radius (m) *
                  </label>
                  <input
                    required
                    type="number"
                    min={10}
                    value={locForm.radius_meter}
                    onChange={(e) =>
                      setLocForm({ ...locForm, radius_meter: e.target.value })
                    }
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {!editingLoc && (
                <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignNewLocToAll}
                    onChange={(e) => setAssignNewLocToAll(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600"
                  />
                  <span className="text-xs text-slate-700">
                    Otomatis izinkan lokasi baru ini untuk semua karyawan
                  </span>
                </label>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLocModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Lokasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL JADWAL KARYAWAN */}
      {scheduleModalEmpId && draftSchedule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Atur Jadwal Kerja:{' '}
                  {
                    data.employees.find(
                      (e) => e.id_karyawan === scheduleModalEmpId
                    )?.nama
                  }
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih pola harian per hari kerja atau pola shift operasional.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalEmpId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSchedule}
              className="p-5 space-y-4 text-sm"
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    applyScheduleTemplate(
                      'Jam Kerja Reguler Kantor',
                      'harian',
                      '08:00',
                      '17:00',
                      false
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Template Harian (08:00–17:00)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyScheduleTemplate(
                      'Harian Pagi (07:00–16:00)',
                      'harian',
                      '07:00',
                      '16:00',
                      false
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Template Harian (07:00–16:00)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyScheduleTemplate(
                      'Pola Shift Operasional',
                      'shift',
                      '07:00',
                      '15:00',
                      true
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                >
                  Ubah ke Pola Shift
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Pola Jadwal
                  </label>
                  <input
                    required
                    type="text"
                    value={draftSchedule.nama_pola}
                    onChange={(e) =>
                      setDraftSchedule({
                        ...draftSchedule,
                        nama_pola: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipe Pola Kerja
                  </label>
                  <select
                    value={draftSchedule.tipe}
                    onChange={(e) =>
                      setDraftSchedule({
                        ...draftSchedule,
                        tipe: e.target.value as 'harian' | 'shift',
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="harian">Harian (Per Hari Senin–Minggu)</option>
                    <option value="shift">Shift (Pilih Shift Saat Absen)</option>
                  </select>
                </div>
              </div>

              {draftSchedule.tipe === 'shift' ? (
                <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        Daftar Shift yang Diizinkan (allowed_shift_ids)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Jika tidak ada yang dicentang, karyawan dapat memilih seluruh shift aktif saat Check-In.
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftAllowedShiftIds(data.shifts.map((s) => s.id))
                        }
                        className="text-blue-600 hover:text-blue-700 font-medium"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setDraftAllowedShiftIds([])}
                        className="text-slate-500 hover:text-slate-800 font-medium"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {data.shifts.map((sh) => {
                      const checked = draftAllowedShiftIds.includes(sh.id);
                      return (
                        <label
                          key={sh.id}
                          className="flex items-center gap-2.5 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setDraftAllowedShiftIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== sh.id)
                                  : [...prev, sh.id]
                              )
                            }
                            className="w-4 h-4 rounded text-blue-600"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {sh.nama_shift}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                              {sh.jam_masuk} – {sh.jam_keluar}
                              {sh.lintas_hari ? ' (Lintas Hari)' : ''}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      Atur jam masuk dan jam keluar per hari (Senin–Minggu).
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyDaySchedule('senin', 'weekdays')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Salin Senin → Sen–Jum</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyDaySchedule('senin', 'all_active')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Salin Senin → Semua Aktif</span>
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-80 overflow-y-auto">
                    {ALL_DAYS.map((day: DayKey) => {
                      const row = draftSchedule.per_hari[day];
                      return (
                        <div
                          key={day}
                          className={`px-3.5 py-2.5 space-y-2 ${
                            !row.aktif ? 'bg-slate-50/80' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 w-36">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={row.aktif}
                                  onChange={(e) =>
                                    setDraftSchedule({
                                      ...draftSchedule,
                                      per_hari: {
                                        ...draftSchedule.per_hari,
                                        [day]: { ...row, aktif: e.target.checked },
                                      },
                                    })
                                  }
                                  className="w-4 h-4 rounded text-blue-600"
                                />
                                <span className="text-xs font-medium text-slate-800">
                                  {DAY_LABELS[day]}
                                </span>
                              </label>
                              {!row.aktif && (
                                <span className="text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                  Libur
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="time"
                                disabled={!row.aktif}
                                value={row.jam_masuk}
                                onChange={(e) =>
                                  setDraftSchedule({
                                    ...draftSchedule,
                                    per_hari: {
                                      ...draftSchedule.per_hari,
                                      [day]: { ...row, jam_masuk: e.target.value },
                                    },
                                  })
                                }
                                className="px-2.5 py-1 text-xs font-mono border border-slate-200 rounded disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <span className="text-slate-400 text-xs">s/d</span>
                              <input
                                type="time"
                                disabled={!row.aktif}
                                value={row.jam_pulang}
                                onChange={(e) =>
                                  setDraftSchedule({
                                    ...draftSchedule,
                                    per_hari: {
                                      ...draftSchedule.per_hari,
                                      [day]: { ...row, jam_pulang: e.target.value },
                                    },
                                  })
                                }
                                className="px-2.5 py-1 text-xs font-mono border border-slate-200 rounded disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <button
                                type="button"
                                disabled={!row.aktif}
                                onClick={() => copyDaySchedule(day, 'all_active')}
                                title={`Salin jam ${DAY_LABELS[day]} ke seluruh hari aktif lainnya`}
                                className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Salin
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalEmpId(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Jadwal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MASTER SHIFT */}
      {shiftModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingShift ? 'Edit Master Shift' : 'Tambah Master Shift'}
              </h3>
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveShift} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Shift *
                </label>
                <input
                  required
                  type="text"
                  value={shiftForm.nama_shift}
                  onChange={(e) =>
                    setShiftForm({ ...shiftForm, nama_shift: e.target.value })
                  }
                  placeholder="Contoh: Shift 1 / Pagi"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Masuk *
                  </label>
                  <input
                    required
                    type="time"
                    value={shiftForm.jam_masuk}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, jam_masuk: e.target.value })
                    }
                    className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Keluar *
                  </label>
                  <input
                    required
                    type="time"
                    value={shiftForm.jam_keluar}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, jam_keluar: e.target.value })
                    }
                    className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div
                className={`p-3 rounded-lg border text-xs ${
                  isShiftCrossDay(shiftForm.jam_masuk, shiftForm.jam_keluar)
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                Deteksi Lintas Hari:{' '}
                <strong>
                  {isShiftCrossDay(shiftForm.jam_masuk, shiftForm.jam_keluar)
                    ? 'Ya — Lintas Hari (+1 hari karena jam keluar < jam masuk)'
                    : 'Tidak — Selesai pada hari yang sama'}
                </strong>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keterangan (Opsional)
                </label>
                <input
                  type="text"
                  value={shiftForm.keterangan}
                  onChange={(e) =>
                    setShiftForm({ ...shiftForm, keterangan: e.target.value })
                  }
                  placeholder="Contoh: Operasional gudang malam"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShiftModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Shift
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL UBAH PASSWORD */}
      {passwordTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ubah Password Akun"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Ubah Password Akun
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {passwordTarget.record.nama} ({passwordTarget.record.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveCustomPassword}
              className="p-5 space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password Baru (min. 6 karakter) *
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  autoComplete="new-password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Masukkan password baru"
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ulangi Password Baru *
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Konfirmasi password baru"
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI GANDA PEMBERSIHAN DATA */}
      {resetFlow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Pembersihan Data"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-red-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  {resetFlow.step === 1
                    ? 'Konfirmasi Tahap 1: Peringatan'
                    : 'Konfirmasi Tahap 2: Verifikasi Akhir'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetFlow(null);
                  setResetConfirmText('');
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700 leading-relaxed">
              {resetFlow.step === 1 ? (
                <>
                  <p>
                    {resetFlow.mode === 'factory_reset'
                      ? 'Anda akan menghapus seluruh data master (lokasi, level, shift, jadwal, karyawan, akun admin/GPS, tracking group, event) dan seluruh riwayat transaksi secara permanen. Setelah itu sistem akan keluar ke halaman aktivasi awal.'
                      : 'Anda akan menghapus seluruh riwayat absensi reguler, absensi event, laporan lapangan, dan titik jejak GPS. Data master perusahaan dan akun karyawan tetap dipertahankan.'}
                  </p>
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResetFlow(null);
                        setResetConfirmText('');
                      }}
                      className="px-4 py-2 font-medium text-slate-700 border border-slate-200 rounded-lg"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setResetFlow({ ...resetFlow, step: 2 })
                      }
                      className="px-4 py-2 font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700"
                    >
                      Lanjut ke Verifikasi Akhir
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Untuk mengeksekusi tindakan permanen ini, ketik{' '}
                    <strong className="font-mono text-red-700">
                      KONFIRMASI RESET
                    </strong>{' '}
                    pada kolom di bawah ini:
                  </p>
                  <input
                    type="text"
                    value={resetConfirmText}
                    onChange={(e) => setResetConfirmText(e.target.value)}
                    placeholder="KONFIRMASI RESET"
                    className="w-full px-3 py-2 font-mono text-xs border border-red-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResetFlow(null);
                        setResetConfirmText('');
                      }}
                      className="px-4 py-2 font-medium text-slate-700 border border-slate-200 rounded-lg"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={
                        resetConfirmText.trim().toUpperCase() !==
                        'KONFIRMASI RESET'
                      }
                      onClick={handleConfirmCompanyReset}
                      className="px-4 py-2 font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Eksekusi Permanen
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI RESET PASSWORD ADMIN AWAL KE DEFAULT */}
      {confirmDefaultPassModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Reset Password Admin Default"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-amber-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Reset Password Admin Default
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDefaultPassModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700 leading-relaxed">
              <p>
                Tindakan ini akan mengatur ulang password akun awal (
                <strong className="font-mono">
                  @{DEFAULT_MASTER_ADMIN_USERNAME}
                </strong>
                ) kembali ke password bootstrap standar (
                <strong className="font-mono">
                  {DEFAULT_MASTER_ADMIN_PASSWORD}
                </strong>
                ).
              </p>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                <strong>Peringatan Keamanan:</strong> Gunakan opsi ini hanya saat pengujian atau setup awal. Segera ubah kembali ke password yang kuat sebelum aplikasi dipakai di lingkungan produksi.
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDefaultPassModal(false)}
                  className="px-4 py-2 font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={bootstrapBusy !== null}
                  onClick={async () => {
                    setBootstrapBusy('reset_default_pass');
                    try {
                      await resetDefaultAdminPassword();
                      setConfirmDefaultPassModal(false);
                    } finally {
                      setBootstrapBusy(null);
                    }
                  }}
                  className="px-4 py-2 font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-60"
                >
                  {bootstrapBusy === 'reset_default_pass'
                    ? 'Memproses...'
                    : 'Ya, Reset ke Default'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <BulkImportEmployeesModal
        isOpen={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
      />
    </div>
  );
};
