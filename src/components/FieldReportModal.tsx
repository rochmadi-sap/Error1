import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { ReportCategory } from '../types/attendance';
import {
  captureCompressedVideoFrame,
  compressImageFile,
  MAX_FIELD_REPORT_PHOTOS,
} from '../utils/attendanceUtils';

interface FieldReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const REPORT_CATEGORIES: ReportCategory[] = [
  'Kunjungan Pelanggan',
  'Penyelesaian Tugas',
  'Insiden / Kendala',
  'Lainnya',
];

export const FieldReportModal: React.FC<FieldReportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { data, currentUser, submitFieldReport } = useAttendance();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [kategori, setKategori] = useState<ReportCategory>('Kunjungan Pelanggan');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [photoNotice, setPhotoNotice] = useState('');
  const [compressingFiles, setCompressingFiles] = useState(false);

  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState('');

  const [cameraState, setCameraState] = useState<
    'initializing' | 'ready' | 'unavailable'
  >('initializing');
  const [cameraError, setCameraError] = useState('');

  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [gpsMessage, setGpsMessage] = useState(
    'Mengambil koordinat GPS perangkat...'
  );
  const [submitting, setSubmitting] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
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
        'Perangkat atau browser tidak mendukung akses kamera langsung.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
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
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Gunakan unggah foto dari galeri di bawah.'
          : 'Kamera tidak tersedia di perangkat ini. Gunakan unggah foto dari galeri.';
      setCameraError(msg);
    }
  }, [stopCamera]);

  const fetchGPS = useCallback(() => {
    setGpsStatus('loading');
    setGpsMessage('Mengambil koordinat GPS perangkat...');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('Geolocation tidak didukung pada browser ini.');
      return;
    }

    const onSuccess = (pos: GeolocationPosition) => {
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      setGpsStatus('ready');
      setGpsMessage(
        `Akurasi GPS perangkat ±${Math.round(pos.coords.accuracy)} m`
      );
    };

    const onError = () => {
      setGpsStatus('error');
      setGpsMessage(
        'Gagal memperoleh sinyal GPS perangkat. Pastikan izin lokasi browser aktif lalu klik Perbarui GPS.'
      );
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code !== err.PERMISSION_DENIED) {
          navigator.geolocation.getCurrentPosition(onSuccess, onError, {
            enableHighAccuracy: false,
            timeout: 6000,
            maximumAge: 30000,
          });
          return;
        }
        onError();
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setKategori('Kunjungan Pelanggan');
    setTitle('');
    setDescription('');
    setPhotos([]);
    setReplacingIndex(null);
    setPhotoNotice('');
    setCompressingFiles(false);
    setRecipientIds([]);
    setRecipientSearch('');
    setCoords(null);
    startCamera();
    fetchGPS();

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, fetchGPS, stopCamera]);

  const needsLiveCamera =
    isOpen && (photos.length < MAX_FIELD_REPORT_PHOTOS || replacingIndex !== null);

  useEffect(() => {
    if (!isOpen) return;
    if (!needsLiveCamera) {
      stopCamera();
    } else if (!streamRef.current && cameraState !== 'unavailable') {
      startCamera();
    }
  }, [isOpen, needsLiveCamera, cameraState, startCamera, stopCamera]);

  const candidateRecipients = useMemo(() => {
    if (!currentUser) return [];
    return data.employees
      .filter(
        (e) =>
          e.status_akun === 'Aktif' &&
          e.id_karyawan !== currentUser.id_karyawan &&
          e.id_karyawan !== currentUser.manager_id
      )
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [data.employees, currentUser]);

  const filteredCandidates = useMemo(() => {
    const q = recipientSearch.toLowerCase().trim();
    if (!q) return candidateRecipients;
    return candidateRecipients.filter(
      (e) =>
        e.nama.toLowerCase().includes(q) ||
        e.departemen.toLowerCase().includes(q) ||
        e.jabatan.toLowerCase().includes(q)
    );
  }, [candidateRecipients, recipientSearch]);

  if (!isOpen || !currentUser) return null;

  const manager = data.employees.find(
    (e) => e.id_karyawan === currentUser.manager_id
  );

  const isMaxReached = photos.length >= MAX_FIELD_REPORT_PHOTOS;

  const toggleRecipient = (empId: string) => {
    setRecipientIds((prev) =>
      prev.includes(empId)
        ? prev.filter((id) => id !== empId)
        : [...prev, empId]
    );
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    if (replacingIndex === null && photos.length >= MAX_FIELD_REPORT_PHOTOS) {
      setPhotoNotice(
        `Batas maksimal ${MAX_FIELD_REPORT_PHOTOS} foto bukti per laporan sudah tercapai.`
      );
      return;
    }

    const compressedDataUrl = captureCompressedVideoFrame(video, 800, 0.75);
    if (!compressedDataUrl) return;

    if (replacingIndex !== null) {
      setPhotos((prev) =>
        prev.map((item, idx) =>
          idx === replacingIndex ? compressedDataUrl : item
        )
      );
      setReplacingIndex(null);
      setPhotoNotice('');
    } else {
      setPhotos((prev) => {
        if (prev.length >= MAX_FIELD_REPORT_PHOTOS) return prev;
        return [...prev, compressedDataUrl];
      });
      setPhotoNotice('');
    }
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    if (replacingIndex === indexToRemove) {
      setReplacingIndex(null);
    } else if (replacingIndex !== null && replacingIndex > indexToRemove) {
      setReplacingIndex(replacingIndex - 1);
    }
    setPhotoNotice('');
  };

  const handleStartRetake = (indexToReplace: number) => {
    setReplacingIndex(indexToReplace);
    setPhotoNotice('');
    if (!streamRef.current) {
      startCamera();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (replacingIndex !== null) {
      const targetFile = files[0];
      if (!targetFile) return;
      setCompressingFiles(true);
      try {
        const compressed = await compressImageFile(targetFile, 800, 0.75);
        setPhotos((prev) =>
          prev.map((item, idx) => (idx === replacingIndex ? compressed : item))
        );
        setReplacingIndex(null);
        setPhotoNotice('');
      } catch {
        setPhotoNotice('Gagal memproses file gambar yang dipilih.');
      } finally {
        setCompressingFiles(false);
      }
      return;
    }

    const remainingSlots = MAX_FIELD_REPORT_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setPhotoNotice(
        `Tidak dapat menambah foto ke-4: batas maksimal adalah ${MAX_FIELD_REPORT_PHOTOS} foto per laporan.`
      );
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    const ignoredCount = files.length - filesToProcess.length;

    setCompressingFiles(true);
    try {
      const compressedList = await Promise.all(
        filesToProcess.map((file) => compressImageFile(file, 800, 0.75))
      );
      setPhotos((prev) =>
        [...prev, ...compressedList].slice(0, MAX_FIELD_REPORT_PHOTOS)
      );
      if (ignoredCount > 0) {
        setPhotoNotice(
          `${ignoredCount} foto dilewati karena batas maksimal ${MAX_FIELD_REPORT_PHOTOS} foto per laporan.`
        );
      } else {
        setPhotoNotice('');
      }
    } catch {
      setPhotoNotice('Sebagian file gambar gagal diproses. Pastikan format gambar valid.');
    } finally {
      setCompressingFiles(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || photos.length === 0 || !coords || submitting) {
      return;
    }
    setSubmitting(true);

    const res = submitFieldReport({
      employeeId: currentUser.id_karyawan,
      kategori,
      title,
      description,
      photo: photos[0],
      photos,
      lat: coords.lat,
      lng: coords.lng,
      recipientIds,
    });

    setSubmitting(false);
    if (res.ok) {
      stopCamera();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Buat Laporan Aktivitas & Insiden"
    >
      <div className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Buat Laporan Aktivitas & Insiden Lapangan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lampirkan 1 hingga maksimal 3 foto bukti langsung, koordinat GPS, serta pilih penerima tambahan jika diperlukan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Tutup form laporan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 overflow-y-auto"
        >
          {/* Kolom Kiri: Form Detail + Tujuan Atasan & Penerima + GPS */}
          <div className="space-y-4 text-sm">
            {/* Tujuan Atasan */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2.5">
              <UserCheck className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="min-w-0 text-xs">
                <span className="text-slate-500 block">
                  Atasan Langsung (Otomatis Menerima)
                </span>
                {manager ? (
                  <span className="font-semibold text-slate-900">
                    {manager.nama} · {manager.jabatan}
                  </span>
                ) : (
                  <span className="text-amber-700 font-medium">
                    Belum ada atasan ditunjuk (tetap tersimpan di log HR)
                  </span>
                )}
              </div>
            </div>

            {/* Penerima Karyawan Lainnya (Multi-select) */}
            <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  <span>Penerima Karyawan Lain (Opsional)</span>
                </span>
                {recipientIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecipientIds([])}
                    className="text-[11px] font-medium text-blue-600 hover:text-blue-700"
                  >
                    Reset ({recipientIds.length})
                  </button>
                )}
              </div>

              {recipientIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {recipientIds.map((rid) => {
                    const emp = data.employees.find(
                      (e) => e.id_karyawan === rid
                    );
                    if (!emp) return null;
                    return (
                      <button
                        key={rid}
                        type="button"
                        onClick={() => toggleRecipient(rid)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                        title="Klik untuk menghapus penerima"
                      >
                        <span>{emp.nama}</span>
                        <X className="w-3 h-3" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                  placeholder="Cari nama, jabatan, atau departemen..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md bg-slate-50/50">
                {filteredCandidates.length === 0 ? (
                  <div className="p-2.5 text-xs text-slate-500 text-center">
                    Tidak ada karyawan yang cocok.
                  </div>
                ) : (
                  filteredCandidates.map((cand) => {
                    const checked = recipientIds.includes(cand.id_karyawan);
                    return (
                      <label
                        key={cand.id_karyawan}
                        className={`flex items-center gap-2.5 px-2.5 py-1.5 cursor-pointer text-xs transition-colors ${
                          checked ? 'bg-blue-50/80' : 'hover:bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRecipient(cand.id_karyawan)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-slate-900 truncate">
                            {cand.nama}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {cand.jabatan} · {cand.departemen}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Karyawan terpilih dapat melihat laporan ini dan ikut berdiskusi/membalas.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kategori Laporan *
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as ReportCategory)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
              >
                {REPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Judul Laporan *
              </label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Tiba di lokasi PT Maju Jaya"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Penjelasan Detail *
              </label>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan kondisi lapangan, progres pekerjaan, atau kendala yang terjadi..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            {/* Lokasi GPS */}
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>Koordinat GPS Laporan</span>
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

              {coords ? (
                <div className="space-y-1">
                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
                  </div>
                  <a
                    href={`https://www.google.com/maps?q=${coords.lat},${coords.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    <span>Lihat di Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ) : (
                <div className="text-xs text-slate-500">Menunggu titik GPS...</div>
              )}

              <div
                className={`text-xs ${
                  gpsStatus === 'error' ? 'text-red-600' : 'text-slate-500'
                }`}
              >
                {gpsMessage}
              </div>

              {gpsStatus === 'error' && (
                <button
                  type="button"
                  onClick={fetchGPS}
                  className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                >
                  Coba Ambil GPS Lagi
                </button>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Kamera & Manajemen Multi-Foto Bukti (1 - 3 Foto) */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Foto Bukti ({photos.length} / {MAX_FIELD_REPORT_PHOTOS}) *
                </span>
                {replacingIndex !== null ? (
                  <span className="text-xs font-medium text-blue-700 flex items-center gap-1">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Mengganti Foto #{replacingIndex + 1}
                  </span>
                ) : photos.length >= MAX_FIELD_REPORT_PHOTOS ? (
                  <span className="text-xs font-medium text-amber-700 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Batas 3 foto tercapai
                  </span>
                ) : photos.length > 0 ? (
                  <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Dapat tambah{' '}
                    {MAX_FIELD_REPORT_PHOTOS - photos.length} foto lagi
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Min. 1 foto, maks. 3 foto
                  </span>
                )}
              </div>

              {/* Hidden file input untuk upload / fallback / replace */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple={replacingIndex === null}
                onChange={handleFileUpload}
                className="sr-only"
              />

              {/* Area Kamera / Status Penuh */}
              {isMaxReached && replacingIndex === null ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-center space-y-2">
                  <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                    <ImagePlus className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-semibold text-amber-900">
                    Batas Maksimal {MAX_FIELD_REPORT_PHOTOS} Foto Bukti Tercapai
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Untuk menambah foto baru atau mengambil ulang, hapus atau klik
                    &ldquo;Foto Ulang&rdquo; pada salah satu foto di bawah.
                  </p>
                </div>
              ) : (
                <>
                  <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-slate-950 border border-slate-200 flex items-center justify-center">
                    {cameraState === 'unavailable' ? (
                      <div className="p-5 text-center space-y-3">
                        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {cameraError}
                        </p>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={compressingFiles}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-900 bg-white rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors"
                        >
                          <Upload className="w-4 h-4" />
                          <span>
                            {compressingFiles
                              ? 'Memproses foto...'
                              : replacingIndex !== null
                                ? `Unggah Pengganti Foto #${replacingIndex + 1}`
                                : 'Pilih & Unggah Foto'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <>
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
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

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      disabled={cameraState !== 'ready' || compressingFiles}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                      <span>
                        {replacingIndex !== null
                          ? `Ambil Pengganti #${replacingIndex + 1}`
                          : photos.length === 0
                            ? 'Ambil Foto Pertama'
                            : `Tambah Foto (${photos.length + 1}/${MAX_FIELD_REPORT_PHOTOS})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={compressingFiles}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-45 transition-colors"
                      title="Unggah foto dari perangkat/galeri"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{compressingFiles ? 'Kompres...' : 'Unggah'}</span>
                    </button>

                    {replacingIndex !== null && (
                      <button
                        type="button"
                        onClick={() => setReplacingIndex(null)}
                        className="px-2.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        Batal Ganti
                      </button>
                    )}
                  </div>
                </>
              )}

              {photoNotice && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{photoNotice}</span>
                </div>
              )}

              {/* Daftar Slot Thumbnail Foto Terpasang */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Daftar Foto Terlampir</span>
                  <span className="font-mono">
                    Kompresi otomatis ≤800px JPEG
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {Array.from({ length: MAX_FIELD_REPORT_PHOTOS }).map(
                    (_, slotIdx) => {
                      const src = photos[slotIdx];
                      const isBeingReplaced = replacingIndex === slotIdx;
                      if (!src) {
                        return (
                          <div
                            key={`empty-${slotIdx}`}
                            className="aspect-square rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-center p-2 text-[11px] text-slate-400"
                          >
                            <ImagePlus className="w-4 h-4 mb-1 opacity-70" />
                            <span>Slot {slotIdx + 1}</span>
                            {slotIdx === 0 && (
                              <span className="text-[10px] text-slate-500">
                                Wajib
                              </span>
                            )}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`slot-${slotIdx}`}
                          className={`relative rounded-lg border overflow-hidden bg-slate-100 flex flex-col ${
                            isBeingReplaced
                              ? 'border-blue-600 ring-2 ring-blue-200'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="relative aspect-square w-full overflow-hidden">
                            <img
                              src={src}
                              alt={`Foto bukti ${slotIdx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[10px] font-semibold bg-slate-900/75 text-white rounded">
                              Foto {slotIdx + 1}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 divide-x divide-slate-200 bg-white border-t border-slate-200">
                            <button
                              type="button"
                              onClick={() => handleStartRetake(slotIdx)}
                              className="py-1.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-0.5"
                              title="Foto ulang slot ini"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Ulang</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(slotIdx)}
                              className="py-1.5 text-[10px] font-medium text-red-600 hover:bg-red-50 flex items-center justify-center gap-0.5"
                              title="Hapus foto ini"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={
                  !title.trim() ||
                  !description.trim() ||
                  photos.length === 0 ||
                  !coords ||
                  submitting ||
                  compressingFiles
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Mengirim...'
                    : `Kirim Laporan (${photos.length} Foto)`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
