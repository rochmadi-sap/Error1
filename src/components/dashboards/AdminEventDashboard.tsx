import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  Edit3,
  Eye,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAttendance } from '../../context/AttendanceContext';
import { CompanyEvent, EventStatus } from '../../types/attendance';
import {
  exportToCSV,
  formatDistanceMeters,
  formatTanggalID,
  getTodayDateKey,
} from '../../utils/attendanceUtils';
import {
  getRadiusStatusTone,
  getTimeStatusTone,
  StatusIndicator,
} from '../StatusText';
import { LocationMapPicker } from '../LocationMapPicker';
import { TrackingGroupManager } from '../TrackingGroupManager';

interface EventFormState {
  id?: string;
  nama_event: string;
  deskripsi: string;
  tanggal: string;
  jam_mulai: string;
  jam_selesai: string;
  nama_lokasi_event: string;
  latitude: string;
  longitude: string;
  radius_meter: string;
  toleransi_menit: string;
  status_event: EventStatus;
}

const EMPTY_EVENT_FORM = (): EventFormState => ({
  nama_event: '',
  deskripsi: '',
  tanggal: getTodayDateKey(),
  jam_mulai: '09:00',
  jam_selesai: '12:00',
  nama_lokasi_event: '',
  latitude: '',
  longitude: '',
  radius_meter: '150',
  toleransi_menit: '15',
  status_event: 'Aktif',
});

