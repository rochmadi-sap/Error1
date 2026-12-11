import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  User,
  X,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { formatDistanceMeters } from '../utils/attendanceUtils';
import {
  getRadiusStatusTone,
  getTimeStatusTone,
  StatusIndicator,
} from './StatusText';

export const PhotoPreviewModal: React.FC = () => {
  const { photoPreview, setPhotoPreview } = useAttendance();

  const photoList = useMemo(() => {
    if (!photoPreview) return [];
    const list = Array.isArray(photoPreview.photos)
      ? photoPreview.photos.filter(
          (p): p is string => typeof p === 'string' && p.trim().length > 0
        )
      : [];
    if (list.length > 0) return list;
    return photoPreview.photoUrl ? [photoPreview.photoUrl] : [];
  }, [photoPreview]);

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!photoPreview) return;
    const requested = photoPreview.initialPhotoIndex ?? 0;
    const clamped = Math.min(
      Math.max(0, requested),
      Math.max(0, photoList.length - 1)
    );
    setActiveIndex(clamped);
  }, [photoPreview, photoList.length]);

  useEffect(() => {
    if (!photoPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPhotoPreview(null);
      } else if (photoList.length > 1 && e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + photoList.length) % photoList.length);
      } else if (photoList.length > 1 && e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % photoList.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photoPreview, photoList.length, setPhotoPreview]);

  if (!photoPreview) return null;

  const activePhotoUrl = photoList[activeIndex] || photoPreview.photoUrl;
  const hasMultiple = photoList.length > 1;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/75 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Detail Foto Bukti"
      onClick={() => setPhotoPreview(null)}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 truncate">
                {photoPreview.title}
              </h3>
              {hasMultiple && (
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded font-mono tabular-nums shrink-0">
                  Foto {activeIndex + 1} / {photoList.length}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {photoPreview.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPhotoPreview(null)}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="Tutup modal foto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="relative h-72 sm:h-96 w-full rounded-lg overflow-hidden bg-slate-950 border border-slate-200 flex items-center justify-center">
            {activePhotoUrl ? (
              <img
                src={activePhotoUrl}
                alt={`${photoPreview.title}${hasMultiple ? ` (${activeIndex + 1}/${photoList.length})` : ''}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-400">
                <User className="w-10 h-10" />
                <span className="text-xs">Foto tidak tersedia</span>
              </div>
            )}

            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex(
                      (prev) => (prev - 1 + photoList.length) % photoList.length
                    )
                  }
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900 transition-colors"
                  aria-label="Foto sebelumnya"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev + 1) % photoList.length)
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900 transition-colors"
                  aria-label="Foto berikutnya"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {hasMultiple && (
            <div className="flex items-center justify-center gap-2.5">
              {photoList.map((src, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={`${idx}-${src.slice(0, 32)}`}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`relative w-16 h-16 rounded-lg overflow-hidden border-2 transition-all ${
                      isSelected
                        ? 'border-blue-600 ring-2 ring-blue-200'
                        : 'border-slate-200 opacity-75 hover:opacity-100'
                    }`}
                    aria-label={`Pilih foto ${idx + 1}`}
                  >
                    <img
                      src={src}
                      alt={`Thumbnail ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 text-[10px] font-mono font-semibold bg-slate-900/80 text-white rounded">
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-t border-slate-200 pt-4">
            <div className="space-y-1">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Waktu Tercatat</span>
              </div>
              <div className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                {photoPreview.waktu}
              </div>
              {photoPreview.timeStatus && (
                <div className="pt-1">
                  <StatusIndicator
                    label={photoPreview.timeStatus}
                    tone={getTimeStatusTone(photoPreview.timeStatus)}
                    icon="clock"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Lokasi & Koordinat</span>
              </div>
              <div className="text-sm font-medium text-slate-900">
                {photoPreview.lokasi}
              </div>
              <div className="text-xs font-mono text-slate-500 tabular-nums">
                {photoPreview.jarakM !== undefined && (
                  <span>Jarak: {formatDistanceMeters(photoPreview.jarakM)}</span>
                )}
                {photoPreview.lat !== undefined &&
                  photoPreview.lng !== undefined && (
                    <span className="block mt-0.5">
                      GPS: {photoPreview.lat.toFixed(6)},{' '}
                      {photoPreview.lng.toFixed(6)}
                    </span>
                  )}
              </div>
              {photoPreview.radiusStatus && (
                <div className="pt-1">
                  <StatusIndicator
                    label={photoPreview.radiusStatus}
                    tone={getRadiusStatusTone(photoPreview.radiusStatus)}
                    icon="map"
                  />
                </div>
              )}
            </div>
          </div>

          {(photoPreview.verificationBadge || photoPreview.extraNote) && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              {photoPreview.verificationBadge && (
                <div className="font-semibold text-blue-700">
                  {photoPreview.verificationBadge}
                </div>
              )}
              {photoPreview.extraNote && (
                <div className="text-slate-700 leading-relaxed">
                  {photoPreview.extraNote}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
