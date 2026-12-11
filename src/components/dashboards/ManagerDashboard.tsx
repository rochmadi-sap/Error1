import React, { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Radio,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAttendance } from '../../context/AttendanceContext';
import {
  Employee,
  FieldReport,
  ReportCategory,
  ReportResolutionStatus,
  ReportStatus,
} from '../../types/attendance';
import {
  canUserUpdateReportResolution,
  deriveAttendanceStatus,
  evaluateCheckOutComparison,
  evaluateMonthlyAttendanceSummary,
  exportToCSV,
  formatDistanceMeters,
  formatRecordWorkPattern,
  formatTanggalID,
  getFieldReportPhotos,
  getTodayDateKey,
} from '../../utils/attendanceUtils';
import { CaptureMode } from '../AttendanceCaptureModal';
import { FieldReportDetailModal } from '../FieldReportDetailModal';
import { FieldReportPhotoGallery } from '../FieldReportPhotoGallery';
import {
  getAttendanceStatusBadge,
  getRadiusStatusTone,
  getResolutionStatusBadge,
  getTimeStatusTone,
  StatusIndicator,
} from '../StatusText';
import { EmployeeDashboard } from './EmployeeDashboard';

interface ManagerDashboardProps {
  onOpenCapture: (mode: CaptureMode) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  onOpenCapture,
}) => {
  const {
    data,
    currentUser,
    currentAdmin,
    activeRole,
    setPhotoPreview,
    updateFieldReportResolutionStatus,
    verifyDinasLuar,
    submitLeaveStatus,
    trackingEnabled,
    isTrackingEligible,
    activeTrackingContext,
    employeeScheduleEvaluation,
    gpsAdaptiveConfig,
    gpsMotionState,
    hasCheckedOutToday,
  } = useAttendance();
  const [mainTab, setMainTab] = useState<
    'attendance' | 'reports' | 'my_attendance'
  >('attendance');

  // Filter Absensi Tim
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateKey());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    getTodayDateKey().slice(0, 7)
  );
  const [roleGroupFilter, setRoleGroupFilter] = useState<string>('Semua');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [leaveTargetEmp, setLeaveTargetEmp] = useState<Employee | null>(null);
  const [leaveStatus, setLeaveStatus] = useState<'Izin' | 'Sakit'>('Izin');
  const [leaveNote, setLeaveNote] = useState('');

  // Filter Laporan Bawahan
  const [reportSearch, setReportSearch] = useState<string>('');
  const [reportCategoryFilter, setReportCategoryFilter] = useState<
    'Semua' | ReportCategory
  >('Semua');
  const [reportStatusFilter, setReportStatusFilter] = useState<
    'Semua' | ReportStatus
  >('Semua');
  const [reportResolutionFilter, setReportResolutionFilter] = useState<
    'Semua' | ReportResolutionStatus
  >('Semua');
  const [reportDateFilter, setReportDateFilter] = useState<string>('');
  const [selectedReport, setSelectedReport] = useState<FieldReport | null>(
    null
  );

  if (!currentUser) return null;

  const subordinates = data.employees.filter(
    (emp) => emp.manager_id === currentUser.id_karyawan
  );
  const subordinateIds = subordinates.map((s) => s.id_karyawan);

  const roleGroupOptions = Array.from(
    new Set(subordinates.map((e) => e.jabatan))
  );

  const modeFilteredSubordinates = subordinates.filter((emp) => {
    if (roleGroupFilter !== 'Semua') {
      const matchesJabatan = emp.jabatan === roleGroupFilter;
      const matchesDept = emp.departemen.includes(roleGroupFilter);
      if (!matchesJabatan && !matchesDept) return false;
    }
    return true;
  });

  const filteredSubordinates = modeFilteredSubordinates.filter(
    (emp) =>
      emp.nama.toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
      emp.jabatan.toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
      emp.departemen.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  // Hitung ringkasan status tim pada tanggal terpilih
  const summary = modeFilteredSubordinates.reduce(
    (acc, emp) => {
      const rec = data.regularAttendances.find(
        (r) => r.employee_id === emp.id_karyawan && r.tanggal === selectedDate
      );
      const st = deriveAttendanceStatus(rec);
      if (st === 'Belum Absen') {
        acc.belumAbsen += 1;
      } else if (st === 'Izin' || st === 'Sakit') {
        acc.izinSakit += 1;
      } else if (st === 'Dinas Luar') {
        acc.dinasLuar += 1;
        acc.hadir += 1;
      } else if (st === 'Terlambat') {
        acc.hadir += 1;
        acc.terlambat += 1;
      } else {
        acc.hadir += 1;
      }
      if (rec?.check_in_radius_status === 'Di Luar Radius' && !rec.is_dinas_luar) {
        acc.luarRadius += 1;
      }
      return acc;
    },
    {
      total: modeFilteredSubordinates.length,
      hadir: 0,
      terlambat: 0,
      izinSakit: 0,
      dinasLuar: 0,
      belumAbsen: 0,
      luarRadius: 0,
    }
  );

  const monthlySummaryRows = evaluateMonthlyAttendanceSummary(
    filteredSubordinates,
    data.regularAttendances,
    selectedMonth
  );

  const handleExportMonthlyCSV = () => {
    exportToCSV(
      `rekap-bulanan-tim-${selectedMonth}.csv`,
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
      monthlySummaryRows.map((row) => [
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

  const handleSaveQuickLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveTargetEmp) return;
    const res = submitLeaveStatus({
      employeeId: leaveTargetEmp.id_karyawan,
      status: leaveStatus,
      note: leaveNote,
      tanggal: selectedDate,
    });
    if (res.ok) {
      setLeaveTargetEmp(null);
      setLeaveNote('');
    }
  };

  // Laporan milik bawahan langsung atau yang diteruskan ke Manager ini
  const subordinateReports = data.fieldReports
    .filter(
      (rep) =>
        rep.manager_id === currentUser.id_karyawan ||
        subordinateIds.includes(rep.employee_id) ||
        (rep.recipient_ids || []).includes(currentUser.id_karyawan)
    )
    .sort((a, b) => b.created_iso.localeCompare(a.created_iso));

  const isUnreadForManager = (r: FieldReport) =>
    r.status === 'Belum Dibaca' ||
    !(r.read_by_ids || [r.employee_id]).includes(currentUser.id_karyawan);

  const unreadReportsCount = subordinateReports.filter(isUnreadForManager).length;

  const resolutionCounts = {
    Terbuka: subordinateReports.filter(
      (r) => (r.resolution_status || 'Terbuka') === 'Terbuka'
    ).length,
    'Sedang Diproses': subordinateReports.filter(
      (r) => r.resolution_status === 'Sedang Diproses'
    ).length,
    Selesai: subordinateReports.filter((r) => r.resolution_status === 'Selesai')
      .length,
  };

  const filteredReports = subordinateReports.filter((rep) => {
    const emp = data.employees.find((e) => e.id_karyawan === rep.employee_id);
    if (
      reportSearch &&
      !emp?.nama.toLowerCase().includes(reportSearch.toLowerCase().trim()) &&
      !rep.title.toLowerCase().includes(reportSearch.toLowerCase().trim())
    ) {
      return false;
    }
    if (
      reportCategoryFilter !== 'Semua' &&
      rep.kategori !== reportCategoryFilter
    ) {
      return false;
    }
    if (reportStatusFilter !== 'Semua' && rep.status !== reportStatusFilter) {
      return false;
    }
    if (
      reportResolutionFilter !== 'Semua' &&
      (rep.resolution_status || 'Terbuka') !== reportResolutionFilter
    ) {
      return false;
    }
    if (reportDateFilter && rep.tanggal !== reportDateFilter) {
      return false;
    }
    return true;
  });

  const todayKey = getTodayDateKey();
  const myTodayRecord = data.regularAttendances.find(
    (r) => r.employee_id === currentUser.id_karyawan && r.tanggal === todayKey
  );
  const myHasCheckedIn = Boolean(myTodayRecord?.check_in_time);
  const myHasCheckedOut = Boolean(myTodayRecord?.check_out_time);

  return (
    <div className="space-y-6">
      {/* Tab Utama Manager */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Dashboard Manager · {currentUser.departemen}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            {mainTab === 'attendance'
              ? 'Pemantauan Tim Langsung'
              : mainTab === 'reports'
                ? 'Laporan Aktivitas & Insiden Bawahan'
                : 'Presensi, Event & Laporan Pribadi'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start xl:self-auto">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setMainTab('attendance')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mainTab === 'attendance'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Absensi & Event Tim
            </button>
            <button
              type="button"
              onClick={() => setMainTab('reports')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mainTab === 'reports'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Laporan Bawahan</span>
              {unreadReportsCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold text-white bg-red-600 rounded tabular-nums">
                  {unreadReportsCount} baru
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMainTab('my_attendance')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mainTab === 'my_attendance'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Absensi & Aktivitas Saya
            </button>
          </div>

          {mainTab !== 'my_attendance' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {currentUser.is_gps_tracked && (
                <button
                  type="button"
                  onClick={() => setMainTab('my_attendance')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    hasCheckedOutToday && !activeTrackingContext
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : !isTrackingEligible
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : employeeScheduleEvaluation?.status ===
                              'paused_out_of_schedule' || !trackingEnabled
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : gpsMotionState === 'stationary'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                  title="Buka panel detail Tracking GPS saya"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>
                    {hasCheckedOutToday && !activeTrackingContext
                      ? 'GPS: Nonaktif (Sudah Check-Out)'
                      : !isTrackingEligible
                        ? 'GPS: Nonaktif'
                        : employeeScheduleEvaluation?.status ===
                            'paused_out_of_schedule'
                          ? 'GPS: Dijeda Jadwal'
                          : !trackingEnabled
                            ? 'GPS: Dijeda Manual'
                            : gpsMotionState === 'moving'
                              ? `GPS: Aktif - Mode Gerak (${gpsAdaptiveConfig.movingIntervalSec} dtk)`
                              : `GPS: Aktif - Mode Diam (${gpsAdaptiveConfig.stationaryIntervalSec} dtk)`}
                  </span>
                </button>
              )}

              {!myHasCheckedIn ? (
                <button
                  type="button"
                  onClick={() => onOpenCapture({ type: 'regular_in' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Absen Masuk</span>
                </button>
              ) : !myHasCheckedOut ? (
                <button
                  type="button"
                  onClick={() => onOpenCapture({ type: 'regular_out' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Absen Pulang</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMainTab('my_attendance')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Absen Hari Ini Lengkap</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {mainTab === 'my_attendance' ? (
        <EmployeeDashboard onOpenCapture={onOpenCapture} />
      ) : mainTab === 'attendance' ? (
        <>
          {/* Filter Bar Absensi */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('daily')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'daily'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pemantauan Harian
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('monthly')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'monthly'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rekap Bulanan
                </button>
              </div>

              <select
                value={roleGroupFilter}
                onChange={(e) => setRoleGroupFilter(e.target.value)}
                aria-label="Filter jabatan"
                className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600 max-w-[230px]"
              >
                <option value="Semua">Jabatan: Semua</option>
                {roleGroupOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {viewMode === 'daily' ? (
                <label className="relative flex items-center">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                    aria-label="Filter tanggal tim"
                  />
                </label>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                    aria-label="Pilih bulan rekap"
                  />
                  <button
                    type="button"
                    onClick={handleExportMonthlyCSV}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV / Excel</span>
                  </button>
                </div>
              )}

              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nama atau jabatan..."
                  className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 w-48 sm:w-56"
                />
              </div>
            </div>
          </div>

          {viewMode === 'daily' ? (
            <>
              {/* KPI Ringkasan Tim */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Total Anggota Tim
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {summary.total}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Hadir &amp; Dinas Luar ({formatTanggalID(selectedDate)})
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {summary.hadir}{' '}
                    {summary.dinasLuar > 0 && (
                      <span className="text-xs font-medium text-blue-700">
                        ({summary.dinasLuar} Dinas Luar)
                      </span>
                    )}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Terlambat
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                    {summary.terlambat}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Izin/Sakit · Belum Absen
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {summary.izinSakit}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      izin/sakit · {summary.belumAbsen} belum
                    </span>
                    {summary.luarRadius > 0 && (
                      <span className="text-xs font-normal text-red-600">
                        {' '}
                        · {summary.luarRadius} luar
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Daftar Bawahan Langsung */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Status Absensi &amp; Event Tim ({filteredSubordinates.length})
                  </h2>
                  <span className="text-xs text-slate-500">
                    Tanggal: {formatTanggalID(selectedDate)}
                  </span>
                </div>

                {subordinates.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Users className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-medium text-slate-700">
                      Anda belum memiliki bawahan langsung yang ditugaskan.
                    </p>
                    <p className="text-xs text-slate-500">
                      Penugasan atasan (manager_id) dikelola oleh Super Admin pada menu Data Karyawan.
                    </p>
                  </div>
                ) : filteredSubordinates.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Tidak ada anggota tim yang sesuai dengan filter saat ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Anggota Tim</th>
                          <th className="py-3 px-4">Pola Kerja &amp; Jadwal</th>
                          <th className="py-3 px-4">Absen Masuk / Pulang</th>
                          <th className="py-3 px-4">Status, Lokasi &amp; Verifikasi</th>
                          <th className="py-3 px-4">Bukti Selfie</th>
                          <th className="py-3 px-4">Keikutsertaan Event</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredSubordinates.map((emp) => {
                          const rec = data.regularAttendances.find(
                            (r) =>
                              r.employee_id === emp.id_karyawan &&
                              r.tanggal === selectedDate
                          );
                          const level = data.levels.find(
                            (l) => l.id === emp.level_id
                          );
                          const sched = data.schedules.find(
                            (s) => s.employee_id === emp.id_karyawan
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
                            rec?.check_out_time && rec?.jam_pulang_jadwal
                              ? evaluateCheckOutComparison(
                                  rec.check_out_time,
                                  rec.jam_pulang_jadwal
                                )
                              : null;
                          const eventsOnDate = data.events.filter(
                            (ev) =>
                              ev.tanggal === selectedDate &&
                              ev.participant_ids.includes(emp.id_karyawan)
                          );

                          return (
                            <tr
                              key={emp.id_karyawan}
                              className="hover:bg-slate-50/70"
                            >
                              <td className="py-3.5 px-4 align-top">
                                <div className="font-semibold text-slate-900">
                                  {emp.nama}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {emp.jabatan} · {level?.nama_level || '-'}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top">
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

                              <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                {rec?.check_in_time ? (
                                  <div className="space-y-0.5 font-mono text-xs tabular-nums">
                                    <div>
                                      <span className="text-slate-500">
                                        Masuk:{' '}
                                      </span>
                                      <span className="font-semibold text-slate-900">
                                        {rec.check_in_time}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-500">
                                        Pulang:{' '}
                                      </span>
                                      <span className="text-slate-800">
                                        {rec.check_out_time || 'Belum pulang'}
                                      </span>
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
                                  </div>
                                ) : isLeave ? (
                                  <StatusIndicator
                                    label={statusBadge.label}
                                    tone={statusBadge.tone}
                                    icon={statusBadge.icon}
                                  />
                                ) : (
                                  <div className="space-y-1.5">
                                    <StatusIndicator
                                      label="Belum Absen"
                                      tone="neutral"
                                      icon="x"
                                    />
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setLeaveTargetEmp(emp);
                                          setLeaveStatus('Izin');
                                          setLeaveNote('');
                                        }}
                                        className="text-[11px] font-medium text-blue-600 hover:text-blue-700 underline"
                                      >
                                        Catat Izin / Sakit
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top">
                                {rec ? (
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <StatusIndicator
                                        label={statusBadge.label}
                                        tone={statusBadge.tone}
                                        icon={statusBadge.icon}
                                      />
                                      {rec.check_in_time_status &&
                                        !rec.is_dinas_luar &&
                                        !isLeave && (
                                          <span className="text-[11px] text-slate-500">
                                            {rec.check_in_time_status}
                                          </span>
                                        )}
                                    </div>

                                    {isLeave ? (
                                      <div className="text-xs text-slate-700 max-w-xs">
                                        {rec.leave_note || '-'}
                                      </div>
                                    ) : rec.is_dinas_luar ? (
                                      <div className="space-y-1 text-xs max-w-xs">
                                        <div className="font-medium text-slate-900">
                                          {rec.dinas_luar_location_label ||
                                            rec.check_in_location_name}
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
                                                verified:
                                                  !rec.dinas_luar_verified,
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
                                                : 'Verifikasi Tugas Luar'}
                                            </span>
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <>
                                        <div className="text-xs text-slate-600">
                                          {rec.check_in_location_name} ·{' '}
                                          <span className="font-mono tabular-nums">
                                            {formatDistanceMeters(
                                              rec.check_in_distance_m
                                            )}
                                          </span>
                                        </div>
                                        {rec.check_in_radius_status && (
                                          <div>
                                            <StatusIndicator
                                              label={rec.check_in_radius_status}
                                              tone={getRadiusStatusTone(
                                                rec.check_in_radius_status
                                              )}
                                              icon="map"
                                            />
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-slate-400">-</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                {rec?.check_in_photo ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPhotoPreview({
                                        title: isLeave
                                          ? `Lampiran ${derived} · ${emp.nama}`
                                          : rec.is_dinas_luar
                                            ? `Bukti Dinas Luar · ${emp.nama}`
                                            : `Bukti Absen · ${emp.nama}`,
                                        subtitle: `${emp.jabatan} · ${formatTanggalID(selectedDate)}`,
                                        photoUrl: rec.check_in_photo!,
                                        waktu: rec.check_in_time || '-',
                                        lokasi:
                                          rec.dinas_luar_location_label ||
                                          rec.check_in_location_name ||
                                          '-',
                                        jarakM: rec.check_in_distance_m,
                                        radiusStatus:
                                          rec.check_in_radius_status,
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
                                    className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                                  >
                                    <img
                                      src={rec.check_in_photo}
                                      alt={`Selfie ${emp.nama}`}
                                      referrerPolicy="no-referrer"
                                      className="w-7 h-7 rounded object-cover"
                                    />
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Lihat</span>
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    Belum ada foto
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top">
                                {eventsOnDate.length === 0 ? (
                                  <span className="text-xs text-slate-400">
                                    Tidak terdaftar event
                                  </span>
                                ) : (
                                  <div className="space-y-1.5">
                                    {eventsOnDate.map((ev) => {
                                      const evLog = data.eventAttendances.find(
                                        (ea) =>
                                          ea.event_id === ev.id &&
                                          ea.employee_id === emp.id_karyawan
                                      );
                                      return (
                                        <div
                                          key={ev.id}
                                          className="text-xs space-y-0.5"
                                        >
                                          <div className="font-medium text-slate-800">
                                            {ev.nama_event}
                                          </div>
                                          {evLog ? (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <StatusIndicator
                                                label={`${evLog.time_status} (${evLog.check_in_time})`}
                                                tone={getTimeStatusTone(
                                                  evLog.time_status
                                                )}
                                                icon="check"
                                              />
                                            </div>
                                          ) : (
                                            <span className="text-amber-700 font-medium">
                                              Terdaftar · Belum hadir
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : (
            /* REKAP BULANAN TIM */
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Rekap Kehadiran Bulanan ({monthlySummaryRows.length} Anggota)
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  Periode: {selectedMonth}
                </span>
              </div>
              {monthlySummaryRows.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Tidak ada anggota tim yang cocok dengan filter saat ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Anggota Tim</th>
                        <th className="py-3 px-4 text-center">Hadir</th>
                        <th className="py-3 px-4 text-center">Terlambat</th>
                        <th className="py-3 px-4 text-center">Izin</th>
                        <th className="py-3 px-4 text-center">Sakit</th>
                        <th className="py-3 px-4 text-center">Dinas Luar</th>
                        <th className="py-3 px-4 text-center">Total Hari</th>
                        <th className="py-3 px-4 text-right">% Kehadiran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {monthlySummaryRows.map((row) => (
                          <tr
                            key={row.employee.id_karyawan}
                            className="hover:bg-slate-50/70"
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {row.employee.nama}
                              </div>
                              <div className="text-xs text-slate-500">
                                {row.employee.jabatan} · {row.employee.departemen}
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
            </section>
          )}
        </>
      ) : (
        /* TAB LAPORAN BAWAHAN */
        <div className="space-y-4">
          {/* Filter Bar Laporan */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Cari Bawahan / Judul
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Nama atau judul laporan..."
                  className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Kategori
              </label>
              <select
                value={reportCategoryFilter}
                onChange={(e) =>
                  setReportCategoryFilter(
                    e.target.value as 'Semua' | ReportCategory
                  )
                }
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
              >
                <option value="Semua">Semua Kategori</option>
                <option value="Kunjungan Pelanggan">Kunjungan Pelanggan</option>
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
                value={reportStatusFilter}
                onChange={(e) =>
                  setReportStatusFilter(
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
                value={reportResolutionFilter}
                onChange={(e) =>
                  setReportResolutionFilter(
                    e.target.value as 'Semua' | ReportResolutionStatus
                  )
                }
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
              >
                <option value="Semua">
                  Semua ({subordinateReports.length})
                </option>
                <option value="Terbuka">
                  Terbuka ({resolutionCounts.Terbuka})
                </option>
                <option value="Sedang Diproses">
                  Sedang Diproses ({resolutionCounts['Sedang Diproses']})
                </option>
                <option value="Selesai">
                  Selesai ({resolutionCounts.Selesai})
                </option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-500">
                  Tanggal
                </label>
                {reportDateFilter && (
                  <button
                    type="button"
                    onClick={() => setReportDateFilter('')}
                    className="text-xs text-blue-600 hover:text-blue-700"
                  >
                    Semua tanggal
                  </button>
                )}
              </div>
              <input
                type="date"
                value={reportDateFilter}
                onChange={(e) => setReportDateFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Daftar Laporan Lapangan ({filteredReports.length})
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
                  <span className="px-2 py-0.5 rounded border bg-red-50 text-red-700 border-red-200">
                    Terbuka: {resolutionCounts.Terbuka}
                  </span>
                  <span className="px-2 py-0.5 rounded border bg-blue-50 text-blue-700 border-blue-200">
                    Sedang Diproses: {resolutionCounts['Sedang Diproses']}
                  </span>
                  <span className="px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                    Selesai: {resolutionCounts.Selesai}
                  </span>
                </div>
              </div>
              <span className="text-xs text-slate-500">
                {unreadReportsCount} belum dibaca / ada update
              </span>
            </div>

            {filteredReports.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  Tidak ada laporan bawahan yang sesuai filter.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredReports.map((rep) => {
                  const emp = data.employees.find(
                    (e) => e.id_karyawan === rep.employee_id
                  );
                  const repManager = data.employees.find(
                    (e) => e.id_karyawan === rep.manager_id
                  );
                  const extraRecipients = (rep.recipient_ids || [])
                    .map((id) => data.employees.find((e) => e.id_karyawan === id))
                    .filter((e): e is NonNullable<typeof e> => Boolean(e));
                  const replies = rep.replies || [];
                  const latestReply =
                    replies.length > 0
                      ? [...replies].sort((a, b) =>
                          b.created_iso.localeCompare(a.created_iso)
                        )[0]
                      : null;
                  const unread = isUnreadForManager(rep);
                  const isForwardedOutsideTeam =
                    rep.manager_id !== currentUser.id_karyawan &&
                    !subordinateIds.includes(rep.employee_id) &&
                    (rep.recipient_ids || []).includes(currentUser.id_karyawan);
                  const resolutionBadge = getResolutionStatusBadge(
                    rep.resolution_status
                  );
                  const canUpdateResolution = canUserUpdateReportResolution({
                    report: rep,
                    currentUser,
                    currentAdmin,
                    activeRole,
                    employees: data.employees,
                  });

                  const reportPhotos = getFieldReportPhotos(rep);

                  return (
                    <div
                      key={rep.id}
                      className={`p-4 sm:p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-slate-50/70 ${
                        unread ? 'bg-blue-50/25' : ''
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row items-start gap-4 min-w-0">
                        <FieldReportPhotoGallery
                          photos={reportPhotos}
                          title={rep.title}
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

                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-900">
                              {emp?.nama || rep.employee_id}
                            </span>
                            {isForwardedOutsideTeam && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                                Diteruskan ke Anda
                              </span>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">
                              {rep.kategori}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatTanggalID(rep.tanggal)} {rep.waktu}
                            </span>
                            {unread && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-600 text-white rounded">
                                Baru / Update
                              </span>
                            )}
                          </div>

                          <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                            {rep.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-2">
                            {rep.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                              <UserCheck className="w-3 h-3 text-slate-500" />
                              <span>
                                Atasan: {repManager ? repManager.nama : '-'}
                              </span>
                            </span>
                            {extraRecipients.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 border border-blue-200 rounded text-blue-800">
                                <Users className="w-3 h-3 text-blue-600" />
                                <span>
                                  Penerima:{' '}
                                  {extraRecipients.map((r) => r.nama).join(', ')}
                                </span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-xs pt-0.5">
                            <a
                              href={`https://www.google.com/maps?q=${rep.lat},${rep.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 font-mono hover:text-blue-700 tabular-nums"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>
                                {rep.lat.toFixed(5)}, {rep.lng.toFixed(5)}
                              </span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                              <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                              <span className="font-mono tabular-nums">
                                {replies.length > 0
                                  ? `${replies.length} balasan`
                                  : rep.manager_note
                                    ? '1 balasan'
                                    : '0 balasan'}
                              </span>
                            </span>
                            {latestReply ? (
                              <span className="inline-flex items-center gap-1 text-slate-600 truncate max-w-sm">
                                <span className="font-semibold text-slate-800">
                                  {latestReply.sender_name}:
                                </span>
                                <span className="truncate">
                                  {latestReply.message}
                                </span>
                              </span>
                            ) : (
                              rep.manager_note && (
                                <span className="inline-flex items-center gap-1 text-slate-600 truncate max-w-xs">
                                  <span>Catatan: {rep.manager_note}</span>
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-end sm:items-end justify-between gap-2 shrink-0">
                        <div className="flex flex-wrap sm:flex-col items-end gap-1.5">
                          <StatusIndicator
                            label={resolutionBadge.label}
                            tone={resolutionBadge.tone}
                            icon={resolutionBadge.icon}
                          />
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
                        </div>

                        {canUpdateResolution && (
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
                            className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md bg-white text-slate-800 focus:outline-none focus:border-blue-600"
                          >
                            <option value="Terbuka">Status: Terbuka</option>
                            <option value="Sedang Diproses">
                              Status: Sedang Diproses
                            </option>
                            <option value="Selesai">Status: Selesai</option>
                          </select>
                        )}

                        {rep.status_updated_by && (
                          <div className="text-[11px] text-slate-500 text-right font-mono tabular-nums">
                            Diperbarui: {rep.status_updated_by}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setSelectedReport(rep)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail & Balas</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {leaveTargetEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Catat Izin / Sakit: {leaveTargetEmp.nama}
                </h3>
                <p className="text-xs text-slate-500">
                  Tanggal: {formatTanggalID(selectedDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeaveTargetEmp(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveQuickLeave} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                {(['Izin', 'Sakit'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setLeaveStatus(opt)}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                      leaveStatus === opt
                        ? opt === 'Izin'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-red-600 text-white border-red-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keterangan *
                </label>
                <textarea
                  required
                  rows={3}
                  value={leaveNote}
                  onChange={(e) => setLeaveNote(e.target.value)}
                  placeholder="Alasan izin atau keterangan sakit..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLeaveTargetEmp(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FieldReportDetailModal
        report={selectedReport}
        canReview={true}
        onClose={() => setSelectedReport(null)}
      />
    </div>
  );
};
