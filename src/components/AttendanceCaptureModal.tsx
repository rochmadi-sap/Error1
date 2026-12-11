import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { CompanyEvent } from '../types/attendance';
import {
  calculateHaversineDistanceMeters,
  evaluateAllowedLocations,
  evaluateCheckInTimeStatus,
  evaluateCheckOutComparison,
  evaluateEventTimeStatus,
  formatDistanceMeters,
  formatTimeHHMMSS,
  getAllowedShiftsForEmployee,
  getEffectiveScheduleForDate,
  getEffectiveWorkType,
  getTodayDateKey,
  suggestClosestShift,
} from '../utils/attendanceUtils';
import {
  getRadiusStatusTone,
  getTimeStatusTone,
  StatusIndicator,
} from './StatusText';

export type CaptureMode =
  | { type: 'regular_in' }
  | { type: 'regular_out' }
  | { type: 'event'; event: CompanyEvent };

interface AttendanceCaptureModalProps {
  mode: CaptureMode | null;
  onClose: () => void;
}

export const AttendanceCaptureModal: React.FC<AttendanceCaptureModalProps> = ({
  mode,
  onClose,
}) => {
  const {
    data,
    currentUser,
    submitRegularCheckIn,
    submitRegularCheckOut,
    submitEventAttendance,
  } = useAttendance();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const [photo, setPhoto] = useState<string>('');
  const [cameraState, setCameraState] = useState<
    'initializing' | 'ready' | 'unavailable'
  >('initializing');
  const [cameraError, setCameraError] = useState<string>('');

  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [gpsMessage, setGpsMessage] = useState<string>(
    'Mengambil koordinat GPS perangkat...'
  );
  const [lastGpsUpdatedAt, setLastGpsUpdatedAt] = useState<string>('');
  const [showAllowedLocations, setShowAllowedLocations] = useState(false);

  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [isDinasLuar, setIsDinasLuar] = useState(false);
  const [dinasLuarLocationLabel, setDinasLuarLocationLabel] = useState('');
  const [dinasLuarNote, setDinasLuarNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!mode) return;
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [mode]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraState('initializing');
    setCameraError('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState('unavailable');
      setCameraError(
        'Browser atau perangkat ini tidak mendukung akses kamera langsung.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('ready');
    } catch (err) {
      setCameraState('unavailable');
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Izin kamera ditolak oleh pengguna. Gunakan unggah foto fallback di bawah.'
          : 'Kamera tidak ditemukan atau sedang digunakan aplikasi lain. Gunakan unggah foto fallback.';
      setCameraError(message);
    }
  }, [stopCamera]);

  const fetchGPS = useCallback(() => {
    stopGpsWatch();
    setGpsStatus('loading');
    setGpsMessage('Mengambil koordinat GPS perangkat...');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage(
        'Perangkat atau browser ini tidak mendukung Geolocation untuk mengambil koordinat GPS.'
      );
      return;
    }

    const applyLivePosition = (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setCoords({ lat, lng });
      setGpsStatus('ready');
      setLastGpsUpdatedAt(formatTimeHHMMSS(new Date()));
      setGpsMessage(
        `Akurasi GPS perangkat ±${Math.round(pos.coords.accuracy)} m`
      );
    };

    const startWatcher = () => {
      if (watchIdRef.current !== null) return;
      watchIdRef.current = navigator.geolocation.watchPosition(
        applyLivePosition,
        () => {
          // Biarkan hasil terakhir jika watcher sementara terputus
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    };

    const handleFinalError = (err: GeolocationPositionError) => {
      setGpsStatus('error');
      if (err.code === err.PERMISSION_DENIED) {
        setGpsMessage(
          'Izin lokasi ditolak. Aktifkan izin lokasi pada browser/perangkat lalu tekan Perbarui GPS.'
        );
      } else {
        setGpsMessage(
          'Sinyal GPS perangkat tidak tersedia. Pastikan GPS perangkat aktif lalu tekan Perbarui GPS.'
        );
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyLivePosition(pos);
        startWatcher();
      },
      (err) => {
        if (err.code !== err.PERMISSION_DENIED) {
          // Fallback ke akurasi standar (WiFi/IP) jika high accuracy timeout/unavailable
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              applyLivePosition(pos);
              startWatcher();
            },
            handleFinalError,
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 }
          );
          return;
        }
        handleFinalError(err);
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
    );
  }, [stopGpsWatch]);

  useEffect(() => {
    if (!mode) {
      stopCamera();
      stopGpsWatch();
      return;
    }
    setPhoto('');
    setCoords(null);
    setLastGpsUpdatedAt('');
    setShowAllowedLocations(false);
    setIsDinasLuar(false);
    setDinasLuarLocationLabel('');
    setDinasLuarNote('');
    startCamera();
    fetchGPS();

    return () => {
      stopCamera();
      stopGpsWatch();
    };
  }, [mode, startCamera, fetchGPS, stopCamera, stopGpsWatch]);

  const userSchedule = useMemo(() => {
    if (!currentUser) return undefined;
    return data.schedules.find(
      (s) => s.employee_id === currentUser.id_karyawan
    );
  }, [currentUser, data.schedules]);

  const effectiveWorkType = useMemo(
    () => getEffectiveWorkType(currentUser, userSchedule),
    [currentUser, userSchedule]
  );

  const allowedShifts = useMemo(
    () => getAllowedShiftsForEmployee(currentUser, data.shifts),
    [currentUser, data.shifts]
  );

  const closestShift = useMemo(
    () => suggestClosestShift(allowedShifts, new Date()),
    [allowedShifts]
  );

  useEffect(() => {
    if (!mode || mode.type !== 'regular_in' || effectiveWorkType !== 'shift') {
      setSelectedShiftId('');
      return;
    }
    const recommended = suggestClosestShift(allowedShifts, new Date());
    setSelectedShiftId(recommended?.id || allowedShifts[0]?.id || '');
  }, [mode, effectiveWorkType, allowedShifts]);

  // Selalu hitung ulang daftar lokasi diizinkan & lokasi terdekat secara reaktif
  const allowedLocations = useMemo(() => {
    if (!currentUser) return [];
    return data.locations.filter((loc) =>
      currentUser.allowed_location_ids.includes(loc.id)
    );
  }, [currentUser, data.locations]);

  const evaluatedAllowedLocations = useMemo(() => {
    if (!currentUser || !coords) return [];
    return evaluateAllowedLocations(
      coords.lat,
      coords.lng,
      currentUser.allowed_location_ids,
      data.locations
    );
  }, [currentUser, coords, data.locations]);

  if (!mode || !currentUser) return null;

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    const size = Math.min(video.videoWidth, video.videoHeight, 640);
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;

    // Mirror horizontally to match front-camera preview
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setPhoto(dataUrl);
    stopCamera();
  };

  const handleRetake = () => {
    setPhoto('');
    startCamera();
  };

  const handleFileFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Hitung evaluasi lokasi (Haversine) & status waktu
  const userLevel = data.levels.find((l) => l.id === currentUser.level_id);
  const todaySchedule = getEffectiveScheduleForDate(userSchedule, now);
  const todayRecord = data.regularAttendances.find(
    (r) =>
      r.employee_id === currentUser.id_karyawan &&
      r.tanggal === getTodayDateKey(now)
  );
  const activeSelectedShift =
    allowedShifts.find((s) => s.id === selectedShiftId) ||
    closestShift ||
    allowedShifts[0];

  let targetLocationName = 'Menunggu koordinat GPS...';
  let targetRadius = 0;
  let distanceMeters: number | undefined;
  let radiusStatus: 'Dalam Radius' | 'Di Luar Radius' | undefined;

  if (mode.type === 'event') {
    targetLocationName = mode.event.nama_lokasi_event;
    targetRadius = mode.event.radius_meter;
    if (coords) {
      distanceMeters = calculateHaversineDistanceMeters(
        coords.lat,
        coords.lng,
        mode.event.latitude,
        mode.event.longitude
      );
      radiusStatus =
        distanceMeters <= mode.event.radius_meter
          ? 'Dalam Radius'
          : 'Di Luar Radius';
    }
  } else {
    if (allowedLocations.length === 0) {
      targetLocationName = 'Belum ada lokasi diizinkan';
    } else if (coords && evaluatedAllowedLocations.length > 0) {
      const nearest = evaluatedAllowedLocations[0];
      targetLocationName = nearest.location.nama_lokasi;
      targetRadius = nearest.location.radius_meter;
      distanceMeters = nearest.distance_m;
      radiusStatus = nearest.radius_status;
    } else if (gpsStatus === 'error') {
      targetLocationName = `${allowedLocations.length} lokasi diizinkan (menunggu koordinat)`;
      targetRadius = allowedLocations[0].radius_meter;
    } else {
      targetLocationName = 'Mendeteksi lokasi terdekat...';
      targetRadius = allowedLocations[0].radius_meter;
    }
  }


  const effectiveCheckInStart =
    effectiveWorkType === 'shift' && activeSelectedShift
      ? activeSelectedShift.jam_masuk
      : todaySchedule.jam_masuk;

  const predictedTimeStatus =
    mode.type === 'regular_in'
      ? evaluateCheckInTimeStatus(
          now,
          effectiveCheckInStart,
          userLevel?.toleransi_menit ?? 15
        )
      : mode.type === 'event'
        ? evaluateEventTimeStatus(
            now,
            mode.event.jam_mulai,
            mode.event.toleransi_menit
          )
        : undefined;

  const checkOutScheduledEnd =
    todayRecord?.jam_pulang_jadwal || todaySchedule.jam_pulang;
  const checkOutComparison =
    mode.type === 'regular_out'
      ? evaluateCheckOutComparison(formatTimeHHMMSS(now), checkOutScheduledEnd)
      : null;

  const modalTitle =
    mode.type === 'regular_in'
      ? 'Absen Masuk Reguler'
      : mode.type === 'regular_out'
        ? 'Absen Pulang Reguler'
        : `Absen Event: ${mode.event.nama_event}`;

  const canSubmitRegular =
    mode.type === 'event' ||
    ((allowedLocations.length > 0 || (mode.type === 'regular_in' && isDinasLuar)) &&
      !(
        mode.type === 'regular_in' &&
        effectiveWorkType === 'shift' &&
        !activeSelectedShift
      ) &&
      !(
        mode.type === 'regular_in' &&
        isDinasLuar &&
        !dinasLuarNote.trim()
      ));

  const handleSubmit = () => {
    if (!photo || !coords || !canSubmitRegular || submitting) return;
    setSubmitting(true);

    let res: { ok: boolean; message: string };
    if (mode.type === 'regular_in') {
      res = submitRegularCheckIn({
        employeeId: currentUser.id_karyawan,
        photo,
        lat: coords.lat,
        lng: coords.lng,
        shiftId:
          effectiveWorkType === 'shift' ? activeSelectedShift?.id : undefined,
        isDinasLuar,
        dinasLuarNote: isDinasLuar ? dinasLuarNote.trim() : undefined,
        dinasLuarLocationLabel: isDinasLuar
          ? dinasLuarLocationLabel.trim() || undefined
          : undefined,
      });
    } else if (mode.type === 'regular_out') {
      res = submitRegularCheckOut({
        employeeId: currentUser.id_karyawan,
        photo,
        lat: coords.lat,
        lng: coords.lng,
      });
    } else {
      res = submitEventAttendance({
        eventId: mode.event.id,
        employeeId: currentUser.id_karyawan,
        photo,
        lat: coords.lat,
        lng: coords.lng,
      });
    }

    setSubmitting(false);
    if (res.ok) {
      stopCamera();
      stopGpsWatch();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
    >
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {modalTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {currentUser.nama} · {currentUser.jabatan} ·{' '}
              <span className="font-mono tabular-nums">
                {formatTimeHHMMSS(now)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              stopGpsWatch();
              onClose();
            }}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Tutup modal absensi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Kolom Kiri: Kamera Selfie */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900">
                1. Foto Selfie Langsung
              </span>
              {photo && (
                <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Foto siap
                </span>
              )}
            </div>

            <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-slate-950 border border-slate-200 flex items-center justify-center">
              {photo ? (
                <img
                  src={photo}
                  alt="Hasil foto selfie"
                  className="w-full h-full object-cover"
                />
              ) : cameraState === 'unavailable' ? (
                <div className="p-5 text-center space-y-3">
                  <AlertCircle className="w-9 h-9 text-amber-400 mx-auto" />
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {cameraError}
                  </p>
                  <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-900 bg-white rounded-lg cursor-pointer hover:bg-slate-100 transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>Unggah Foto Fallback</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handleFileFallback}
                      className="sr-only"
                    />
                  </label>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  {cameraState === 'initializing' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-slate-200 text-xs gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      <span>Menyiapkan kamera...</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!photo ? (
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  disabled={cameraState !== 'ready'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  <span>Ambil Foto</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRetake}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Foto Ulang</span>
                </button>
              )}
            </div>
          </div>

          {/* Kolom Kanan: GPS & Evaluasi Haversine + Waktu */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-900">
                  2. Verifikasi Lokasi GPS
                </span>
                <button
                  type="button"
                  onClick={fetchGPS}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      gpsStatus === 'loading' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Perbarui GPS</span>
                </button>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">
                      {mode.type === 'event'
                        ? 'Lokasi Event'
                        : 'Lokasi Terdekat (Diizinkan)'}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {targetLocationName}
                    </div>
                  </div>
                  {radiusStatus && (
                    <StatusIndicator
                      label={radiusStatus}
                      tone={getRadiusStatusTone(radiusStatus)}
                      icon="map"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 block">Jarak Terukur</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {distanceMeters !== undefined
                        ? formatDistanceMeters(distanceMeters)
                        : gpsStatus === 'error'
                          ? 'GPS tidak tersedia'
                          : mode.type !== 'event' && allowedLocations.length === 0
                            ? '-'
                            : 'Menghitung...'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Batas Radius</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {targetRadius > 0 ? `${targetRadius} m` : '-'}
                    </span>
                  </div>
                </div>

                {/* Daftar rincian semua lokasi yang diizinkan (default tersembunyi, aktif via tombol pemicu) */}
                {mode.type !== 'event' && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    {allowedLocations.length === 0 ? (
                      <div className="text-xs text-red-600">
                        Akun Anda belum memiliki lokasi absen yang diizinkan. Hubungi Super Admin untuk menambahkan izin lokasi.
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setShowAllowedLocations((prev) => !prev)
                          }
                          aria-expanded={showAllowedLocations}
                          aria-controls="modal-allowed-locations-panel"
                          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate">
                              Lokasi Absen yang Diizinkan
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded tabular-nums">
                              {allowedLocations.length}
                            </span>
                            {showAllowedLocations ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                            )}
                          </span>
                        </button>

                        {showAllowedLocations && (
                          <div
                            id="modal-allowed-locations-panel"
                            className="space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span>
                                Titik diizinkan &amp; jarak ({allowedLocations.length}):
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowAllowedLocations(false)}
                                className="text-slate-500 hover:text-slate-800 font-medium"
                              >
                                Tutup
                              </button>
                            </div>
                            <div className="max-h-32 overflow-y-auto space-y-1">
                              {(coords && evaluatedAllowedLocations.length > 0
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
                                  className={`flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded border ${
                                    item.radius_status === 'Dalam Radius'
                                      ? 'bg-emerald-50/70 text-emerald-950 border-emerald-200'
                                      : coords && idx === 0
                                        ? 'bg-blue-50 text-blue-900 font-medium border-blue-200'
                                        : 'bg-white text-slate-700 border-slate-200/80'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="truncate font-medium">
                                      {coords && idx === 0 ? '★ ' : ''}
                                      {item.location.nama_lokasi}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                      Radius geofence: {item.location.radius_meter}m
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="font-mono font-semibold tabular-nums">
                                      {item.distance_m !== undefined
                                        ? formatDistanceMeters(item.distance_m)
                                        : '-'}
                                    </div>
                                    {item.radius_status && (
                                      <div
                                        className={`text-[10px] font-semibold ${
                                          item.radius_status === 'Dalam Radius'
                                            ? 'text-emerald-700'
                                            : 'text-red-600'
                                        }`}
                                      >
                                        {item.radius_status}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="text-xs text-slate-500 pt-1">
                  {coords ? (
                    <span className="font-mono tabular-nums block text-slate-600">
                      Koordinat: {coords.lat.toFixed(6)},{' '}
                      {coords.lng.toFixed(6)}
                    </span>
                  ) : null}
                  <span
                    className={`block mt-0.5 ${
                      gpsStatus === 'error' ? 'text-red-600' : 'text-slate-500'
                    }`}
                  >
                    {gpsMessage}
                    {lastGpsUpdatedAt ? ` · Update ${lastGpsUpdatedAt}` : ''}
                  </span>
                </div>
              </div>

              {/* Evaluasi Jadwal / Shift & Status Waktu */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {mode.type === 'event'
                        ? 'Evaluasi Waktu Event'
                        : effectiveWorkType === 'shift'
                          ? 'Pola Kerja: Shift'
                          : 'Pola Kerja: Harian'}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {mode.type === 'event'
                      ? `Mulai ${mode.event.jam_mulai} (+${mode.event.toleransi_menit}m)`
                      : mode.type === 'regular_in' &&
                          effectiveWorkType === 'shift' &&
                          activeSelectedShift
                        ? `${activeSelectedShift.jam_masuk}–${activeSelectedShift.jam_keluar}`
                        : mode.type === 'regular_out' &&
                            todayRecord?.jam_masuk_jadwal &&
                            todayRecord?.jam_pulang_jadwal
                          ? `${todayRecord.jam_masuk_jadwal}–${todayRecord.jam_pulang_jadwal}`
                          : `Jadwal ${todaySchedule.jam_masuk}–${todaySchedule.jam_pulang}`}
                  </span>
                </div>

                {mode.type === 'regular_in' && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isDinasLuar}
                        onChange={(e) => setIsDinasLuar(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded text-blue-600"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900">
                          Mode Penugasan: Dinas Luar / Tugas Lapangan
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Centang jika sedang tugas di luar lokasi kantor (kunjungan klien, dinas luar kota, survei lapangan, atau tugas operasional eksternal). Foto &amp; GPS tetap wajib terekam untuk verifikasi Manager / Admin.
                        </div>
                      </div>
                    </label>

                    {isDinasLuar && (
                      <div className="space-y-2 pt-2 border-t border-slate-200">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Lokasi / Tujuan Tugas Luar
                          </label>
                          <input
                            type="text"
                            value={dinasLuarLocationLabel}
                            onChange={(e) =>
                              setDinasLuarLocationLabel(e.target.value)
                            }
                            placeholder="Contoh: Kantor Klien / Site Proyek / Lokasi Kunjungan"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Keterangan Tugas Luar *
                          </label>
                          <textarea
                            rows={2}
                            value={dinasLuarNote}
                            onChange={(e) => setDinasLuarNote(e.target.value)}
                            placeholder="Jelaskan kegiatan dinas luar atau surat tugas..."
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                          />
                          {!dinasLuarNote.trim() && (
                            <p className="text-[11px] text-amber-700 mt-0.5">
                              Wajib mengisi keterangan tugas luar sebelum mengirim absensi.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {mode.type === 'regular_in' && effectiveWorkType === 'shift' && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="shift-select"
                        className="text-xs font-medium text-slate-700"
                      >
                        Pilih Shift Kerja *
                      </label>
                      {closestShift &&
                        activeSelectedShift?.id === closestShift.id && (
                          <span className="text-[11px] font-medium text-blue-700">
                            Disarankan (terdekat saat ini)
                          </span>
                        )}
                    </div>
                    <select
                      id="shift-select"
                      value={activeSelectedShift?.id || ''}
                      onChange={(e) => setSelectedShiftId(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {allowedShifts.map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {sh.nama_shift} ({sh.jam_masuk} – {sh.jam_keluar}
                          {sh.lintas_hari ? ', Lintas Hari' : ''})
                        </option>
                      ))}
                    </select>
                    {activeSelectedShift?.lintas_hari && (
                      <div className="text-[11px] text-amber-700 font-medium">
                        Shift lintas hari: jam pulang tercatat pada hari berikutnya ({activeSelectedShift.jam_keluar}).
                      </div>
                    )}
                  </div>
                )}

                {mode.type === 'regular_in' &&
                  effectiveWorkType === 'daily' &&
                  !todaySchedule.aktif && (
                    <div className="text-[11px] text-amber-700 font-medium">
                      Hari ini tercatat sebagai hari libur pada jadwal harian Anda (absensi tetap dihitung terhadap jam {todaySchedule.jam_masuk}).
                    </div>
                  )}

                {mode.type === 'regular_out' && todayRecord?.nama_shift && (
                  <div className="text-xs text-slate-700">
                    Shift terpilih saat masuk:{' '}
                    <strong className="text-slate-900">
                      {todayRecord.nama_shift}
                    </strong>{' '}
                    <span className="font-mono tabular-nums text-slate-500">
                      ({todayRecord.jam_masuk_jadwal}–{todayRecord.jam_pulang_jadwal}
                      {todayRecord.lintas_hari ? ', Lintas Hari' : ''})
                    </span>
                  </div>
                )}

                {mode.type !== 'event' && (
                  <div className="text-xs text-slate-600">
                    Level{' '}
                    <span className="font-medium text-slate-900">
                      {userLevel?.nama_level}
                    </span>{' '}
                    · Toleransi keterlambatan{' '}
                    <span className="font-mono font-medium tabular-nums">
                      {userLevel?.toleransi_menit ?? 15} menit
                    </span>
                  </div>
                )}

                {predictedTimeStatus && (
                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-xs text-slate-500">Status:</span>
                    <StatusIndicator
                      label={
                        mode.type === 'regular_in' && isDinasLuar
                          ? 'Dinas Luar'
                          : predictedTimeStatus
                      }
                      tone={
                        mode.type === 'regular_in' && isDinasLuar
                          ? 'info'
                          : getTimeStatusTone(predictedTimeStatus)
                      }
                      icon={mode.type === 'regular_in' && isDinasLuar ? 'map' : 'clock'}
                    />
                  </div>
                )}

                {checkOutComparison && (
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">Perbandingan Pulang:</span>
                    <span
                      className={`font-medium ${
                        checkOutComparison.tone === 'warning'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {checkOutComparison.shortLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  stopGpsWatch();
                  onClose();
                }}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!photo || !coords || !canSubmitRegular || submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <MapPin className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Menyimpan...'
                    : mode.type === 'regular_out'
                      ? 'Simpan Absen Pulang'
                      : 'Kirim Absensi'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
