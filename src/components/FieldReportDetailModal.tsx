import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Images,
  MapPin,
  Maximize2,
  MessageSquare,
  RefreshCw,
  Send,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import {
  FieldReport,
  FieldReportReply,
  ReportResolutionStatus,
} from '../types/attendance';
import {
  canUserUpdateReportResolution,
  formatTanggalID,
  getFieldReportPhotos,
} from '../utils/attendanceUtils';
import { getResolutionStatusBadge, StatusIndicator } from './StatusText';

interface FieldReportDetailModalProps {
  report: FieldReport | null;
  canReview?: boolean;
  onClose: () => void;
}

export const FieldReportDetailModal: React.FC<FieldReportDetailModalProps> = ({
  report,
  canReview = false,
  onClose,
}) => {
  const {
    data,
    currentUser,
    currentAdmin,
    activeRole,
    reviewFieldReport,
    addFieldReportReply,
    updateFieldReportResolutionStatus,
    markFieldReportRead,
    setPhotoPreview,
  } = useAttendance();
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (!report) return;
    setReplyText('');
    markFieldReportRead(report.id);
    if (canReview && report.status === 'Belum Dibaca') {
      reviewFieldReport({ reportId: report.id, markReviewed: true });
    }
  }, [report?.id, canReview]);

  const liveReport = useMemo(() => {
    if (!report) return null;
    return data.fieldReports.find((r) => r.id === report.id) || report;
  }, [data.fieldReports, report]);

  const sortedReplies = useMemo<FieldReportReply[]>(() => {
    if (!liveReport) return [];
    const base = [...(liveReport.replies || [])];
    if (base.length === 0 && liveReport.manager_note) {
      const mgr = data.employees.find(
        (e) => e.id_karyawan === liveReport.manager_id
      );
      base.push({
        id: `legacy-${liveReport.id}`,
        report_id: liveReport.id,
        sender_id: liveReport.manager_id || 'MGR',
        sender_name: mgr?.nama || 'Manager',
        sender_role_label: `${mgr?.jabatan || 'Manager'} (Atasan)`,
        message: liveReport.manager_note,
        created_at: liveReport.reviewed_at || `${liveReport.tanggal} ${liveReport.waktu}`,
        created_iso: liveReport.created_iso,
      });
    }
    return base.sort((a, b) => a.created_iso.localeCompare(b.created_iso));
  }, [liveReport, data.employees]);

  if (!report || !liveReport) return null;

  const reporter = data.employees.find(
    (e) => e.id_karyawan === liveReport.employee_id
  );
  const manager = data.employees.find(
    (e) => e.id_karyawan === liveReport.manager_id
  );
  const selectedRecipients = (liveReport.recipient_ids || [])
    .map((id) => data.employees.find((e) => e.id_karyawan === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const viewerId = currentUser?.id_karyawan || currentAdmin?.id;
  const canUpdateResolution = canUserUpdateReportResolution({
    report: liveReport,
    currentUser,
    currentAdmin,
    activeRole,
    employees: data.employees,
  });
  const resolutionBadge = getResolutionStatusBadge(liveReport.resolution_status);

  const canReply = Boolean(
    canReview ||
      currentAdmin?.role === 'admin' ||
      (currentUser &&
        (liveReport.employee_id === currentUser.id_karyawan ||
          liveReport.manager_id === currentUser.id_karyawan ||
          (liveReport.recipient_ids || []).includes(currentUser.id_karyawan)))
  );

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    const res = addFieldReportReply({
      reportId: liveReport.id,
      message: replyText,
    });
    if (res.ok) {
      setReplyText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Detail Laporan Lapangan"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">
                {liveReport.kategori}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatTanggalID(liveReport.tanggal)} {liveReport.waktu}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-mono tabular-nums">
                  {sortedReplies.length} balasan
                </span>
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-semibold text-slate-900">
              {liveReport.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Tutup detail laporan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 overflow-y-auto">
          {/* Kolom Kiri: Galeri Foto Bukti (1-3 Foto) & GPS */}
          <div className="md:col-span-5 space-y-3">
            {(() => {
              const reportPhotos = getFieldReportPhotos(liveReport);
              const openLightbox = (photoIdx: number) => {
                setPhotoPreview({
                  title: liveReport.title,
                  subtitle: `${reporter?.nama || liveReport.employee_id} · ${liveReport.kategori}`,
                  photoUrl: reportPhotos[photoIdx] || liveReport.photo,
                  photos: reportPhotos,
                  initialPhotoIndex: photoIdx,
                  waktu: `${formatTanggalID(liveReport.tanggal)} ${liveReport.waktu}`,
                  lokasi: `${liveReport.lat.toFixed(5)}, ${liveReport.lng.toFixed(5)}`,
                  lat: liveReport.lat,
                  lng: liveReport.lng,
                  extraNote: liveReport.description,
                });
              };
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Images className="w-3.5 h-3.5 text-blue-600" />
                      <span>Foto Bukti Lapangan</span>
                    </span>
                    {reportPhotos.length > 1 && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded">
                        {reportPhotos.length} Foto
                      </span>
                    )}
                  </div>

                  {reportPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openLightbox(0)}
                      className="group relative aspect-square w-full rounded-lg overflow-hidden bg-slate-100 border border-slate-200 hover:border-blue-500 block transition-all"
                      title="Klik untuk memperbesar foto"
                    >
                      <img
                        src={reportPhotos[0]}
                        alt={`${liveReport.title} - foto 1`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-150"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-slate-900/75 text-white rounded-md">
                        <Maximize2 className="w-3 h-3" />
                        <span>Perbesar</span>
                      </span>
                    </button>
                  )}

                  {reportPhotos.length > 1 && (
                    <div className="grid grid-cols-3 gap-2">
                      {reportPhotos.map((src, idx) => (
                        <button
                          key={`${idx}-${src.slice(0, 24)}`}
                          type="button"
                          onClick={() => openLightbox(idx)}
                          className="group relative aspect-square rounded-lg overflow-hidden border border-slate-200 hover:border-blue-500 bg-slate-100 transition-all"
                          title={`Buka preview penuh Foto ${idx + 1}`}
                        >
                          <img
                            src={src}
                            alt={`${liveReport.title} - thumbnail ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-900/75 text-white rounded">
                            {idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Koordinat GPS</span>
              </div>
              <div className="font-mono font-semibold text-slate-900 tabular-nums">
                {liveReport.lat.toFixed(6)}, {liveReport.lng.toFixed(6)}
              </div>
              <a
                href={`https://www.google.com/maps?q=${liveReport.lat},${liveReport.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 font-medium hover:text-blue-700"
              >
                <span>Lihat di Google Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Kolom Kanan: Info Pelapor, Penerima, Deskripsi & Thread Balasan */}
          <div className="md:col-span-7 flex flex-col space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs">
                <span className="text-slate-500 block">Pelapor</span>
                <span className="font-semibold text-slate-900 text-sm">
                  {reporter?.nama || liveReport.employee_id}
                </span>
                <span className="text-slate-500 block">
                  {reporter?.jabatan} · {reporter?.departemen}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 justify-end">
                <StatusIndicator
                  label={resolutionBadge.label}
                  tone={resolutionBadge.tone}
                  icon={resolutionBadge.icon}
                />
                <StatusIndicator
                  label={
                    liveReport.status === 'Sudah Ditinjau'
                      ? 'Sudah Ditinjau'
                      : 'Belum Dibaca'
                  }
                  tone={
                    liveReport.status === 'Sudah Ditinjau'
                      ? 'success'
                      : 'warning'
                  }
                  icon={
                    liveReport.status === 'Sudah Ditinjau' ? 'check' : 'clock'
                  }
                />
              </div>
            </div>

            {/* Kontrol / Info Status Penyelesaian Insiden */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  Status Penyelesaian Insiden
                </span>
                {liveReport.status_updated_by && (
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Diperbarui oleh {liveReport.status_updated_by} ·{' '}
                    {liveReport.status_updated_at || ''}
                  </span>
                )}
              </div>

              {canUpdateResolution ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Terbuka', 'Sedang Diproses', 'Selesai'] as ReportResolutionStatus[]).map(
                    (st) => {
                      const active =
                        (liveReport.resolution_status || 'Terbuka') === st;
                      const activeCls =
                        st === 'Selesai'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : st === 'Sedang Diproses'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-red-600 text-white border-red-600';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            updateFieldReportResolutionStatus({
                              reportId: liveReport.id,
                              nextStatus: st,
                            })
                          }
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors text-center ${
                            active
                              ? activeCls
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    }
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusIndicator
                    label={resolutionBadge.label}
                    tone={resolutionBadge.tone}
                    icon={resolutionBadge.icon}
                  />
                  <span className="text-[11px] text-slate-500">
                    Hanya dapat diperbarui oleh Manager atau karyawan penerima.
                  </span>
                </div>
              )}
            </div>

            {/* Daftar Penerima */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 font-medium bg-white border border-slate-200 rounded text-slate-700">
                  <UserCheck className="w-3 h-3 text-blue-600" />
                  <span>
                    Atasan: {manager ? manager.nama : 'Belum ditunjuk'}
                  </span>
                </span>
                {selectedRecipients.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 font-medium bg-blue-50 border border-blue-200 rounded text-blue-800">
                    <Users className="w-3 h-3 text-blue-600" />
                    <span>
                      Penerima:{' '}
                      {selectedRecipients.map((r) => r.nama).join(', ')}
                    </span>
                  </span>
                )}
              </div>
              {selectedRecipients.length === 0 && (
                <div className="text-[11px] text-slate-500">
                  Tidak ada karyawan penerima tambahan yang dipilih.
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-500">
                Penjelasan Kejadian / Pekerjaan
              </div>
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {liveReport.description}
              </p>
            </div>

            {/* Thread Balasan / Diskusi */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                  <span>Diskusi & Balasan ({sortedReplies.length})</span>
                </div>
                {canReview && liveReport.status === 'Belum Dibaca' ? (
                  <button
                    type="button"
                    onClick={() =>
                      reviewFieldReport({
                        reportId: liveReport.id,
                        markReviewed: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tandai Sudah Ditinjau</span>
                  </button>
                ) : liveReport.reviewed_at ? (
                  <span className="text-[11px] text-slate-500 flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>Ditinjau {liveReport.reviewed_at}</span>
                  </span>
                ) : null}
              </div>

              {sortedReplies.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  Belum ada balasan dari Manager maupun penerima lainnya.
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {sortedReplies.map((reply) => {
                    const isMine = viewerId === reply.sender_id;
                    if (reply.is_status_log) {
                      return (
                        <div
                          key={reply.id}
                          className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-100/80 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <RefreshCw className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>
                              <strong className="text-slate-900">
                                {reply.sender_name}
                              </strong>{' '}
                              {reply.message.charAt(0).toLowerCase() +
                                reply.message.slice(1)}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {reply.created_at}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={reply.id}
                        className={`p-3 rounded-lg border text-xs space-y-1 ${
                          isMine
                            ? 'bg-blue-50/70 border-blue-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">
                              {reply.sender_name}
                            </span>
                            {isMine && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-600 text-white rounded">
                                Anda
                              </span>
                            )}
                            <span className="text-[11px] text-slate-500">
                              · {reply.sender_role_label}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {reply.created_at}
                          </span>
                        </div>
                        <p className="text-slate-800 leading-relaxed whitespace-pre-line">
                          {reply.message}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {canReply && (
                <form onSubmit={handleSendReply} className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Tulis balasan, arahan, atau konfirmasi tindak lanjut..."
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Balasan dapat dilihat pelapor, atasan, dan seluruh penerima.
                    </span>
                    <button
                      type="submit"
                      disabled={!replyText.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Kirim Balasan</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
