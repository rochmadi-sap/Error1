import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Navigation,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_GPS_ADAPTIVE_CONFIG,
  useAttendance,
} from '../context/AttendanceContext';
import {
  DayKey,
  OutOfScheduleRule,
  TrackingGroup,
  TrackingGroupContext,
  TrackingGroupScheduleWindow,
} from '../types/attendance';
import {
  ALL_DAYS,
  DAY_LABELS,
  DEFAULT_TRACKING_SCHEDULE_WINDOW,
  evaluateTrackingGroupSchedule,
  formatScheduleWindowSummary,
  getTodayDateKey,
} from '../utils/attendanceUtils';

interface TrackingGroupManagerProps {
  defaultContext?: TrackingGroupContext;
}

interface GroupFormState {
  nama_group: string;
  deskripsi: string;
  tipe_konteks: TrackingGroupContext;
  event_id: string;
  member_ids: string[];
  schedule_windows: TrackingGroupScheduleWindow[];
  autoEnableGpsForMembers: boolean;
}

function createDefaultWindow(
  context: TrackingGroupContext,
  eventDate?: string,
  eventStart?: string,
  eventEnd?: string
): TrackingGroupScheduleWindow {
  if (context === 'event') {
    return {
      mode: 'specific_date',
      active_days: ['senin', 'selasa', 'rabu', 'kamis', 'jumat'],
      specific_date: eventDate || getTodayDateKey(),
      start_time: eventStart || '09:00',
      end_time: eventEnd || '17:00',
      out_of_schedule_rule: 'allow_with_label',
    };
  }
  return {
    ...DEFAULT_TRACKING_SCHEDULE_WINDOW,
    active_days: [...DEFAULT_TRACKING_SCHEDULE_WINDOW.active_days],
  };
}

