import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  AttendanceStatusSummary,
  ReportResolutionStatus,
} from '../types/attendance';

interface StatusIndicatorProps {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  icon?: 'check' | 'clock' | 'alert' | 'map' | 'x' | 'process';
}

const TONE_CLASSES: Record<StatusIndicatorProps['tone'], string> = {
  success: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  warning: 'text-amber-700 bg-amber-50 border-amber-200',
  danger: 'text-red-700 bg-red-50 border-red-200',
  info: 'text-blue-700 bg-blue-50 border-blue-200',
  neutral: 'text-slate-700 bg-slate-100 border-slate-200',
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  label,
  tone,
  icon = 'check',
}) => {
  const IconComp =
    icon === 'clock'
      ? Clock
      : icon === 'alert'
        ? AlertTriangle
        : icon === 'map'
          ? MapPin
          : icon === 'x'
            ? XCircle
            : icon === 'process'
              ? RefreshCw
              : CheckCircle2;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]}`}
    >
      <IconComp className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};

export function getTimeStatusTone(
  status?: string
): StatusIndicatorProps['tone'] {
  if (!status) return 'neutral';
  if (status === 'Tepat Waktu' || status === 'Hadir Tepat Waktu') return 'success';
  if (status === 'Terlambat (Dalam Toleransi)') return 'warning';
  return 'danger';
}

export function getRadiusStatusTone(
  status?: string
): StatusIndicatorProps['tone'] {
  if (!status) return 'neutral';
  return status === 'Dalam Radius' ? 'success' : 'danger';
}

export function getResolutionStatusBadge(
  status?: ReportResolutionStatus
): {
  label: ReportResolutionStatus;
  tone: StatusIndicatorProps['tone'];
  icon: StatusIndicatorProps['icon'];
} {
  if (status === 'Selesai') {
    return { label: 'Selesai', tone: 'success', icon: 'check' };
  }
  if (status === 'Sedang Diproses') {
    return { label: 'Sedang Diproses', tone: 'info', icon: 'process' };
  }
  return { label: 'Terbuka', tone: 'danger', icon: 'alert' };
}

export function getAttendanceStatusBadge(
  status: AttendanceStatusSummary | 'Belum Absen'
): {
  label: AttendanceStatusSummary | 'Belum Absen';
  tone: StatusIndicatorProps['tone'];
  icon: StatusIndicatorProps['icon'];
} {
  switch (status) {
    case 'Hadir':
      return { label: 'Hadir', tone: 'success', icon: 'check' };
    case 'Terlambat':
      return { label: 'Terlambat', tone: 'warning', icon: 'clock' };
    case 'Izin':
      return { label: 'Izin', tone: 'info', icon: 'clock' };
    case 'Sakit':
      return { label: 'Sakit', tone: 'danger', icon: 'alert' };
    case 'Dinas Luar':
      return { label: 'Dinas Luar', tone: 'info', icon: 'map' };
    default:
      return { label: 'Belum Absen', tone: 'neutral', icon: 'x' };
  }
}
