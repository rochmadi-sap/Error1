import React, { useState } from 'react';
import {
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  FileText,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Navigation,
  Plus,
  Radio,
  RefreshCw,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAttendance } from '../../context/AttendanceContext';
import { FieldReport, ReportResolutionStatus } from '../../types/attendance';
import {
  canUserUpdateReportResolution,
  deriveAttendanceStatus,
  evaluateAllowedLocations,
  evaluateCheckOutComparison,
  formatDistanceMeters,
  formatRecordWorkPattern,
  formatTanggalID,
  formatTimeHHMMSS,
  getAllowedShiftsForEmployee,
  getEffectiveScheduleForDate,
  getEffectiveWorkType,
  getFieldReportPhotos,
  getTodayDateKey,
  suggestClosestShift,
} from '../../utils/attendanceUtils';
import { CaptureMode } from '../AttendanceCaptureModal';
import { FieldReportDetailModal } from '../FieldReportDetailModal';
import { FieldReportModal } from '../FieldReportModal';
import { FieldReportPhotoGallery } from '../FieldReportPhotoGallery';
import {
  getAttendanceStatusBadge,
  getRadiusStatusTone,
  getResolutionStatusBadge,
  getTimeStatusTone,
  StatusIndicator,
} from '../StatusText';

interface EmployeeDashboardProps {
  onOpenCapture: (mode: CaptureMode) => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  onOpenCapture,
}) => {
  const {
    data,
    currentUser,
    currentAdmin,
    activeRole,
    setPhotoPreview,
    trackingEnabled,
    setTrackingEnabled,
    gpsAdaptiveConfig,
    gpsMotionState,
    activeGpsIntervalSec,
    lastGpsDistanceDeltaM,
    lastGpsError,
    hasCheckedOutToday,
    isTrackingEligible,
    activeTrackingContext,
    employeeScheduleEvaluation,
    sendCurrentGpsPoint,
    submitLeaveStatus,
    updateFieldReportResolutionStatus,
    showToast,
  } = useAttendance();
  const [mainTab, setMainTab] = useState<'attendance' | 'reports'>(
    'attendance'
  );
  const [historyTab, setHistoryTab] = useState<'regular' | 'event'>('regular');
  const [reportFilterTab, setReportFilterTab] = useState<
    'all' | 'mine' | 'forwarded'
  >('all');
  const [resolutionFilter, setResolutionFilter] = useState<
    'Semua' | ReportResolutionStatus
  >('Semua');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<FieldReport | null>(
    null
  );
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveStatus, setLeaveStatus] = useState<'Izin' | 'Sakit'>('Izin');
  const [leaveNote, setLeaveNote] = useState('');
  const [leavePhoto, setLeavePhoto] = useState('');
  const [sendingGps, setSendingGps] = useState(false);
  const [gpsPanelOpen, setGpsPanelOpen] = useState(false);
  const [allowedLocationsOpen, setAllowedLocationsOpen] = useState(false);
  const [deviceCoords, setDeviceCoords] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    updatedAt: string;
    source: 'gps' | 'track';
  } | null>(null);
  const [checkingCoords, setCheckingCoords] = useState(false);
  const [coordsHint, setCoordsHint] = useState<string>('');

  if (!currentUser) return null;

  const today = getTodayDateKey();
  const now = new Date();

  const userLevel = data.levels.find((l) => l.id === currentUser.level_id);
  const userSchedule = data.schedules.find(
    (s) => s.employee_id === currentUser.id_karyawan
  );
  const effectiveWorkType = getEffectiveWorkType(currentUser, userSchedule);
  const allowedShifts = getAllowedShiftsForEmployee(currentUser, data.shifts);
  const suggestedShift = suggestClosestShift(allowedShifts, now);
  const todaySchedule = getEffectiveScheduleForDate(userSchedule, now);
  const myManager = data.employees.find(
    (e) => e.id_karyawan === currentUser.manager_id
  );

  const allowedLocations = data.locations.filter((loc) =>
    currentUser.allowed_location_ids.includes(loc.id)
  );

  const todayRecord = data.regularAttendances.find(
    (r) => r.employee_id === currentUser.id_karyawan && r.tanggal === today
  );
  const todayDerivedStatus = deriveAttendanceStatus(todayRecord);
  const isLeaveToday =
    todayDerivedStatus === 'Izin' || todayDerivedStatus === 'Sakit';
  const todayCheckOutComp =
    todayRecord?.check_out_time &&
    (todayRecord.jam_pulang_jadwal || todaySchedule.jam_pulang)
      ? evaluateCheckOutComparison(
          todayRecord.check_out_time,
          todayRecord.jam_pulang_jadwal || todaySchedule.jam_pulang
        )
      : null;

  const myRegularHistory = data.regularAttendances
    .filter((r) => r.employee_id === currentUser.id_karyawan)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const myEventHistory = data.eventAttendances
    .filter((ea) => ea.employee_id === currentUser.id_karyawan)
    .sort((a, b) => b.check_in_iso.localeCompare(a.check_in_iso));

  const mySentReports = data.fieldReports
    .filter((rep) => rep.employee_id === currentUser.id_karyawan)
    .sort((a, b) => b.created_iso.localeCompare(a.created_iso));

  const forwardedToMeReports = data.fieldReports
    .filter(
      (rep) =>
        rep.employee_id !== currentUser.id_karyawan &&
        (rep.recipient_ids || []).includes(currentUser.id_karyawan)
    )
    .sort((a, b) => b.created_iso.localeCompare(a.created_iso));

  const allRelatedReports = data.fieldReports
    .filter(
      (rep) =>
        rep.employee_id === currentUser.id_karyawan ||
        (rep.recipient_ids || []).includes(currentUser.id_karyawan)
    )
    .sort((a, b) => b.created_iso.localeCompare(a.created_iso));

  const isUnreadForMe = (rep: FieldReport) =>
    !(rep.read_by_ids || [rep.employee_id]).includes(currentUser.id_karyawan);

  const unreadRelatedCount = allRelatedReports.filter(isUnreadForMe).length;
  const unreadForwardedCount =
    forwardedToMeReports.filter(isUnreadForMe).length;

  const tabBaseReports =
    reportFilterTab === 'mine'
      ? mySentReports
      : reportFilterTab === 'forwarded'
        ? forwardedToMeReports
        : allRelatedReports;

  const resolutionCounts = {
    Terbuka: tabBaseReports.filter(
      (r) => (r.resolution_status || 'Terbuka') === 'Terbuka'
    ).length,
    'Sedang Diproses': tabBaseReports.filter(
      (r) => r.resolution_status === 'Sedang Diproses'
    ).length,
    Selesai: tabBaseReports.filter((r) => r.resolution_status === 'Selesai')
      .length,
  };

  const displayedReports = tabBaseReports.filter((rep) => {
    if (resolutionFilter === 'Semua') return true;
    return (rep.resolution_status || 'Terbuka') === resolutionFilter;
  });

  const todayActiveEvents = data.events.filter(
    (ev) =>
      ev.status_event === 'Aktif' &&
      ev.tanggal === today &&
      ev.participant_ids.includes(currentUser.id_karyawan)
  );

  const hasCheckedIn = Boolean(todayRecord?.check_in_time);
  const hasCheckedOut = Boolean(todayRecord?.check_out_time);

  const myTodayTracks = data.gpsTracks
    .filter(
      (t) => t.employee_id === currentUser.id_karyawan && t.tanggal === today
    )
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const latestMyTrack = myTodayTracks[myTodayTracks.length - 1];

  const isPausedBySchedule =
    employeeScheduleEvaluation?.status === 'paused_out_of_schedule';
  const isActiveOutOfSchedule =
    employeeScheduleEvaluation?.status === 'active_out_of_schedule';

  const effectivePosition = deviceCoords
    ? deviceCoords
    : latestMyTrack
      ? {
          lat: latestMyTrack.latitude,
          lng: latestMyTrack.longitude,
          accuracy: latestMyTrack.accuracy,
          updatedAt: latestMyTrack.waktu,
          source: 'track' as const,
        }
      : todayRecord?.check_in_lat !== undefined &&
          todayRecord?.check_in_lng !== undefined
        ? {
            lat: todayRecord.check_in_lat,
            lng: todayRecord.check_in_lng,
            updatedAt: todayRecord.check_in_time || '-',
            source: 'track' as const,
          }
        : null;

  const evaluatedAllowedLocations = effectivePosition
    ? evaluateAllowedLocations(
        effectivePosition.lat,
        effectivePosition.lng,
        currentUser.allowed_location_ids,
        data.locations
      )
    : [];

  const refreshAllowedLocationPosition = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setCoordsHint(
        effectivePosition
          ? 'Browser tidak mendukung GPS langsung; menampilkan jarak dari titik GPS terakhir Anda.'
          : 'Browser tidak mendukung GPS perangkat untuk mengukur jarak langsung.'
      );
      return;
    }

    setCheckingCoords(true);
    setCoordsHint('Mengambil koordinat GPS perangkat...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeviceCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          updatedAt: formatTimeHHMMSS(new Date()),
          source: 'gps',
        });
        setCoordsHint('');
        setCheckingCoords(false);
      },
      () => {
        setCheckingCoords(false);
        setCoordsHint(
          effectivePosition
            ? 'GPS perangkat tidak tersedia; menampilkan estimasi jarak dari titik terakhir Anda.'
            : 'Izin lokasi belum aktif atau sinyal GPS tidak tersedia. Jarak tetap dihitung otomatis saat Anda menekan tombol Absen.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
    );
  };

  const handleToggleAllowedLocations = () => {
    const nextOpen = !allowedLocationsOpen;
    setAllowedLocationsOpen(nextOpen);
    if (nextOpen && !checkingCoords) {
      refreshAllowedLocationPosition();
    }
  };

  const handleManualGpsSend = async () => {
    setSendingGps(true);
    const res = await sendCurrentGpsPoint();
    setSendingGps(false);
    showToast(res.message, res.ok ? 'success' : 'error');
  };

  const handleLeavePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLeavePhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitLeaveStatus({
      employeeId: currentUser.id_karyawan,
      status: leaveStatus,
      note: leaveNote,
      photo: leavePhoto || undefined,
    });
    if (res.ok) {
      setLeaveModalOpen(false);
      setLeaveNote('');
      setLeavePhoto('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigasi Karyawan & Tombol Cepat Buat Laporan */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setMainTab('attendance')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              mainTab === 'attendance'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Presensi & Event
          </button>
          <button
            type="button"
            onClick={() => setMainTab('reports')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              mainTab === 'reports'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Laporan & Insiden ({allRelatedReports.length})</span>
            {unreadRelatedCount > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold text-white bg-red-600 rounded tabular-nums">
                {unreadRelatedCount} baru
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setReportModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-blue-600" />
          <span>Buat Laporan Baru</span>
        </button>
      </div>

      {mainTab === 'attendance' ? (
        <>
          {/* Header Ringkasan & Status Hari Ini */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold bg-slate-100 text-slate-700 border-slate-200">
                    <Briefcase className="w-3 h-3" />
                    <span>{currentUser.jabatan}</span>
                  </span>
                  <span>
                    · {formatTanggalID(today)} · {currentUser.departemen} · Level{' '}
                    {userLevel?.nama_level || '-'} (Toleransi{' '}
                    <span className="font-mono tabular-nums">
                      {userLevel?.toleransi_menit ?? 15} menit
                    </span>
                    )
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Halo, {currentUser.nama}
                </h1>
                {effectiveWorkType === 'shift' ? (
                  <p className="text-sm text-slate-600">
                    Pola kerja:{' '}
                    <span className="font-semibold text-blue-700">Shift</span>
                    {todayRecord?.nama_shift ? (
                      <>
                        {' '}
                        · Shift hari ini:{' '}
                        <span className="font-semibold text-slate-900">
                          {todayRecord.nama_shift}
                        </span>{' '}
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          ({todayRecord.jam_masuk_jadwal} –{' '}
                          {todayRecord.jam_pulang_jadwal}
                          {todayRecord.lintas_hari ? ', Lintas Hari' : ''})
                        </span>
                      </>
                    ) : (
                      <>
                        {' '}
                        · Pilih shift saat absen masuk (
                        {allowedShifts.length} shift diizinkan
                        {suggestedShift
                          ? `, saran saat ini: ${suggestedShift.nama_shift} ${suggestedShift.jam_masuk}–${suggestedShift.jam_keluar}`
                          : ''}
                        )
                      </>
                    )}
                  </p>
                ) : (
                  <p className="text-sm text-slate-600">
                    Pola kerja: Harian · Jadwal hari ini:{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {todaySchedule.jam_masuk} – {todaySchedule.jam_pulang}
                    </span>
                    {!todaySchedule.aktif && (
                      <span className="text-slate-500">
                        {' '}
                        (Hari tidak aktif / libur terjadwal)
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {isLeaveToday && todayRecord ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg">
                    <StatusIndicator
                      label={getAttendanceStatusBadge(todayDerivedStatus).label}
                      tone={getAttendanceStatusBadge(todayDerivedStatus).tone}
                      icon={getAttendanceStatusBadge(todayDerivedStatus).icon}
                    />
                    <span className="text-xs text-slate-600">
                      Tercatat hari ini
                    </span>
                  </div>
                ) : !hasCheckedIn ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenCapture({ type: 'regular_in' })}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Absen Masuk Sekarang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeaveModalOpen(true)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span>Ajukan Izin / Sakit</span>
                    </button>
                  </>
                ) : !hasCheckedOut ? (
                  <button
                    type="button"
                    onClick={() => onOpenCapture({ type: 'regular_out' })}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-slate-900 whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Absen Pulang Sekarang</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Absensi Hari Ini Lengkap</span>
                  </div>
                )}
              </div>
            </div>

            {/* Status Check-In, Check-Out & Lokasi Diizinkan */}
            <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Status Kehadiran Hari Ini
                </div>
                {isLeaveToday && todayRecord ? (
                  <div className="space-y-1.5">
                    <StatusIndicator
                      label={getAttendanceStatusBadge(todayDerivedStatus).label}
                      tone={getAttendanceStatusBadge(todayDerivedStatus).tone}
                      icon={getAttendanceStatusBadge(todayDerivedStatus).icon}
                    />
                    {todayRecord.leave_note && (
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {todayRecord.leave_note}
                      </p>
                    )}
                    {todayRecord.check_in_photo && (
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoPreview({
                            title: `Bukti ${todayDerivedStatus} · ${currentUser.nama}`,
                            subtitle: formatTanggalID(todayRecord.tanggal),
                            photoUrl: todayRecord.check_in_photo!,
                            waktu: '-',
                            lokasi: 'Pengajuan Pribadi',
                            extraNote: todayRecord.leave_note,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat lampiran bukti</span>
                      </button>
                    )}
                  </div>
                ) : hasCheckedIn && todayRecord ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                        {todayRecord.check_in_time}
                      </span>
                      <StatusIndicator
                        label={getAttendanceStatusBadge(todayDerivedStatus).label}
                        tone={getAttendanceStatusBadge(todayDerivedStatus).tone}
                        icon={getAttendanceStatusBadge(todayDerivedStatus).icon}
                      />
                      {todayRecord.check_in_time_status &&
                        todayDerivedStatus !== 'Dinas Luar' && (
                          <StatusIndicator
                            label={todayRecord.check_in_time_status}
                            tone={getTimeStatusTone(
                              todayRecord.check_in_time_status
                            )}
                            icon="clock"
                          />
                        )}
                    </div>
                    <div className="text-xs text-slate-600">
                      {todayRecord.is_dinas_luar
                        ? todayRecord.dinas_luar_location_label ||
                          todayRecord.check_in_location_name
                        : todayRecord.check_in_location_name}{' '}
                      ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatDistanceMeters(todayRecord.check_in_distance_m)}
                      </span>{' '}
                      ({todayRecord.check_in_radius_status})
                    </div>
                    {todayRecord.is_dinas_luar && (
                      <div className="p-2 rounded-lg bg-blue-50/70 border border-blue-200 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-blue-900">
                            Tugas Dinas Luar
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              todayRecord.dinas_luar_verified
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {todayRecord.dinas_luar_verified
                              ? `Terverifikasi${todayRecord.dinas_luar_verified_by ? ` (${todayRecord.dinas_luar_verified_by})` : ''}`
                              : 'Menunggu Verifikasi'}
                          </span>
                        </div>
                        {todayRecord.dinas_luar_note && (
                          <p className="text-[11px] text-slate-700">
                            {todayRecord.dinas_luar_note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-sm text-slate-500">
                    Belum melakukan absen masuk
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Status Pulang Hari Ini
                </div>
                {isLeaveToday ? (
                  <div className="text-sm text-slate-500">
                    Tidak perlu absen pulang ({todayDerivedStatus})
                  </div>
                ) : hasCheckedOut && todayRecord ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                        {todayRecord.check_out_time}
                      </span>
                      <StatusIndicator
                        label={
                          todayRecord.check_out_radius_status || 'Dalam Radius'
                        }
                        tone={getRadiusStatusTone(
                          todayRecord.check_out_radius_status
                        )}
                        icon="map"
                      />
                    </div>
                    <div className="text-xs text-slate-600">
                      {todayRecord.check_out_location_name} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatDistanceMeters(todayRecord.check_out_distance_m)}
                      </span>
                    </div>
                    {todayCheckOutComp && (
                      <div
                        className={`text-[11px] font-medium ${
                          todayCheckOutComp.tone === 'warning'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {todayCheckOutComp.statusLabel}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-sm text-slate-500">
                    {hasCheckedIn
                      ? 'Menunggu absen pulang'
                      : 'Belum ada catatan pulang'}
                  </div>
                )}
              </div>

              <div className="flex items-start">
                <button
                  type="button"
                  onClick={handleToggleAllowedLocations}
                  aria-expanded={allowedLocationsOpen}
                  aria-controls="allowed-locations-panel"
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                      Lokasi Absen yang Diizinkan
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700 bg-white border border-slate-200 rounded tabular-nums">
                      {allowedLocations.length}
                    </span>
                    {allowedLocationsOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                </button>
              </div>
            </div>

            {allowedLocationsOpen && (
              <div
                id="allowed-locations-panel"
                className="mt-4 pt-4 border-t border-slate-200 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Daftar Lokasi Absen yang Diizinkan ({allowedLocations.length})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {effectivePosition ? (
                        <>
                          Posisi acuan:{' '}
                          <span className="font-mono tabular-nums text-slate-700">
                            {effectivePosition.lat.toFixed(5)},{' '}
                            {effectivePosition.lng.toFixed(5)}
                          </span>{' '}
                          ·{' '}
                          {effectivePosition.source === 'gps'
                            ? `GPS perangkat (${effectivePosition.updatedAt}${
                                effectivePosition.accuracy
                                  ? `, ±${effectivePosition.accuracy}m`
                                  : ''
                              })`
                            : `Titik terakhir (${effectivePosition.updatedAt})`}
                        </>
                      ) : (
                        coordsHint ||
                        'Menunggu koordinat GPS untuk menghitung jarak ke tiap titik lokasi.'
                      )}
                    </p>
                    {effectivePosition && coordsHint && (
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        {coordsHint}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={refreshAllowedLocationPosition}
                      disabled={checkingCoords}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          checkingCoords ? 'animate-spin' : ''
                        }`}
                      />
                      <span>{checkingCoords ? 'Memeriksa...' : 'Perbarui GPS'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllowedLocationsOpen(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tutup</span>
                    </button>
                  </div>
                </div>

                {allowedLocations.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(effectivePosition && evaluatedAllowedLocations.length > 0
                      ? evaluatedAllowedLocations
                      : allowedLocations.map((loc) => ({
                          location: loc,
                          distance_m: undefined as number | undefined,
                          radius_status: undefined as
                            | 'Dalam Radius'
                            | 'Di Luar Radius'
                            | undefined,
                        }))
                    ).map((item, idx) => (
                      <div
                        key={item.location.id}
                        className={`p-3 rounded-lg border space-y-2 ${
                          item.radius_status === 'Dalam Radius'
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : idx === 0 && effectivePosition
                              ? 'bg-slate-50 border-slate-300'
                              : 'bg-slate-50/70 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <MapPin
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                item.radius_status === 'Dalam Radius'
                                  ? 'text-emerald-600'
                                  : 'text-slate-400'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">
                                {item.location.nama_lokasi}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                                {item.location.latitude.toFixed(5)},{' '}
                                {item.location.longitude.toFixed(5)}
                              </div>
                            </div>
                          </div>
                          {item.radius_status ? (
                            <StatusIndicator
                              label={item.radius_status}
                              tone={getRadiusStatusTone(item.radius_status)}
                              icon="map"
                            />
                          ) : (
                            <span className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded shrink-0">
                              Belum diukur
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-600">
                            Radius geofence:{' '}
                            <strong className="font-mono tabular-nums text-slate-900">
                              {item.location.radius_meter} m
                            </strong>
                          </span>
                          <span className="text-slate-600">
                            Jarak:{' '}
                            <strong className="font-mono tabular-nums text-slate-900">
                              {item.distance_m !== undefined
                                ? formatDistanceMeters(item.distance_m)
                                : '-'}
                            </strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    Belum ada lokasi absen yang diizinkan untuk akun Anda. Hubungi HR / Super Admin.
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Tombol Pemicu & Panel Tracking GPS Kehadiran (Default Tersembunyi) */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setGpsPanelOpen((prev) => !prev)}
              aria-expanded={gpsPanelOpen}
              aria-controls="gps-tracking-attendance-panel"
              className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
                  <Radio
                    className={`w-4 h-4 ${
                      currentUser.is_gps_tracked &&
                      isTrackingEligible &&
                      trackingEnabled &&
                      !isPausedBySchedule
                        ? 'text-emerald-600'
                        : isPausedBySchedule
                          ? 'text-amber-600'
                          : 'text-slate-500'
                    }`}
                  />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm sm:text-base font-semibold text-slate-900">
                      Tracking GPS Kehadiran
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                        !currentUser.is_gps_tracked
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : !isTrackingEligible
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : isPausedBySchedule || !trackingEnabled || isActiveOutOfSchedule
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : gpsMotionState === 'stationary'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {!currentUser.is_gps_tracked
                        ? 'Tidak Termasuk Pelacakan GPS'
                        : hasCheckedOutToday && !activeTrackingContext
                          ? 'Nonaktif (Sudah Check-Out)'
                          : !isTrackingEligible
                            ? 'Nonaktif (Belum Check-In)'
                            : isPausedBySchedule
                              ? 'Dijeda (Di Luar Jadwal)'
                              : !trackingEnabled
                                ? 'Tracking Dijeda Manual'
                                : isActiveOutOfSchedule
                                  ? gpsMotionState === 'moving'
                                    ? `Aktif (Luar Jadwal) - Mode Gerak (${gpsAdaptiveConfig.movingIntervalSec} dtk)`
                                    : `Aktif (Luar Jadwal) - Mode Diam (${gpsAdaptiveConfig.stationaryIntervalSec} dtk)`
                                  : gpsMotionState === 'moving'
                                    ? `Aktif - Mode Gerak (${gpsAdaptiveConfig.movingIntervalSec} dtk)`
                                    : `Aktif - Mode Diam (${gpsAdaptiveConfig.stationaryIntervalSec} dtk)`}
                    </span>
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg shrink-0">
                <span>{gpsPanelOpen ? 'Sembunyikan' : 'Tampilkan'}</span>
                {gpsPanelOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </span>
            </button>

            {gpsPanelOpen && (
              <div
                id="gps-tracking-attendance-panel"
                className="px-5 pb-5 sm:px-6 sm:pb-6 pt-4 border-t border-slate-200 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1.5">
                    {!currentUser.is_gps_tracked ? (
                      <p className="text-xs sm:text-sm text-slate-500">
                        Akun Anda tidak diaktifkan untuk pelacakan GPS berkala. Pelacakan lokasi hanya diberlakukan pada karyawan tertentu yang ditunjuk oleh Super Admin / HR (pengambilan GPS hanya terjadi saat Anda melakukan foto Check-In, Check-Out, atau Laporan Lapangan).
                      </p>
                    ) : isTrackingEligible && activeTrackingContext ? (
                      <div className="space-y-1.5">
                        <p className="text-xs sm:text-sm text-slate-600">
                          Konteks aktif:{' '}
                          <strong className="text-slate-900">
                            {activeTrackingContext.label}
                          </strong>{' '}
                          · Titik terkirim hari ini:{' '}
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {myTodayTracks.length}
                          </span>
                          {latestMyTrack && (
                            <>
                              {' '}
                              · Terakhir pukul{' '}
                              <span className="font-mono tabular-nums">
                                {latestMyTrack.waktu}
                              </span>{' '}
                              (
                              <span className="font-mono tabular-nums">
                                {latestMyTrack.latitude.toFixed(5)},{' '}
                                {latestMyTrack.longitude.toFixed(5)}
                              </span>
                              )
                              {latestMyTrack.schedule_label === 'Di Luar Jadwal' && (
                                <span className="text-amber-700 font-medium">
                                  {' '}
                                  · Di Luar Jadwal
                                </span>
                              )}
                            </>
                          )}
                        </p>
                        <p className="text-xs text-slate-600">
                          Interval adaptif aktif:{' '}
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {activeGpsIntervalSec} dtk
                          </span>{' '}
                          (Gerak &gt;{' '}
                          <span className="font-mono tabular-nums">
                            {gpsAdaptiveConfig.distanceThresholdMeters} m
                          </span>
                          :{' '}
                          <span className="font-mono tabular-nums">
                            {gpsAdaptiveConfig.movingIntervalSec} dtk
                          </span>
                          {' · '}Diam &le;{' '}
                          <span className="font-mono tabular-nums">
                            {gpsAdaptiveConfig.distanceThresholdMeters} m
                          </span>
                          :{' '}
                          <span className="font-mono tabular-nums">
                            {gpsAdaptiveConfig.stationaryIntervalSec} dtk
                          </span>
                          {lastGpsDistanceDeltaM !== null && (
                            <>
                              {' · '}Perpindahan terakhir:{' '}
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                {lastGpsDistanceDeltaM} m
                              </span>
                            </>
                          )}
                          )
                        </p>
                        {employeeScheduleEvaluation && (
                          <p
                            className={`text-xs font-medium ${
                              isPausedBySchedule
                                ? 'text-red-700'
                                : isActiveOutOfSchedule
                                  ? 'text-amber-800'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {employeeScheduleEvaluation.message}
                          </p>
                        )}
                        {lastGpsError && trackingEnabled && !isPausedBySchedule && (
                          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                            {lastGpsError}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm text-slate-500">
                          {hasCheckedOutToday
                            ? 'Anda sudah menyelesaikan Check-Out hari ini. Timer interval dan pemantauan lokasi otomatis telah dihentikan sehingga tidak ada pengiriman titik GPS setelah jam pulang.'
                            : 'Tracking GPS otomatis aktif saat Anda berstatus sedang Check-In atau mengikuti Event aktif, dan otomatis berhenti setelah Check-Out / Event selesai.'}
                        </p>
                        {employeeScheduleEvaluation?.matchedGroup && (
                          <p className="text-xs text-slate-600">
                            Jadwal group Anda ({employeeScheduleEvaluation.matchedGroup.nama_group}):{' '}
                            <span className="font-mono tabular-nums font-medium text-slate-800">
                              {employeeScheduleEvaluation.timeRangeLabel}
                            </span>{' '}
                            · {employeeScheduleEvaluation.message}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {currentUser.is_gps_tracked && isTrackingEligible && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div
                        className="px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 text-slate-700 tabular-nums"
                        title="Interval otomatis menyesuaikan pergerakan petugas"
                      >
                        {gpsMotionState === 'moving'
                          ? `Gerak · ${gpsAdaptiveConfig.movingIntervalSec} dtk`
                          : `Diam · ${gpsAdaptiveConfig.stationaryIntervalSec} dtk`}
                      </div>

                      <button
                        type="button"
                        onClick={() => setTrackingEnabled(!trackingEnabled)}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          trackingEnabled
                            ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        }`}
                      >
                        {trackingEnabled ? 'Jeda Otomatis' : 'Aktifkan Otomatis'}
                      </button>

                      <button
                        type="button"
                        disabled={sendingGps || isPausedBySchedule}
                        onClick={handleManualGpsSend}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>
                          {sendingGps
                            ? 'Mengirim...'
                            : isPausedBySchedule
                              ? 'Dijeda di Luar Jam'
                              : 'Kirim Titik GPS Sekarang'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Event Aktif Hari Ini */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                  Event Aktif Hari Ini
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daftar agenda perusahaan hari ini di mana Anda terdaftar sebagai peserta.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {todayActiveEvents.length} event diikuti
              </span>
            </div>

            {todayActiveEvents.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-lg">
                <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">
                  Tidak ada event aktif yang diikuti hari ini
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Undangan event baru dari Admin Event akan tampil di sini.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {todayActiveEvents.map((ev) => {
                  const log = data.eventAttendances.find(
                    (ea) =>
                      ea.event_id === ev.id &&
                      ea.employee_id === currentUser.id_karyawan
                  );

                  return (
                    <div
                      key={ev.id}
                      className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-medium text-slate-700">
                            {ev.jam_mulai} – {ev.jam_selesai}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ev.nama_lokasi_event}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Radius {ev.radius_meter}m
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                          {ev.nama_event}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2">
                          {ev.deskripsi}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {log ? (
                          <div className="flex items-center gap-3">
                            <div className="text-right space-y-1">
                              <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                                Hadir {log.check_in_time}
                              </div>
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <StatusIndicator
                                  label={log.time_status}
                                  tone={getTimeStatusTone(log.time_status)}
                                  icon="clock"
                                />
                                <StatusIndicator
                                  label={log.radius_status}
                                  tone={getRadiusStatusTone(log.radius_status)}
                                  icon="map"
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoPreview({
                                  title: ev.nama_event,
                                  subtitle: `${currentUser.nama} · ${formatTanggalID(log.tanggal)}`,
                                  photoUrl: log.photo,
                                  waktu: log.check_in_time,
                                  lokasi: ev.nama_lokasi_event,
                                  jarakM: log.distance_m,
                                  radiusStatus: log.radius_status,
                                  timeStatus: log.time_status,
                                  lat: log.lat,
                                  lng: log.lng,
                                })
                              }
                              className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 hover:border-blue-500 transition-colors shrink-0"
                              title="Lihat foto bukti absen event"
                            >
                              <img
                                src={log.photo}
                                alt={`Selfie ${ev.nama_event}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCapture({ type: 'event', event: ev })
                            }
                            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                          >
                            <Camera className="w-4 h-4" />
                            <span>Absen Event</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Riwayat Absensi Reguler & Riwayat Event */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Riwayat Kehadiran Pribadi
              </h2>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setHistoryTab('regular')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    historyTab === 'regular'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Absensi Reguler ({myRegularHistory.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab('event')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    historyTab === 'event'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Riwayat Event ({myEventHistory.length})
                </button>
              </div>
            </div>

            {historyTab === 'regular' ? (
              myRegularHistory.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada riwayat absensi reguler tercatat.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Tanggal</th>
                        <th className="py-3 px-4">Pola Kerja / Shift</th>
                        <th className="py-3 px-4">Masuk / Pulang</th>
                        <th className="py-3 px-4">Lokasi & Jarak</th>
                        <th className="py-3 px-4">Status Waktu</th>
                        <th className="py-3 px-4 text-right">Foto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {myRegularHistory.map((rec) => {
                        const pattern = formatRecordWorkPattern(
                          rec,
                          currentUser,
                          userSchedule
                        );
                        const outComp =
                          rec.check_out_time && rec.jam_pulang_jadwal
                            ? evaluateCheckOutComparison(
                                rec.check_out_time,
                                rec.jam_pulang_jadwal
                              )
                            : null;
                        const derived = deriveAttendanceStatus(rec);
                        const statusBadge = getAttendanceStatusBadge(derived);
                        const isLeaveRec =
                          derived === 'Izin' || derived === 'Sakit';
                        return (
                        <tr key={rec.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                            {formatTanggalID(rec.tanggal)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {pattern.modeLabel === 'Shift'
                                ? pattern.primaryText
                                : 'Harian'}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                              {pattern.hoursRange}
                              {pattern.isCrossDay ? ' (Lintas Hari)' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="text-slate-500 w-12">
                                  Masuk:
                                </span>
                                <span className="font-mono font-medium tabular-nums text-slate-900">
                                  {rec.check_in_time || '-'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="text-slate-500 w-12">
                                  Pulang:
                                </span>
                                <span className="font-mono font-medium tabular-nums text-slate-900">
                                  {rec.check_out_time || '-'}
                                </span>
                              </div>
                              {outComp && (
                                <div
                                  className={`text-[11px] ${
                                    outComp.tone === 'warning'
                                      ? 'text-amber-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {outComp.shortLabel}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {isLeaveRec ? (
                              <div className="text-xs text-slate-700 max-w-xs">
                                {rec.leave_note || 'Pengajuan izin/sakit tercatat'}
                              </div>
                            ) : rec.is_dinas_luar ? (
                              <div className="space-y-0.5 max-w-xs">
                                <div className="text-slate-900 font-medium text-xs">
                                  {rec.dinas_luar_location_label ||
                                    rec.check_in_location_name ||
                                    'Lokasi Tugas Luar'}
                                </div>
                                {rec.dinas_luar_note && (
                                  <div className="text-[11px] text-slate-600">
                                    {rec.dinas_luar_note}
                                  </div>
                                )}
                                <div
                                  className={`text-[11px] font-semibold ${
                                    rec.dinas_luar_verified
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  {rec.dinas_luar_verified
                                    ? `Terverifikasi${rec.dinas_luar_verified_by ? ` (${rec.dinas_luar_verified_by})` : ''}`
                                    : 'Menunggu Verifikasi'}
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="text-slate-900 font-medium">
                                  {rec.check_in_location_name || '-'}
                                </div>
                                <div className="text-xs text-slate-500 font-mono tabular-nums">
                                  {formatDistanceMeters(rec.check_in_distance_m)}{' '}
                                  ·{' '}
                                  <span
                                    className={
                                      rec.check_in_radius_status ===
                                      'Dalam Radius'
                                        ? 'text-emerald-700'
                                        : 'text-red-600'
                                    }
                                  >
                                    {rec.check_in_radius_status}
                                  </span>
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
                                !isLeaveRec && (
                                  <div className="text-[11px] text-slate-500">
                                    {rec.check_in_time_status}
                                  </div>
                                )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {rec.check_in_photo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPhotoPreview({
                                      title: isLeaveRec
                                        ? `Lampiran ${derived}`
                                        : rec.is_dinas_luar
                                          ? 'Bukti Tugas Dinas Luar'
                                          : 'Bukti Foto Absen Masuk',
                                      subtitle: `${currentUser.nama} · ${formatTanggalID(rec.tanggal)}`,
                                      photoUrl: rec.check_in_photo!,
                                      waktu: rec.check_in_time || '-',
                                      lokasi:
                                        rec.dinas_luar_location_label ||
                                        rec.check_in_location_name ||
                                        (isLeaveRec ? 'Pengajuan Izin/Sakit' : '-'),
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
                                          : 'Dinas Luar — Menunggu Verifikasi Atasan'
                                        : undefined,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                                >
                                  <img
                                    src={rec.check_in_photo}
                                    alt="Foto masuk"
                                    referrerPolicy="no-referrer"
                                    className="w-5 h-5 rounded object-cover"
                                  />
                                  <span>{isLeaveRec ? 'Bukti' : 'Masuk'}</span>
                                </button>
                              )}
                              {rec.check_out_photo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPhotoPreview({
                                      title: 'Bukti Foto Absen Pulang',
                                      subtitle: `${currentUser.nama} · ${formatTanggalID(rec.tanggal)}`,
                                      photoUrl: rec.check_out_photo!,
                                      waktu: rec.check_out_time || '-',
                                      lokasi:
                                        rec.check_out_location_name || '-',
                                      jarakM: rec.check_out_distance_m,
                                      radiusStatus: rec.check_out_radius_status,
                                      lat: rec.check_out_lat,
                                      lng: rec.check_out_lng,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                                >
                                  <img
                                    src={rec.check_out_photo}
                                    alt="Foto pulang"
                                    referrerPolicy="no-referrer"
                                    className="w-5 h-5 rounded object-cover"
                                  />
                                  <span>Pulang</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : myEventHistory.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada riwayat kehadiran event tercatat.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Tanggal</th>
                      <th className="py-3 px-4">Nama Event</th>
                      <th className="py-3 px-4">Jam Check-In</th>
                      <th className="py-3 px-4">Lokasi & Jarak</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Foto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {myEventHistory.map((ea) => {
                      const ev = data.events.find(
                        (item) => item.id === ea.event_id
                      );
                      return (
                        <tr key={ea.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                            {formatTanggalID(ea.tanggal)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {ev?.nama_event || ea.event_id}
                            </div>
                            <div className="text-xs text-slate-500">
                              {ev?.nama_lokasi_event}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {ea.check_in_time}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs tabular-nums text-slate-700">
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
                                  title:
                                    ev?.nama_event || 'Bukti Kehadiran Event',
                                  subtitle: `${currentUser.nama} · ${formatTanggalID(ea.tanggal)}`,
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
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat Foto</span>
                            </button>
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
        /* TAB LAPORAN & INSIDEN */
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900">
                Laporan Aktivitas & Insiden Lapangan
              </h1>
              <p className="text-xs sm:text-sm text-slate-600">
                Kirim laporan kunjungan, penyelesaian tugas, atau kendala lapangan ke atasan langsung:{' '}
                <strong className="text-slate-900">
                  {myManager ? `${myManager.nama} (${myManager.jabatan})` : 'Belum ditunjuk'}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Laporan Baru</span>
            </button>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Daftar Laporan ({displayedReports.length})
                </h2>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto overflow-x-auto max-w-full">
                  <button
                    type="button"
                    onClick={() => setReportFilterTab('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      reportFilterTab === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua ({allRelatedReports.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportFilterTab('mine')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      reportFilterTab === 'mine'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Laporan Saya ({mySentReports.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportFilterTab('forwarded')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      reportFilterTab === 'forwarded'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>Diteruskan ke Saya ({forwardedToMeReports.length})</span>
                    {unreadForwardedCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-white bg-red-600 rounded tabular-nums">
                        {unreadForwardedCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Filter & Ringkasan Status Penyelesaian */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-500 font-medium mr-1">
                    Status Penyelesaian:
                  </span>
                  {(
                    [
                      { id: 'Semua', label: `Semua (${tabBaseReports.length})` },
                      {
                        id: 'Terbuka',
                        label: `Terbuka (${resolutionCounts.Terbuka})`,
                      },
                      {
                        id: 'Sedang Diproses',
                        label: `Sedang Diproses (${resolutionCounts['Sedang Diproses']})`,
                      },
                      {
                        id: 'Selesai',
                        label: `Selesai (${resolutionCounts.Selesai})`,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setResolutionFilter(opt.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                        resolutionFilter === opt.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {displayedReports.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  {resolutionFilter !== 'Semua'
                    ? `Tidak ada laporan dengan status penyelesaian "${resolutionFilter}".`
                    : reportFilterTab === 'forwarded'
                      ? 'Belum ada laporan dari rekan kerja yang diteruskan kepada Anda.'
                      : 'Belum ada laporan aktivitas atau insiden yang dikirim.'}
                </p>
                {reportFilterTab !== 'forwarded' && resolutionFilter === 'Semua' && (
                  <p className="text-xs text-slate-500">
                    Klik &ldquo;Buat Laporan Baru&rdquo; untuk mengirim laporan ke atasan & rekan terkait.
                  </p>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {displayedReports.map((rep) => {
                  const reporter = data.employees.find(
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
                  const unread = isUnreadForMe(rep);
                  const isForwarded = rep.employee_id !== currentUser.id_karyawan;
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
                              subtitle: `${reporter?.nama || rep.employee_id} · ${rep.kategori}`,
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
                            {isForwarded && (
                              <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                                Diteruskan dari {reporter?.nama || rep.employee_id}
                              </span>
                            )}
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

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-0.5">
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
                          </div>

                          {latestReply ? (
                            <div className="mt-2 p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-800 flex items-start gap-2">
                              <MessageSquare className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="font-semibold text-blue-900">
                                  {latestReply.sender_name}:{' '}
                                </span>
                                <span>{latestReply.message}</span>
                              </div>
                            </div>
                          ) : (
                            rep.manager_note && (
                              <div className="mt-2 p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-800 flex items-start gap-2">
                                <MessageSquare className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-semibold text-blue-900">
                                    Balasan Manager:{' '}
                                  </span>
                                  <span>{rep.manager_note}</span>
                                </div>
                              </div>
                            )
                          )}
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
                            label={
                              rep.status === 'Sudah Ditinjau'
                                ? 'Sudah Ditinjau Manager'
                                : 'Terkirim / Belum Dibaca'
                            }
                            tone={
                              rep.status === 'Sudah Ditinjau'
                                ? 'success'
                                : 'warning'
                            }
                            icon={
                              rep.status === 'Sudah Ditinjau' ? 'check' : 'clock'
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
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

      {/* Modal Pengajuan Izin / Sakit */}
      {leaveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Ajukan Izin atau Sakit"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Ajukan Status Izin / Sakit
                </h3>
                <p className="text-xs text-slate-500">
                  Untuk tanggal {formatTanggalID(today)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeaveModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitLeave} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Jenis Ketidakhadiran *
                </label>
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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keterangan / Alasan *
                </label>
                <textarea
                  required
                  rows={3}
                  value={leaveNote}
                  onChange={(e) => setLeaveNote(e.target.value)}
                  placeholder="Tuliskan alasan izin atau keterangan sakit..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lampiran Surat / Bukti (Opsional)
                </label>
                <label className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-100">
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>
                    {leavePhoto ? 'Ganti foto lampiran' : 'Unggah foto surat / bukti'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLeavePhotoChange}
                    className="sr-only"
                  />
                </label>
                {leavePhoto && (
                  <div className="mt-2 flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <img
                      src={leavePhoto}
                      alt="Pratinjau lampiran"
                      className="w-10 h-10 rounded object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setLeavePhoto('')}
                      className="text-xs text-red-600 hover:text-red-700 font-medium"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan {leaveStatus}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modals Laporan */}
      <FieldReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
      />
      <FieldReportDetailModal
        report={selectedReport}
        canReview={false}
        onClose={() => setSelectedReport(null)}
      />
    </div>
  );
};