export const TrackingGroupManager: React.FC<TrackingGroupManagerProps> = ({
  defaultContext = 'attendance',
}) => {
  const {
    data,
    activeRole,
    addTrackingGroup,
    updateTrackingGroup,
    deleteTrackingGroup,
    setEmployeesGpsTracked,
    gpsAdaptiveConfig,
    updateGpsAdaptiveConfig,
    showToast,
  } = useAttendance();

  const [adaptiveOpen, setAdaptiveOpen] = useState(false);
  const [movingSecInput, setMovingSecInput] = useState(
    String(gpsAdaptiveConfig.movingIntervalSec)
  );
  const [stationarySecInput, setStationarySecInput] = useState(
    String(gpsAdaptiveConfig.stationaryIntervalSec)
  );
  const [thresholdMInput, setThresholdMInput] = useState(
    String(gpsAdaptiveConfig.distanceThresholdMeters)
  );

  useEffect(() => {
    setMovingSecInput(String(gpsAdaptiveConfig.movingIntervalSec));
    setStationarySecInput(String(gpsAdaptiveConfig.stationaryIntervalSec));
    setThresholdMInput(String(gpsAdaptiveConfig.distanceThresholdMeters));
  }, [
    gpsAdaptiveConfig.movingIntervalSec,
    gpsAdaptiveConfig.stationaryIntervalSec,
    gpsAdaptiveConfig.distanceThresholdMeters,
  ]);

  const handleSaveAdaptiveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateGpsAdaptiveConfig({
      movingIntervalSec: Number(movingSecInput),
      stationaryIntervalSec: Number(stationarySecInput),
      distanceThresholdMeters: Number(thresholdMInput),
    });
    setAdaptiveOpen(false);
  };

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<TrackingGroup | null>(null);
  const [groupForm, setGroupForm] = useState<GroupFormState>({
    nama_group: '',
    deskripsi: '',
    tipe_konteks: defaultContext,
    event_id: data.events[0]?.id || '',
    member_ids: [],
    schedule_windows: [createDefaultWindow(defaultContext)],
    autoEnableGpsForMembers: true,
  });

  const effectiveNow = new Date();

  const openAddTrackingGroup = () => {
    const firstEv = data.events[0];
    setEditingGroup(null);
    setGroupForm({
      nama_group: '',
      deskripsi: '',
      tipe_konteks: defaultContext,
      event_id: firstEv?.id || '',
      member_ids: [],
      schedule_windows: [
        createDefaultWindow(
          defaultContext,
          firstEv?.tanggal,
          firstEv?.jam_mulai,
          firstEv?.jam_selesai
        ),
      ],
      autoEnableGpsForMembers: true,
    });
    setGroupModalOpen(true);
  };

  const openEditTrackingGroup = (grp: TrackingGroup) => {
    setEditingGroup(grp);
    const windows =
      Array.isArray(grp.schedule_windows) && grp.schedule_windows.length > 0
        ? grp.schedule_windows.map((w) => ({
            ...w,
            active_days: Array.isArray(w.active_days) ? [...w.active_days] : [],
          }))
        : [createDefaultWindow(grp.tipe_konteks)];

    setGroupForm({
      nama_group: grp.nama_group,
      deskripsi: grp.deskripsi,
      tipe_konteks: grp.tipe_konteks,
      event_id: grp.event_id || data.events[0]?.id || '',
      member_ids: [...grp.member_ids],
      schedule_windows: windows,
      autoEnableGpsForMembers: false,
    });
    setGroupModalOpen(true);
  };

  const updateWindow = (
    idx: number,
    patch: Partial<TrackingGroupScheduleWindow>
  ) => {
    setGroupForm((prev) => ({
      ...prev,
      schedule_windows: prev.schedule_windows.map((w, i) =>
        i === idx ? { ...w, ...patch } : w
      ),
    }));
  };

  const toggleWindowDay = (idx: number, day: DayKey) => {
    setGroupForm((prev) => ({
      ...prev,
      schedule_windows: prev.schedule_windows.map((w, i) => {
        if (i !== idx) return w;
        const exists = w.active_days.includes(day);
        return {
          ...w,
          active_days: exists
            ? w.active_days.filter((d) => d !== day)
            : [...w.active_days, day],
        };
      }),
    }));
  };

  const handleSaveTrackingGroup = (e: React.FormEvent) => {
    e.preventDefault();
    for (let i = 0; i < groupForm.schedule_windows.length; i++) {
      const w = groupForm.schedule_windows[i];
      if (w.mode === 'days' && w.active_days.length === 0) {
        showToast(
          `Pilih minimal 1 hari aktif pada rentang jadwal #${i + 1}.`,
          'error'
        );
        return;
      }
      if (w.mode === 'specific_date' && !w.specific_date) {
        showToast(
          `Tentukan tanggal aktif pada rentang jadwal #${i + 1}.`,
          'error'
        );
        return;
      }
      if (!w.start_time || !w.end_time) {
        showToast(
          `Jam mulai dan jam selesai wajib diisi pada rentang jadwal #${i + 1}.`,
          'error'
        );
        return;
      }
    }

    const payload: Omit<TrackingGroup, 'id'> = {
      nama_group: groupForm.nama_group.trim(),
      deskripsi: groupForm.deskripsi.trim(),
      tipe_konteks: groupForm.tipe_konteks,
      event_id:
        groupForm.tipe_konteks === 'event' && groupForm.event_id
          ? groupForm.event_id
          : undefined,
      member_ids: groupForm.member_ids,
      schedule_windows: groupForm.schedule_windows,
    };

    if (editingGroup) {
      updateTrackingGroup({ ...payload, id: editingGroup.id });
    } else {
      addTrackingGroup(payload);
    }
    if (groupForm.autoEnableGpsForMembers && groupForm.member_ids.length > 0) {
      setEmployeesGpsTracked(groupForm.member_ids, true);
    }
    setGroupModalOpen(false);
  };

  const selectedEventObj = data.events.find(
    (ev) => ev.id === groupForm.event_id
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Master Group & Jadwal Tracking GPS
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Atur anggota group, hari/tanggal aktif, jam operasional pelacakan, serta aturan di luar jadwal pada Layar Pantau GPS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={openAddTrackingGroup}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Group Tracking</span>
          </button>
        </div>
      </div>

      {/* Pengaturan Interval GPS Adaptif (Opsional untuk Super Admin) */}
      {activeRole === 'admin' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Pengaturan Interval GPS Adaptif (Global)
                </div>
                <div className="text-xs text-slate-500">
                  Gerak (&gt;{' '}
                  <span className="font-mono font-semibold text-slate-700 tabular-nums">
                    {gpsAdaptiveConfig.distanceThresholdMeters} m
                  </span>
                  ):{' '}
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {gpsAdaptiveConfig.movingIntervalSec} dtk
                  </span>{' '}
                  · Diam (&le;{' '}
                  <span className="font-mono font-semibold text-slate-700 tabular-nums">
                    {gpsAdaptiveConfig.distanceThresholdMeters} m
                  </span>
                  ):{' '}
                  <span className="font-mono font-semibold text-blue-700 tabular-nums">
                    {gpsAdaptiveConfig.stationaryIntervalSec} dtk
                  </span>{' '}
                  · Otomatis berhenti saat Check-Out
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAdaptiveOpen((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 self-start sm:self-auto whitespace-nowrap"
            >
              {adaptiveOpen ? 'Tutup Pengaturan' : 'Ubah Pengaturan'}
            </button>
          </div>

          {adaptiveOpen && (
            <form
              onSubmit={handleSaveAdaptiveConfig}
              className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interval Mode Gerak (detik)
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  required
                  value={movingSecInput}
                  onChange={(e) => setMovingSecInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                />
                <span className="text-[11px] text-slate-400">
                  Default: 60 dtk (10–300)
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interval Mode Diam (detik)
                </label>
                <input
                  type="number"
                  min={60}
                  max={600}
                  required
                  value={stationarySecInput}
                  onChange={(e) => setStationarySecInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                />
                <span className="text-[11px] text-slate-400">
                  Default: 150 dtk (60–600)
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ambang Jarak Gerak (meter)
                </label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  required
                  value={thresholdMInput}
                  onChange={(e) => setThresholdMInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                />
                <span className="text-[11px] text-slate-400">
                  Default: 15 m (5–500)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateGpsAdaptiveConfig(DEFAULT_GPS_ADAPTIVE_CONFIG);
                    setAdaptiveOpen(false);
                  }}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  Reset Default
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {data.trackingGroups.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Navigation className="w-9 h-9 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              Belum ada Group Tracking GPS
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Buat group tracking pertama untuk mengelompokkan petugas lapangan, menetapkan jadwal aktif GPS, dan memberikan akses pantau kepada Admin GPS.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddTrackingGroup}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Group Tracking Pertama</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data.trackingGroups.map((grp) => {
          const members = data.employees.filter((e) =>
            grp.member_ids.includes(e.id_karyawan)
          );
          const linkedEvent = grp.event_id
            ? data.events.find((ev) => ev.id === grp.event_id)
            : undefined;
          const gpsAdminMonitors = data.adminUsers.filter(
            (a) =>
              a.role === 'gps_admin' &&
              (a.monitored_group_ids || []).includes(grp.id)
          );
          const employeeMonitors = data.employees.filter((e) =>
            (e.monitored_group_ids || []).includes(grp.id)
          );
          const monitorNames = [
            ...gpsAdminMonitors.map((a) => `${a.nama} (Admin GPS)`),
            ...employeeMonitors.map((e) => e.nama),
          ];
          const schedEval = evaluateTrackingGroupSchedule(grp, effectiveNow);

          return (
            <div
              key={grp.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                      <Navigation className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate">{grp.nama_group}</span>
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {grp.tipe_konteks === 'event'
                        ? 'Konteks: Event Khusus'
                        : 'Konteks: Absensi Reguler'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-xs font-medium rounded border shrink-0 ${
                      schedEval.isWithinSchedule
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {schedEval.statusLabel}
                  </span>
                </div>

                <p className="text-xs text-slate-600">{grp.deskripsi}</p>

                {linkedEvent && (
                  <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Event Terkait: <strong>{linkedEvent.nama_event}</strong>
                  </div>
                )}

                {/* Schedule windows summary */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      Jadwal Aktif GPS
                    </span>
                    <span className="text-[11px] font-medium text-slate-600">
                      {schedEval.rule === 'auto_pause'
                        ? 'Pause Otomatis di Luar Jam'
                        : 'Tetap Aktif (Label Luar Jadwal)'}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {(grp.schedule_windows || []).map((win, idx) => (
                      <div
                        key={idx}
                        className="text-xs font-mono tabular-nums text-slate-700"
                      >
                        {formatScheduleWindowSummary(win)}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-xs text-slate-700 space-y-1 pt-0.5">
                  <div>
                    <span className="font-semibold text-slate-900">
                      Anggota Terpantau ({members.length}):
                    </span>{' '}
                    <span className="text-slate-600">
                      {members.length > 0
                        ? members.map((m) => m.nama).join(', ')
                        : 'Belum ada anggota'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">
                      Pemantau Berwenang ({monitorNames.length}):
                    </span>{' '}
                    <span className="text-slate-600">
                      {monitorNames.length > 0
                        ? monitorNames.join(', ')
                        : 'Hanya Master Admin'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEditTrackingGroup(grp)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Edit Group & Jadwal
                </button>
                <button
                  type="button"
                  onClick={() => deleteTrackingGroup(grp.id)}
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

      {/* MODAL TAMBAH / EDIT GROUP TRACKING GPS */}
      {groupModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingGroup
                  ? 'Edit Group & Jadwal Tracking GPS'
                  : 'Tambah Group Tracking GPS'}
              </h3>
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveTrackingGroup}
              className="p-5 space-y-4 text-sm overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Group *
                  </label>
                  <input
                    required
                    type="text"
                    value={groupForm.nama_group}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, nama_group: e.target.value })
                    }
                    placeholder="Contoh: Tim Teknis Lapangan"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Deskripsi Singkat *
                  </label>
                  <input
                    required
                    type="text"
                    value={groupForm.deskripsi}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, deskripsi: e.target.value })
                    }
                    placeholder="Cakupan tim atau wilayah pantauan..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Konteks Tracking *
                  </label>
                  <select
                    value={groupForm.tipe_konteks}
                    onChange={(e) => {
                      const nextCtx = e.target.value as TrackingGroupContext;
                      setGroupForm((prev) => ({
                        ...prev,
                        tipe_konteks: nextCtx,
                        schedule_windows: prev.schedule_windows.map((w, idx) =>
                          idx === 0
                            ? {
                                ...w,
                                mode:
                                  nextCtx === 'event' ? 'specific_date' : 'days',
                                specific_date:
                                  w.specific_date || getTodayDateKey(),
                              }
                            : w
                        ),
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="attendance">Absensi Reguler</option>
                    <option value="event">Event Tertentu</option>
                  </select>
                </div>

                {groupForm.tipe_konteks === 'event' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Pilih Event Terkait
                    </label>
                    <select
                      value={groupForm.event_id}
                      onChange={(e) =>
                        setGroupForm({
                          ...groupForm,
                          event_id: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {data.events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.nama_event}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Pengaturan Waktu Aktif (schedule_windows) */}
              <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Pengaturan Jadwal & Rentang Waktu Aktif GPS
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Tentukan hari/tanggal aktif, jam mulai–selesai, dan aturan saat di luar jam jadwal.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setGroupForm((prev) => ({
                        ...prev,
                        schedule_windows: [
                          ...prev.schedule_windows,
                          createDefaultWindow(prev.tipe_konteks),
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Rentang</span>
                  </button>
                </div>

                {groupForm.schedule_windows.map((win, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-lg p-3 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-xs">
                        <button
                          type="button"
                          onClick={() => updateWindow(idx, { mode: 'days' })}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            win.mode === 'days'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Hari Aktif Mingguan
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateWindow(idx, {
                              mode: 'specific_date',
                              specific_date:
                                win.specific_date || getTodayDateKey(),
                            })
                          }
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            win.mode === 'specific_date'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Tanggal Tertentu (Event)
                        </button>
                      </div>

                      {groupForm.schedule_windows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setGroupForm((prev) => ({
                              ...prev,
                              schedule_windows: prev.schedule_windows.filter(
                                (_, i) => i !== idx
                              ),
                            }))
                          }
                          className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>

                    {win.mode === 'days' ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-700">
                            Hari Aktif:
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                updateWindow(idx, {
                                  active_days: [
                                    'senin',
                                    'selasa',
                                    'rabu',
                                    'kamis',
                                    'jumat',
                                  ],
                                })
                              }
                              className="text-blue-600 hover:text-blue-700 font-medium"
                            >
                              Senin–Jumat
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateWindow(idx, {
                                  active_days: [...ALL_DAYS],
                                })
                              }
                              className="text-slate-600 hover:text-slate-800 font-medium"
                            >
                              Setiap Hari
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                          {ALL_DAYS.map((day) => {
                            const checked = win.active_days.includes(day);
                            return (
                              <label
                                key={day}
                                className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-blue-50 border-blue-300 text-blue-800 font-medium'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleWindowDay(idx, day)}
                                  className="w-3.5 h-3.5 rounded text-blue-600"
                                />
                                <span>{DAY_LABELS[day].slice(0, 3)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                        <div className="flex-1">
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Tanggal Aktif Tertentu
                          </label>
                          <input
                            type="date"
                            value={win.specific_date || ''}
                            onChange={(e) =>
                              updateWindow(idx, {
                                specific_date: e.target.value,
                              })
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        {groupForm.tipe_konteks === 'event' && selectedEventObj && (
                          <button
                            type="button"
                            onClick={() =>
                              updateWindow(idx, {
                                specific_date: selectedEventObj.tanggal,
                                start_time: selectedEventObj.jam_mulai,
                                end_time: selectedEventObj.jam_selesai,
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap"
                          >
                            Samakan Jadwal Event
                          </button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Jam Mulai *
                        </label>
                        <input
                          required
                          type="time"
                          value={win.start_time}
                          onChange={(e) =>
                            updateWindow(idx, { start_time: e.target.value })
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Jam Selesai *
                        </label>
                        <input
                          required
                          type="time"
                          value={win.end_time}
                          onChange={(e) =>
                            updateWindow(idx, { end_time: e.target.value })
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Aturan di Luar Jam Jadwal
                        </label>
                        <select
                          value={win.out_of_schedule_rule}
                          onChange={(e) =>
                            updateWindow(idx, {
                              out_of_schedule_rule: e.target
                                .value as OutOfScheduleRule,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="auto_pause">
                            Pause Otomatis (Tidak Kirim GPS)
                          </option>
                          <option value="allow_with_label">
                            Tetap Aktif (Label Luar Jadwal)
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Anggota Group */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Pilih Anggota Karyawan ({groupForm.member_ids.length}{' '}
                    terpilih)
                  </label>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setGroupForm({
                          ...groupForm,
                          member_ids: data.employees
                            .filter((e) => e.is_gps_tracked)
                            .map((e) => e.id_karyawan),
                        })
                      }
                      className="text-emerald-700 hover:text-emerald-800 font-medium"
                    >
                      Pilih Karyawan GPS Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGroupForm({
                          ...groupForm,
                          member_ids: data.employees.map((e) => e.id_karyawan),
                        })
                      }
                      className="text-blue-600 hover:text-blue-700 font-medium"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGroupForm({ ...groupForm, member_ids: [] })
                      }
                      className="text-slate-500 hover:text-slate-700"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {data.employees.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Belum ada data karyawan terdaftar. Anda tetap dapat menyimpan group sekarang lalu menambahkan anggota nanti.
                    </div>
                  ) : (
                    data.employees.map((emp) => {
                      const checked = groupForm.member_ids.includes(
                        emp.id_karyawan
                      );
                      return (
                        <label
                          key={emp.id_karyawan}
                          className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setGroupForm((prev) => ({
                                  ...prev,
                                  member_ids: checked
                                    ? prev.member_ids.filter(
                                        (id) => id !== emp.id_karyawan
                                      )
                                    : [...prev.member_ids, emp.id_karyawan],
                                }))
                              }
                              className="w-4 h-4 rounded text-blue-600"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {emp.nama}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {emp.jabatan} · {emp.departemen}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${
                                emp.is_gps_tracked
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-50 text-slate-500 border-slate-200'
                              }`}
                            >
                              {emp.is_gps_tracked ? 'GPS Aktif' : 'Non-GPS'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {emp.id_karyawan}
                            </span>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>

                <label className="flex items-center gap-2 mt-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupForm.autoEnableGpsForMembers}
                    onChange={(e) =>
                      setGroupForm({
                        ...groupForm,
                        autoEnableGpsForMembers: e.target.checked,
                      })
                    }
                    className="w-4 h-4 rounded text-blue-600"
                  />
                  <span className="text-xs text-slate-700">
                    Otomatis aktifkan Pelacakan GPS untuk semua anggota group yang dipilih
                  </span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Simpan Group & Jadwal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
