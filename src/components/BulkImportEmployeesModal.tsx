import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { AttendanceStoreData } from '../types/attendance';
import {
  BULK_IMPORT_COLUMNS,
  BulkImportOutcome,
  buildSampleTestImportRows,
  downloadEmployeeTemplateCSV,
  downloadEmployeeTemplateXLSX,
  downloadImportResultCSV,
  parseBulkEmployeeFile,
  RawBulkEmployeeRow,
  validateBulkEmployeeRows,
} from '../utils/bulkEmployeeImport';

interface BulkImportEmployeesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BulkImportEmployeesModal: React.FC<BulkImportEmployeesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    data,
    bulkImportEmployees,
    prepareMasterDataForImportTest,
    showToast,
  } = useAttendance();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawRows, setRawRows] = useState<RawBulkEmployeeRow[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [sourceMeta, setSourceMeta] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);

  const [allowUpdateExisting, setAllowUpdateExisting] = useState(false);
  const [defaultPassword, setDefaultPassword] = useState('Hadirku123');
  const [showColumnGuide, setShowColumnGuide] = useState(false);

  const [previewFilter, setPreviewFilter] = useState<
    'all' | 'ready' | 'warning' | 'error'
  >('all');
  const [previewSearch, setPreviewSearch] = useState('');

  // Progress & post-import outcome
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
  }>({ current: 0, total: 0 });
  const [importOutcome, setImportOutcome] = useState<BulkImportOutcome | null>(
    null
  );
  // Keep latest snapshot of validated rows at import time so CSV report reflects exact pre-import rows
  const [importedSnapshotRows, setImportedSnapshotRows] = useState<
    ReturnType<typeof validateBulkEmployeeRows>['rows']
  >([]);

  // Allow overriding data snapshot instantaneously when master test data is created
  const [masterOverride, setMasterOverride] =
    useState<AttendanceStoreData | null>(null);

  const effectiveData = masterOverride || data;

  const validation = useMemo(() => {
    if (rawRows.length === 0) return null;
    return validateBulkEmployeeRows(rawRows, effectiveData, {
      allowUpdateExisting,
      defaultPassword,
    });
  }, [rawRows, effectiveData, allowUpdateExisting, defaultPassword]);

  const filteredPreviewRows = useMemo(() => {
    if (!validation) return [];
    const q = previewSearch.trim().toLowerCase();
    return validation.rows.filter((row) => {
      if (previewFilter === 'ready' && row.status === 'error') return false;
      if (previewFilter === 'warning' && row.status !== 'warning') return false;
      if (previewFilter === 'error' && row.status !== 'error') return false;
      if (q) {
        const hay = [
          row.raw.nama_lengkap,
          row.raw.nik_atau_id_karyawan,
          row.raw.email_atau_username,
          row.raw.role,
          row.raw.level_jabatan,
          row.raw.lokasi_diizinkan,
          ...row.errors,
          ...row.warnings,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [validation, previewFilter, previewSearch]);

  if (!isOpen) return null;

  const resetUploadState = () => {
    setRawRows([]);
    setSourceLabel('');
    setSourceMeta('');
    setParseError(null);
    setImportOutcome(null);
    setImportedSnapshotRows([]);
    setPreviewFilter('all');
    setPreviewSearch('');
    setMasterOverride(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (isImporting) return;
    resetUploadState();
    onClose();
  };

  const handleFilePicked = async (file: File) => {
    setParseError(null);
    setImportOutcome(null);
    setImportedSnapshotRows([]);
    setIsParsing(true);
    try {
      const parsed = await parseBulkEmployeeFile(file);
      setRawRows(parsed.rows);
      setSourceLabel(file.name);
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      setSourceMeta(
        `${parsed.rows.length} baris data · ${sizeKb} KB${
          parsed.sheetName ? ` · Sheet "${parsed.sheetName}"` : ''
        }`
      );
      setPreviewFilter('all');
      setPreviewSearch('');
    } catch (err) {
      setRawRows([]);
      setSourceLabel('');
      setSourceMeta('');
      setParseError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file. Pastikan file berformat .csv atau .xlsx yang valid.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadSampleTest = (withSampleMasters: boolean) => {
    setParseError(null);
    setImportOutcome(null);
    setImportedSnapshotRows([]);
    let targetData = data;
    if (
      withSampleMasters ||
      data.levels.length === 0 ||
      data.locations.length === 0
    ) {
      if (withSampleMasters) {
        targetData = prepareMasterDataForImportTest();
        setMasterOverride(targetData);
      }
    }
    const sampleRows = buildSampleTestImportRows(targetData);
    setRawRows(sampleRows);
    setSourceLabel('data-contoh-uji-import-karyawan.xlsx (Simulasi Uji)');
    setSourceMeta(
      `${sampleRows.length} baris contoh (mencakup status Valid, Peringatan, dan Error untuk uji validasi)`
    );
    setPreviewFilter('all');
    setPreviewSearch('');
  };

  const handleExecuteImport = async () => {
    if (!validation || validation.readyCount === 0) return;
    if (defaultPassword.trim().length < 6) {
      showToast('Password awal default minimal 6 karakter.', 'error');
      return;
    }

    const snapshotRows = validation.rows;
    const readyRows = snapshotRows.filter(
      (r) => r.status !== 'error' && r.resolved
    );
    if (readyRows.length === 0) return;

    setIsImporting(true);
    setImportProgress({ current: 0, total: readyRows.length });

    // Smooth stepped progress feedback for batch size (tens to hundreds of rows)
    const stepCount = Math.min(8, Math.max(2, Math.ceil(readyRows.length / 15)));
    for (let s = 1; s < stepCount; s += 1) {
      const count = Math.round((readyRows.length * s) / stepCount);
      setImportProgress({ current: count, total: readyRows.length });
      await new Promise((resolve) => window.setTimeout(resolve, 45));
    }

    const payload = readyRows.map((r) => ({
      employee: r.resolved!.employee,
      schedule: r.resolved!.schedule,
      trackingGroupIds: r.resolved!.trackingGroupIds,
      operation: (r.operation === 'update' ? 'update' : 'insert') as
        | 'insert'
        | 'update',
    }));

    const result = bulkImportEmployees(payload);
    setImportProgress({ current: readyRows.length, total: readyRows.length });

    const rowResults: BulkImportOutcome['rowResults'] = {};
    snapshotRows.forEach((row) => {
      if (row.status === 'error' || !row.resolved) {
        rowResults[row.rowNumber] = {
          outcome: 'Gagal',
          note: row.errors.join(' | ') || 'Data tidak valid',
        };
      } else if (row.operation === 'update') {
        rowResults[row.rowNumber] = {
          outcome: 'Diperbarui',
          note:
            row.warnings.length > 0
              ? `Diperbarui dengan catatan: ${row.warnings.join(' | ')}`
              : 'Data karyawan dan jadwal berhasil diperbarui.',
        };
      } else {
        rowResults[row.rowNumber] = {
          outcome: 'Berhasil Ditambahkan',
          note:
            row.warnings.length > 0
              ? `Ditambahkan dengan catatan: ${row.warnings.join(' | ')}`
              : 'Karyawan baru berhasil ditambahkan beserta jadwal & lokasi.',
        };
      }
    });

    const outcome: BulkImportOutcome = {
      inserted: result.inserted,
      updated: result.updated,
      failed: snapshotRows.length - readyRows.length,
      rowResults,
    };

    setImportedSnapshotRows(snapshotRows);
    setImportOutcome(outcome);
    setMasterOverride(null);
    setIsImporting(false);
  };

  const missingMasters =
    effectiveData.levels.length === 0 || effectiveData.locations.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Import Massal Data Karyawan"
    >
      <div className="w-full max-w-6xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Import Massal Data Karyawan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah file CSV atau Excel (.xlsx), tinjau hasil validasi otomatis sebelum menyimpan, lalu impor data valid sekaligus.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isImporting}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 shrink-0"
            aria-label="Tutup modal import"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-5 overflow-y-auto text-sm">
          {/* 1. Template Download & Panduan Kolom */}
          <section className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Unduh Template &amp; Siapkan Data
                </h3>
                <p className="text-xs text-slate-600">
                  Template sudah dilengkapi baris contoh serta keterangan kolom wajib dan opsional sesuai Master Data HadirKu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadEmployeeTemplateCSV(effectiveData)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600" />
                  <span>Unduh Template CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadEmployeeTemplateXLSX(effectiveData)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Unduh Template Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowColumnGuide((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                >
                  <span>Panduan Kolom</span>
                  {showColumnGuide ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Master Data Readiness Notice */}
            {missingMasters && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">
                      Master Level atau Master Lokasi masih kosong.
                    </span>{' '}
                    Validasi import mencocokkan kolom <span className="font-mono">level_jabatan</span> dan <span className="font-mono">lokasi_diizinkan</span> ke data master yang aktif.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleLoadSampleTest(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Buat Master Contoh &amp; Uji Impor</span>
                </button>
              </div>
            )}

            {/* Collapsible Column Specification Table */}
            {showColumnGuide && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">
                    Spesifikasi 12 Kolom Utama &amp; Referensi Master Aktif
                  </span>
                  <span className="text-slate-500">
                    Level: {effectiveData.levels.map((l) => l.nama_level).join(', ') || 'Kosong'} · Lokasi: {effectiveData.locations.map((l) => l.nama_lokasi).join(', ') || 'Kosong'}
                  </span>
                </div>
                <div className="overflow-x-auto max-h-60">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-2 px-3">Nama Kolom</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Format / Nilai Valid</th>
                        <th className="py-2 px-3">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {BULK_IMPORT_COLUMNS.map((col) => (
                        <tr key={col.key}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {col.label}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                col.required ? 'text-red-700' : 'text-slate-500'
                              }`}
                            >
                              {col.required ? 'Wajib' : 'Opsional'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                            {col.format}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {col.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* 2. Upload Area & Options (Shown when not yet showing final outcome, or allow replacing) */}
          {!importOutcome && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  2. Unggah File Karyawan (.csv / .xlsx)
                </h3>
                <button
                  type="button"
                  onClick={() => handleLoadSampleTest(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Muat Data Contoh Uji Coba (6 Baris)</span>
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handleFilePicked(dropped);
                }}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-300 bg-white hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) handleFilePicked(picked);
                  }}
                  className="hidden"
                />

                {isParsing ? (
                  <div className="py-3 flex flex-col items-center gap-2 text-slate-600">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    <span className="text-xs font-medium">
                      Membaca dan memvalidasi isi file...
                    </span>
                  </div>
                ) : rawRows.length > 0 ? (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-left">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {sourceLabel}
                        </div>
                        <div className="text-xs text-slate-500">{sourceMeta}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                      >
                        Ganti File
                      </button>
                      <button
                        type="button"
                        onClick={resetUploadState}
                        className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 whitespace-nowrap"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        Tarik &amp; lepaskan file <span className="font-mono">.csv</span> atau{' '}
                        <span className="font-mono">.xlsx</span> ke area ini
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Atau pilih file dari perangkat Anda untuk langsung dilakukan pengecekan (dry-run).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Pilih File CSV / Excel</span>
                    </button>
                  </div>
                )}
              </div>

              {parseError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              {/* Import Behavior Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowUpdateExisting}
                    onChange={(e) => setAllowUpdateExisting(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-blue-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Perbarui data jika NIK / ID Karyawan sudah terdaftar
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Jika nonaktif, NIK yang sudah ada di sistem akan ditandai Error agar tidak menimpa data lama secara tidak sengaja.
                    </div>
                  </div>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Password Awal Default (untuk akun baru tanpa kolom password)
                  </label>
                  <input
                    type="text"
                    value={defaultPassword}
                    onChange={(e) => setDefaultPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3 py-1.5 font-mono text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </section>
          )}

          {/* 3. Dry-Run Validation Summary & Preview Table */}
          {validation && !importOutcome && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  3. Pratinjau &amp; Validasi Otomatis Sebelum Simpan
                </h3>
                {validation.updateCount > 0 && (
                  <span className="text-xs text-blue-700 font-medium">
                    Termasuk {validation.updateCount} baris pembaruan akun yang sudah ada
                  </span>
                )}
              </div>

              {/* Metric Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-xs text-slate-500">Total Baris</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {validation.totalRows}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <div className="text-xs text-emerald-700">Siap Diimpor</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 mt-0.5">
                    {validation.readyCount}
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    {validation.validCount} valid bersih · {validation.warningCount} peringatan
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50">
                  <div className="text-xs text-amber-800">Peringatan</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-amber-900 mt-0.5">
                    {validation.warningCount}
                  </div>
                  <div className="text-[11px] text-amber-700">
                    Tetap dapat diproses
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-red-200 bg-red-50/50">
                  <div className="text-xs text-red-700">Gagal / Error</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-red-800 mt-0.5">
                    {validation.errorCount}
                  </div>
                  <div className="text-[11px] text-red-700">
                    Akan dilewati saat impor
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                  {(
                    [
                      { id: 'all', label: `Semua (${validation.totalRows})` },
                      { id: 'ready', label: `Siap Diimpor (${validation.readyCount})` },
                      { id: 'warning', label: `Peringatan (${validation.warningCount})` },
                      { id: 'error', label: `Error (${validation.errorCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPreviewFilter(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Cari nama, NIK, atau alasan error..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Preview Data Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 whitespace-nowrap">#</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">Status Validasi</th>
                        <th className="py-2.5 px-3">Karyawan &amp; Kontak</th>
                        <th className="py-2.5 px-3">Role &amp; Level</th>
                        <th className="py-2.5 px-3">Jadwal &amp; Lokasi</th>
                        <th className="py-2.5 px-3">Catatan / Alasan Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredPreviewRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 px-4 text-center text-slate-500"
                          >
                            Tidak ada baris yang cocok dengan filter pratinjau saat ini.
                          </td>
                        </tr>
                      ) : (
                        filteredPreviewRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={
                              row.status === 'error'
                                ? 'bg-red-50/40'
                                : row.status === 'warning'
                                  ? 'bg-amber-50/30'
                                  : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 align-top">
                              {row.rowNumber}
                            </td>
                            <td className="py-2.5 px-3 align-top whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-semibold">
                                {row.status === 'valid' && (
                                  <>
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <span className="text-emerald-700">Valid</span>
                                  </>
                                )}
                                {row.status === 'warning' && (
                                  <>
                                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                                    <span className="text-amber-800">Peringatan</span>
                                  </>
                                )}
                                {row.status === 'error' && (
                                  <>
                                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                                    <span className="text-red-700">Error</span>
                                  </>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {row.operation === 'insert'
                                  ? 'Tambah Baru'
                                  : row.operation === 'update'
                                    ? 'Perbarui Data'
                                    : 'Dilewati'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 align-top">
                              <div className="font-semibold text-slate-900">
                                {row.raw.nama_lengkap || (
                                  <span className="text-red-600 italic">(Kosong)</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-600">
                                <span className="font-mono">
                                  {row.raw.nik_atau_id_karyawan || '-'}
                                </span>{' '}
                                · {row.raw.email_atau_username || '-'}
                              </div>
                              {row.raw.no_hp && (
                                <div className="text-[11px] font-mono text-slate-500">
                                  {row.raw.no_hp}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 align-top">
                              <div className="font-medium text-slate-800">
                                {row.raw.role || '-'} · {row.raw.level_jabatan || '-'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Atasan:{' '}
                                {row.raw.atasan_nik
                                  ? row.resolved?.managerName
                                    ? `${row.resolved.managerName} (${row.raw.atasan_nik})`
                                    : row.raw.atasan_nik
                                  : '-'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Status: {row.raw.status_aktif || 'aktif (default)'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 align-top max-w-[230px]">
                              <div className="font-medium text-slate-800">
                                {row.raw.pola_jadwal || '-'} ·{' '}
                                {row.resolved?.scheduleLabel ||
                                  row.raw.nama_jadwal_atau_shift ||
                                  '-'}
                              </div>
                              <div className="text-[11px] text-slate-600 truncate">
                                Lokasi: {row.raw.lokasi_diizinkan || '-'}
                              </div>
                              {row.raw.group_gps && (
                                <div className="text-[11px] text-blue-700 truncate">
                                  GPS: {row.raw.group_gps}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 align-top max-w-[260px]">
                              {row.errors.length > 0 && (
                                <ul className="space-y-0.5 text-red-700">
                                  {row.errors.map((err, i) => (
                                    <li key={i}>• {err}</li>
                                  ))}
                                </ul>
                              )}
                              {row.warnings.length > 0 && (
                                <ul className="space-y-0.5 text-amber-800 mt-0.5">
                                  {row.warnings.map((w, i) => (
                                    <li key={i}>• {w}</li>
                                  ))}
                                </ul>
                              )}
                              {row.errors.length === 0 &&
                                row.warnings.length === 0 && (
                                  <span className="text-emerald-700">
                                    Semua kolom tervalidasi lengkap.
                                  </span>
                                )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* Progress Bar During Import */}
          {isImporting && (
            <section className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-900">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Menyimpan data karyawan ke sistem HadirKu...</span>
                </span>
                <span className="font-mono tabular-nums">
                  {importProgress.current} / {importProgress.total} (
                  {importProgress.total > 0
                    ? Math.round(
                        (importProgress.current / importProgress.total) * 100
                      )
                    : 0}
                  %)
                </span>
              </div>
              <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-150"
                  style={{
                    width: `${
                      importProgress.total > 0
                        ? Math.round(
                            (importProgress.current / importProgress.total) * 100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </section>
          )}

          {/* 4. Post-Import Outcome Summary & CSV Report Download */}
          {importOutcome && (
            <section className="space-y-4">
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    Proses Import Karyawan Selesai
                  </h3>
                  <p className="text-xs text-slate-700">
                    Data karyawan baru, jadwal kerja, hak lokasi absen, serta keanggotaan Group GPS sudah aktif secara otomatis di seluruh halaman HadirKu tanpa perlu muat ulang halaman.
                  </p>
                  <p className="text-xs text-slate-600">
                    Password awal default akun baru (jika tidak diisi di kolom <span className="font-mono">password_awal</span>):{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {defaultPassword}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl border border-emerald-200 bg-white">
                  <div className="text-xs text-slate-500">Berhasil Ditambahkan</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {importOutcome.inserted}
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-blue-200 bg-white">
                  <div className="text-xs text-slate-500">Berhasil Diperbarui</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">
                    {importOutcome.updated}
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-red-200 bg-white">
                  <div className="text-xs text-slate-500">Gagal / Dilewati</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
                    {importOutcome.failed}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-600">
                  Unduh laporan hasil impor untuk meninjau status setiap baris dan memperbaiki baris yang gagal jika ada.
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadImportResultCSV(importedSnapshotRows, importOutcome)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Laporan Hasil Impor (CSV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetUploadState}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Impor File Lain</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500">
            {validation && !importOutcome ? (
              validation.readyCount > 0 ? (
                <span>
                  Siap menyimpan{' '}
                  <strong className="text-slate-900 font-mono tabular-nums">
                    {validation.readyCount}
                  </strong>{' '}
                  data karyawan
                  {validation.errorCount > 0
                    ? ` (${validation.errorCount} baris error akan dilewati)`
                    : ''}
                  .
                </span>
              ) : (
                <span className="text-red-700 font-medium">
                  Belum ada baris valid yang dapat diimpor. Perbaiki file lalu unggah ulang.
                </span>
              )
            ) : (
              <span>Mendukung format .csv dan .xlsx</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isImporting}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50"
            >
              {importOutcome ? 'Tutup & Lihat Daftar Karyawan' : 'Batal'}
            </button>
            {validation && !importOutcome && (
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={
                  isImporting ||
                  validation.readyCount === 0 ||
                  defaultPassword.trim().length < 6
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Mengimpor...</span>
                  </>
                ) : validation.errorCount > 0 ? (
                  <span>
                    Lewati Baris Error &amp; Impor Valid ({validation.readyCount})
                  </span>
                ) : (
                  <span>Impor Data Valid ({validation.readyCount})</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