export const AdminEventDashboard: React.FC = () => {
  const {
    data,
    currentUser,
    currentAdmin,
    addEvent,
    updateEvent,
    deleteEvent,
    updateEventParticipants,
    setPhotoPreview,
    showToast,
  } = useAttendance();

  const [adminEventTab, setAdminEventTab] = useState<'events' | 'groups'>(
    'events'
  );
  const [statusFilter, setStatusFilter] = useState<'Semua' | EventStatus>('Semua');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [monitorFilter, setMonitorFilter] = useState<
    'all' | 'present' | 'absent' | 'outside'
  >('all');

  // Event create/edit modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState<EventFormState>(EMPTY_EVENT_FORM);

  // Participants modal
  const [participantsEventId, setParticipantsEventId] = useState<string | null>(
    null
  );
  const [draftParticipants, setDraftParticipants] = useState<string[]>([]);
  const [participantSearch, setParticipantSearch] = useState('');

  // Delete confirmation modal
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedEvent = data.events.find((ev) => ev.id === selectedEventId);
  const filteredEvents = data.events.filter((ev) =>
    statusFilter === 'Semua' ? true : ev.status_event === statusFilter
  );

  const departments = Array.from(
    new Set(data.employees.map((e) => e.departemen))
  );

  const openCreateModal = () => {
    setFormState(EMPTY_EVENT_FORM());
    setIsFormOpen(true);
  };

  const openEditModal = (ev: CompanyEvent) => {
    setFormState({
      id: ev.id,
      nama_event: ev.nama_event,
      deskripsi: ev.deskripsi,
      tanggal: ev.tanggal,
      jam_mulai: ev.jam_mulai,
      jam_selesai: ev.jam_selesai,
      nama_lokasi_event: ev.nama_lokasi_event,
      latitude: String(ev.latitude),
      longitude: String(ev.longitude),
      radius_meter: String(ev.radius_meter),
      toleransi_menit: String(ev.toleransi_menit),
      status_event: ev.status_event,
    });
    setIsFormOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(formState.latitude.trim().replace(',', '.'));
    const lng = parseFloat(formState.longitude.trim().replace(',', '.'));
    const radius = Math.max(10, parseInt(formState.radius_meter, 10) || 100);
    const toleransi = parseInt(formState.toleransi_menit, 10) || 15;

    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      showToast(
        'Latitude (-90 s/d 90) dan Longitude (-180 s/d 180) harus berupa angka valid.',
        'error'
      );
      return;
    }

    if (formState.id) {
      const existing = data.events.find((ev) => ev.id === formState.id);
      if (!existing) return;
      updateEvent({
        ...existing,
        nama_event: formState.nama_event.trim(),
        deskripsi: formState.deskripsi.trim(),
        tanggal: formState.tanggal,
        jam_mulai: formState.jam_mulai,
        jam_selesai: formState.jam_selesai,
        nama_lokasi_event: formState.nama_lokasi_event.trim(),
        latitude: lat,
        longitude: lng,
        radius_meter: radius,
        toleransi_menit: toleransi,
        status_event: formState.status_event,
      });
    } else {
      addEvent({
        nama_event: formState.nama_event.trim(),
        deskripsi: formState.deskripsi.trim(),
        tanggal: formState.tanggal,
        jam_mulai: formState.jam_mulai,
        jam_selesai: formState.jam_selesai,
        nama_lokasi_event: formState.nama_lokasi_event.trim(),
        latitude: lat,
        longitude: lng,
        radius_meter: radius,
        toleransi_menit: toleransi,
        status_event: formState.status_event,
        participant_ids: [],
        created_by: currentUser?.id_karyawan || currentAdmin?.id || 'ADMIN',
      });
    }
    setIsFormOpen(false);
  };

  const openParticipantsModal = (ev: CompanyEvent) => {
    setParticipantsEventId(ev.id);
    setDraftParticipants([...ev.participant_ids]);
    setParticipantSearch('');
  };

  const toggleParticipant = (empId: string) => {
    setDraftParticipants((prev) =>
      prev.includes(empId)
        ? prev.filter((id) => id !== empId)
        : [...prev, empId]
    );
  };

  const selectByDepartment = (dept: string) => {
    const deptIds = data.employees
      .filter((e) => e.departemen === dept)
      .map((e) => e.id_karyawan);
    setDraftParticipants((prev) => Array.from(new Set([...prev, ...deptIds])));
  };

  const saveParticipants = () => {
    if (!participantsEventId) return;
    updateEventParticipants(participantsEventId, draftParticipants);
    setParticipantsEventId(null);
  };

  // Detail Monitoring View untuk 1 Event
  const renderEventMonitoring = (ev: CompanyEvent) => {
    const logs = data.eventAttendances.filter((ea) => ea.event_id === ev.id);
    const totalRegistered = ev.participant_ids.length;
    const totalPresent = ev.participant_ids.filter((pid) =>
      logs.some((l) => l.employee_id === pid)
    ).length;
    const totalAbsent = Math.max(0, totalRegistered - totalPresent);
    const totalOutsideRadius = logs.filter(
      (l) => l.radius_status === 'Di Luar Radius'
    ).length;

    const participantRows = ev.participant_ids
      .map((pid) => {
        const emp = data.employees.find((e) => e.id_karyawan === pid);
        const log = logs.find((l) => l.employee_id === pid);
        return { emp, log, pid };
      })
      .filter((row) => row.emp !== undefined)
      .filter((row) => {
        if (monitorFilter === 'present') return Boolean(row.log);
        if (monitorFilter === 'absent') return !row.log;
        if (monitorFilter === 'outside')
          return row.log?.radius_status === 'Di Luar Radius';
        return true;
      });

    const handleExportEventCSV = () => {
      exportToCSV(
        `rekap-event-${ev.id}.csv`,
        [
          'ID Karyawan',
          'Nama',
          'Departemen',
          'Status Kehadiran',
          'Jam Check-In',
          'Status Waktu',
          'Jarak (m)',
          'Status Radius',
        ],
        participantRows.map(({ emp, log }) => [
          emp?.id_karyawan,
          emp?.nama,
          emp?.departemen,
          log ? 'Hadir' : 'Belum Hadir',
          log?.check_in_time || '-',
          log?.time_status || '-',
          log?.distance_m ?? '-',
          log?.radius_status || '-',
        ])
      );
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedEventId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Daftar Event</span>
            </button>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {ev.nama_event}
            </h1>
            <p className="text-xs text-slate-500">
              {formatTanggalID(ev.tanggal)} · {ev.jam_mulai}–{ev.jam_selesai} ·{' '}
              {ev.nama_lokasi_event} (Radius {ev.radius_meter}m · Toleransi{' '}
              {ev.toleransi_menit}m)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openParticipantsModal(ev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>Atur Peserta ({ev.participant_ids.length})</span>
            </button>
            <button
              type="button"
              onClick={handleExportEventCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Ringkasan Statistik Event */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Total Peserta Terdaftar
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {totalRegistered}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Sudah Hadir
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {totalPresent}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Belum Hadir
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
              {totalAbsent}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Di Luar Radius
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-red-600 mt-1">
              {totalOutsideRadius}
            </div>
          </div>
        </div>

        {/* Tabel Detail Kehadiran Peserta */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Detail Kehadiran Peserta
            </h2>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              {(
                [
                  ['all', 'Semua'],
                  ['present', 'Sudah Hadir'],
                  ['absent', 'Belum Hadir'],
                  ['outside', 'Luar Radius'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMonitorFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    monitorFilter === key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {participantRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {ev.participant_ids.length === 0
                ? 'Belum ada peserta terdaftar pada event ini. Klik "Atur Peserta" untuk menambahkan.'
                : 'Tidak ada peserta yang sesuai dengan filter ini.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Peserta</th>
                    <th className="py-3 px-4">Jam Check-In</th>
                    <th className="py-3 px-4">Status Waktu</th>
                    <th className="py-3 px-4">Jarak & Radius</th>
                    <th className="py-3 px-4 text-right">Foto Selfie</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {participantRows.map(({ emp, log, pid }) => {
                    if (!emp) return null;
                    return (
                      <tr key={pid} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {emp.nama}
                          </div>
                          <div className="text-xs text-slate-500">
                            {emp.id_karyawan} · {emp.departemen}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {log ? log.check_in_time : '-'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {log ? (
                            <StatusIndicator
                              label={log.time_status}
                              tone={getTimeStatusTone(log.time_status)}
                              icon="clock"
                            />
                          ) : (
                            <StatusIndicator
                              label="Belum Hadir"
                              tone="neutral"
                              icon="x"
                            />
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {log ? (
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs tabular-nums text-slate-700">
                                {formatDistanceMeters(log.distance_m)}
                              </span>
                              <StatusIndicator
                                label={log.radius_status}
                                tone={getRadiusStatusTone(log.radius_status)}
                                icon="map"
                              />
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {log ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoPreview({
                                  title: `${ev.nama_event} · ${emp.nama}`,
                                  subtitle: `${emp.departemen} · ${formatTanggalID(log.tanggal)}`,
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
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                            >
                              <img
                                src={log.photo}
                                alt={emp.nama}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded object-cover"
                              />
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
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
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {!selectedEvent && (
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setAdminEventTab('events')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              adminEventTab === 'events'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar & Monitoring Event
          </button>
          <button
            type="button"
            onClick={() => setAdminEventTab('groups')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              adminEventTab === 'groups'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Group & Jadwal Tracking GPS ({data.trackingGroups.length})
          </button>
        </div>
      )}

      {selectedEvent ? (
        renderEventMonitoring(selectedEvent)
      ) : adminEventTab === 'groups' ? (
        <TrackingGroupManager defaultContext="event" />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Manajemen Event Perusahaan
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                Daftar & Monitoring Event
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['Semua', 'Aktif', 'Selesai'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      statusFilter === tab
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Event Baru</span>
              </button>
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Calendar className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                Belum ada event pada kategori ini.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Event Pertama</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredEvents.map((ev) => {
                const logs = data.eventAttendances.filter(
                  (ea) => ea.event_id === ev.id
                );
                const presentCount = ev.participant_ids.filter((pid) =>
                  logs.some((l) => l.employee_id === pid)
                ).length;

                return (
                  <article
                    key={ev.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-xs text-slate-500">
                          {formatTanggalID(ev.tanggal)} ·{' '}
                          <span className="font-mono tabular-nums">
                            {ev.jam_mulai}–{ev.jam_selesai}
                          </span>
                        </div>
                        <StatusIndicator
                          label={ev.status_event}
                          tone={
                            ev.status_event === 'Aktif' ? 'success' : 'neutral'
                          }
                          icon={ev.status_event === 'Aktif' ? 'check' : 'clock'}
                        />
                      </div>

                      <h3 className="text-base sm:text-lg font-semibold text-slate-900">
                        {ev.nama_event}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {ev.deskripsi}
                      </p>

                      <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{ev.nama_lokasi_event}</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          Radius {ev.radius_meter}m · Toleransi{' '}
                          {ev.toleransi_menit}m
                        </span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-600 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-slate-400" />
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {presentCount}/{ev.participant_ids.length}
                        </span>
                        <span>peserta hadir</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openParticipantsModal(ev)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                        >
                          Peserta
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          className="p-1.5 text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                          title="Edit Event"
                          aria-label={`Edit ${ev.nama_event}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ev.id)}
                          className="p-1.5 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                          title="Hapus Event"
                          aria-label={`Hapus ${ev.nama_event}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMonitorFilter('all');
                            setSelectedEventId(ev.id);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                        >
                          Monitoring
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal Tambah / Edit Event */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Form Event"
        >
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {formState.id ? 'Edit Event' : 'Buat Event Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4 text-sm overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Event *
                </label>
                <input
                  required
                  type="text"
                  value={formState.nama_event}
                  onChange={(e) =>
                    setFormState({ ...formState, nama_event: e.target.value })
                  }
                  placeholder="Contoh: Town Hall Q4 2026"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={formState.deskripsi}
                  onChange={(e) =>
                    setFormState({ ...formState, deskripsi: e.target.value })
                  }
                  placeholder="Agenda atau catatan singkat event..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal *
                  </label>
                  <input
                    required
                    type="date"
                    value={formState.tanggal}
                    onChange={(e) =>
                      setFormState({ ...formState, tanggal: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Mulai *
                  </label>
                  <input
                    required
                    type="time"
                    value={formState.jam_mulai}
                    onChange={(e) =>
                      setFormState({ ...formState, jam_mulai: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Selesai *
                  </label>
                  <input
                    required
                    type="time"
                    value={formState.jam_selesai}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        jam_selesai: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <LocationMapPicker
                latitude={formState.latitude}
                longitude={formState.longitude}
                radiusMeter={parseInt(formState.radius_meter, 10) || 150}
                accentColor="amber"
                onCoordinatesChange={({ lat, lng, suggestedName, source }) => {
                  setFormState((prev) => ({
                    ...prev,
                    latitude: lat.toFixed(6),
                    longitude: lng.toFixed(6),
                    nama_lokasi_event:
                      source === 'search' &&
                      !prev.nama_lokasi_event.trim() &&
                      suggestedName
                        ? suggestedName
                        : prev.nama_lokasi_event,
                  }));
                }}
                onApplyPlaceDetails={({ name, address }) => {
                  setFormState((prev) => ({
                    ...prev,
                    nama_lokasi_event: name
                      ? address && address !== name
                        ? `${name} — ${address.split(',').slice(0, 2).join(', ')}`
                        : name
                      : prev.nama_lokasi_event,
                  }));
                }}
                onRadiusChange={(r) =>
                  setFormState((prev) => ({
                    ...prev,
                    radius_meter: String(r),
                  }))
                }
              />

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lokasi Event *
                </label>
                <input
                  required
                  type="text"
                  value={formState.nama_lokasi_event}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      nama_lokasi_event: e.target.value,
                    })
                  }
                  placeholder="Contoh: Auditorium Kantor Pusat Lt. 12"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Latitude *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.latitude}
                    onChange={(e) =>
                      setFormState({ ...formState, latitude: e.target.value })
                    }
                    placeholder="-6.200000"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Longitude *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.longitude}
                    onChange={(e) =>
                      setFormState({ ...formState, longitude: e.target.value })
                    }
                    placeholder="106.800000"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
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
                    value={formState.radius_meter}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        radius_meter: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Toleransi (mnt)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={formState.toleransi_menit}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        toleransi_menit: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status Event
                </label>
                <select
                  value={formState.status_event}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      status_event: e.target.value as EventStatus,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  {formState.id ? 'Simpan Perubahan' : 'Simpan Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Manajemen Peserta Event */}
      {participantsEventId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Manajemen Peserta Event"
        >
          <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Pilih Peserta Event
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Terpilih: {draftParticipants.length} dari{' '}
                  {data.employees.length} karyawan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParticipantsEventId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraftParticipants(
                      data.employees.map((e) => e.id_karyawan)
                    )
                  }
                  className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setDraftParticipants([])}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                >
                  Kosongkan
                </button>
                {departments.map((dept) => (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => selectByDepartment(dept)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                  >
                    + {dept}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={participantSearch}
                onChange={(e) => setParticipantSearch(e.target.value)}
                placeholder="Cari nama atau departemen karyawan..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="overflow-y-auto divide-y divide-slate-200 flex-1">
              {data.employees.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada data karyawan terdaftar. Tambahkan karyawan terlebih dahulu melalui Master Data Karyawan agar dapat dipilih sebagai peserta event.
                </div>
              ) : (
                data.employees
                  .filter(
                    (e) =>
                      e.nama
                        .toLowerCase()
                        .includes(participantSearch.toLowerCase()) ||
                      e.departemen
                        .toLowerCase()
                        .includes(participantSearch.toLowerCase())
                  )
                  .map((emp) => {
                    const checked = draftParticipants.includes(emp.id_karyawan);
                    return (
                      <label
                        key={emp.id_karyawan}
                        className="flex items-center justify-between px-5 py-3 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleParticipant(emp.id_karyawan)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {emp.nama}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {emp.id_karyawan} · {emp.jabatan} · {emp.departemen}
                            </div>
                          </div>
                        </div>
                      </label>
                    );
                  })
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() => setParticipantsEventId(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveParticipants}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Simpan Peserta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Event */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Hapus Event Ini?
            </h3>
            <p className="text-xs text-slate-600">
              Data kehadiran peserta pada event ini juga akan terhapus secara permanen.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteEvent(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="px-3.5 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
