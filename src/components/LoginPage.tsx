import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { BrandLogo } from './BrandLogo';
import {
  DEFAULT_MASTER_ADMIN_PASSWORD,
  DEFAULT_MASTER_ADMIN_USERNAME,
} from '../data/bootstrapData';
import { DEMO_PRESET_METAS, DemoPresetId } from '../data/demoPresets';

export const LoginPage: React.FC = () => {
  const {
    isCheckingSystemSetup,
    systemInitialized,
    login,
    initializeMasterAdmin,
    bootstrapDefaultSystem,
    lastLoadedPreset,
    loadDemoPreset,
    resetToStandardBootstrap,
  } = useAttendance();

  const needsInitialSetup = !isCheckingSystemSetup && !systemInitialized;

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Demo preset loader state
  const [showDemoPresets, setShowDemoPresets] = useState(true);
  const [presetBusy, setPresetBusy] = useState<
    DemoPresetId | 'reset_standard' | null
  >(null);
  const [presetNotice, setPresetNotice] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Initial Master Admin setup state
  const [setupNama, setSetupNama] = useState('');
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupJabatan, setSetupJabatan] = useState('Master Admin / HR');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupIncludeMasterData, setSetupIncludeMasterData] = useState(true);
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [isSettingUp, setIsSettingUp] = useState(false);
  const [showCustomSetupForm, setShowCustomSetupForm] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setErrorMessage('');
    setIsLoggingIn(true);
    try {
      const result = await login(identifier, password);
      if (!result.ok) {
        setErrorMessage(result.message);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSettingUp) return;
    setSetupError('');

    if (setupPassword.trim() !== setupConfirmPassword.trim()) {
      setSetupError('Konfirmasi password tidak cocok dengan password utama.');
      return;
    }

    setIsSettingUp(true);
    try {
      const result = await initializeMasterAdmin({
        nama: setupNama,
        username: setupUsername,
        email: setupEmail,
        jabatan: setupJabatan,
        password: setupPassword,
        includeInitialMasterData: setupIncludeMasterData,
      });
      if (!result.ok) {
        setSetupError(result.message);
      }
    } finally {
      setIsSettingUp(false);
    }
  };

  const handleBootstrapDefault = async () => {
    if (isSettingUp) return;
    setSetupError('');
    setIsSettingUp(true);
    try {
      const result = await bootstrapDefaultSystem();
      if (!result.ok) {
        setSetupError(result.message);
      }
    } finally {
      setIsSettingUp(false);
    }
  };

  const handleLoadPreset = async (presetId: DemoPresetId) => {
    if (presetBusy || isSettingUp || isLoggingIn) return;
    setPresetNotice(null);
    setErrorMessage('');
    setPresetBusy(presetId);
    try {
      const res = await loadDemoPreset(presetId);
      setPresetNotice({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
    } finally {
      setPresetBusy(null);
    }
  };

  const handleResetStandard = async () => {
    if (presetBusy || isSettingUp || isLoggingIn) return;
    setPresetNotice(null);
    setErrorMessage('');
    setPresetBusy('reset_standard');
    try {
      const res = await resetToStandardBootstrap();
      setPresetNotice({
        type: res.ok ? 'info' : 'error',
        text: res.message,
      });
    } finally {
      setPresetBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-lg mx-auto space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <BrandLogo size="lg" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Hadirku
            </h1>
            <p className="text-sm text-slate-600">
              Sistem Presensi Karyawan, Event &amp; Pemantauan Lapangan
            </p>
          </div>
        </div>

        {isCheckingSystemSetup ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Memeriksa status sistem...
              </p>
              <p className="text-xs text-slate-500">
                Menghubungkan ke basis data utama perusahaan.
              </p>
            </div>
          </div>
        ) : needsInitialSetup ? (
          /* Kartu Aktivasi Awal Master Admin (Hanya saat database benar-benar belum memiliki admin/pengguna) */
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-xs space-y-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <ShieldCheck className="w-4 h-4" />
                <span>Pengaturan Awal Sistem</span>
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                Aktivasi Akun Master Admin
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Database belum memiliki akun Master Admin. Jalankan bootstrap awal, buat akun admin kustom, atau muat skenario demo langsung di bawah ini.
              </p>
            </div>

            {setupError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{setupError}</span>
              </div>
            )}

            {/* Quick Standard Bootstrap Box */}
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Setting Data Awal Standar (Bootstrap)</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Membuat akun Master Admin awal dan data master dasar (<strong>3 Pola Shift</strong>, <strong>2 Level</strong>, <strong>1 Lokasi Kantor Utama</strong>, serta <strong>1 Group GPS dasar</strong>) secara bersih tanpa data dummy karyawan atau transaksi palsu.
                </p>
              </div>

              <div className="bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Username: <strong className="font-mono text-slate-900">{DEFAULT_MASTER_ADMIN_USERNAME}</strong>
                </span>
                <span>
                  Password Awal: <strong className="font-mono text-slate-900">{DEFAULT_MASTER_ADMIN_PASSWORD}</strong>
                </span>
              </div>

              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Peringatan keamanan: segera ganti password default setelah login pertama sebelum sistem digunakan di lingkungan produksi.
              </p>

              <button
                type="button"
                disabled={isSettingUp || presetBusy !== null}
                onClick={handleBootstrapDefault}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60"
              >
                {isSettingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>
                  {isSettingUp
                    ? 'Menyiapkan Data Awal...'
                    : `Aktifkan Bootstrap (${DEFAULT_MASTER_ADMIN_USERNAME} / ${DEFAULT_MASTER_ADMIN_PASSWORD})`}
                </span>
              </button>
            </div>

            <div className="pt-1 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowCustomSetupForm((v) => !v)}
                className="w-full text-xs font-medium text-slate-600 hover:text-slate-900 py-1 text-center"
              >
                {showCustomSetupForm
                  ? 'Sembunyikan form akun Master Admin kustom ▲'
                  : 'Atau buat akun Master Admin kustom ▼'}
              </button>
            </div>

            {showCustomSetupForm && (
            <form onSubmit={handleInitialSetup} className="space-y-3.5">
              <div>
                <label
                  htmlFor="setup-nama"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Lengkap Admin *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    id="setup-nama"
                    type="text"
                    required
                    disabled={isSettingUp}
                    value={setupNama}
                    onChange={(e) => setSetupNama(e.target.value)}
                    placeholder="Contoh: Administrator Perusahaan"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="setup-username"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Username Login *
                  </label>
                  <input
                    id="setup-username"
                    type="text"
                    required
                    disabled={isSettingUp}
                    value={setupUsername}
                    onChange={(e) =>
                      setSetupUsername(e.target.value.replace(/\s+/g, ''))
                    }
                    placeholder="admin"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-jabatan"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Jabatan / Unit
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      id="setup-jabatan"
                      type="text"
                      disabled={isSettingUp}
                      value={setupJabatan}
                      onChange={(e) => setSetupJabatan(e.target.value)}
                      placeholder="Master Admin / HR"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-email"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Email Resmi Perusahaan *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    id="setup-email"
                    type="email"
                    required
                    disabled={isSettingUp}
                    autoComplete="email"
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="admin@perusahaan.co.id"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="setup-password"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Password (min. 6 karakter) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      id="setup-password"
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      disabled={isSettingUp}
                      minLength={6}
                      autoComplete="new-password"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Buat password"
                      className="w-full pl-9 pr-9 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupPassword((v) => !v)}
                      className="absolute right-2 top-2 p-1 text-slate-400 hover:text-slate-700 rounded"
                      aria-label={
                        showSetupPassword
                          ? 'Sembunyikan password'
                          : 'Lihat password'
                      }
                    >
                      {showSetupPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="setup-confirm-password"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Ulangi Password *
                  </label>
                  <input
                    id="setup-confirm-password"
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    disabled={isSettingUp}
                    minLength={6}
                    autoComplete="new-password"
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="Konfirmasi password"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={setupIncludeMasterData}
                  disabled={isSettingUp}
                  onChange={(e) => setSetupIncludeMasterData(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>
                  Sertakan data master awal (3 Shift, 2 Level, 1 Lokasi, 1 Group GPS dasar)
                </span>
              </label>

              <button
                type="submit"
                disabled={isSettingUp}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60"
              >
                {isSettingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>
                  {isSettingUp
                    ? 'Mengaktifkan Master Admin...'
                    : 'Aktifkan Master Admin Kustom & Masuk'}
                </span>
              </button>
            </form>
            )}
          </div>
        ) : (
          /* Kartu Login Utama */
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-xs space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Masuk ke Akun Anda
              </h2>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email, Username, atau ID Karyawan
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    disabled={isLoggingIn}
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Masukkan email, username, atau ID karyawan"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={isLoggingIn}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-700 rounded"
                    aria-label={
                      showPassword ? 'Sembunyikan password' : 'Lihat password'
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60"
              >
                {isLoggingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{isLoggingIn ? 'Memproses...' : 'Masuk'}</span>
              </button>
            </form>
          </div>
        )}

        {/* Panel Preset Skenario Demo & Reset Standar */}
        {!isCheckingSystemSetup && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDemoPresets((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-semibold text-slate-900 truncate">
                  Paket Sample Data Demo (10 Karyawan/Model, Proyek &amp; Sektor Cilegon)
                </span>
              </div>
              {showDemoPresets ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showDemoPresets && (
              <div className="px-5 pb-5 pt-1 border-t border-slate-100 space-y-3">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Muat langsung data lokasi, jadwal harian &amp; shift, level, tracking group, event, laporan insiden, dan riwayat GPS hari ini untuk presentasi klien.
                </p>

                {presetNotice && (
                  <div
                    role="status"
                    className={`p-2.5 rounded-lg border text-xs ${
                      presetNotice.type === 'error'
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : presetNotice.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-blue-50 border-blue-200 text-blue-800'
                    }`}
                  >
                    {presetNotice.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_PRESET_METAS.map((preset) => {
                    const isTenPerModel = preset.id === 'ten_per_model';
                    const isProject = preset.id === 'perusahaan_proyek';
                    const isBusy = presetBusy === preset.id;
                    const isActive = lastLoadedPreset?.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={presetBusy !== null || isSettingUp || isLoggingIn}
                        onClick={() => handleLoadPreset(preset.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-60 ${
                          isTenPerModel
                            ? 'sm:col-span-2 bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                            : isProject
                              ? 'sm:col-span-2 bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                              : isActive
                                ? 'bg-blue-50 text-blue-800 border-blue-400'
                                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {isBusy ? 'Memuat...' : preset.buttonLabel}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={presetBusy !== null || isSettingUp || isLoggingIn}
                    onClick={handleResetStandard}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-60"
                  >
                    {presetBusy === 'reset_standard' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {presetBusy === 'reset_standard'
                        ? 'Mereset ke Data Standar...'
                        : 'Reset / Kembali ke Data Standar'}
                    </span>
                  </button>
                </div>

                {lastLoadedPreset && !needsInitialSetup && (
                  <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                    <div className="text-[11px] font-bold text-emerald-900">
                      Akun Demo Aktif ({lastLoadedPreset.title})
                    </div>

                    <div className="bg-white border border-emerald-200 rounded-lg p-2.5 space-y-1.5 text-[11px]">
                      <div className="font-semibold text-slate-900 flex items-center justify-between gap-2">
                        <span>Ringkasan Karyawan per Model Data</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          Total {lastLoadedPreset.modelSummary.totalEmployees} org
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-700">
                        <div>
                          Harian: <strong className="text-slate-900">{lastLoadedPreset.modelSummary.dailyEmployees}</strong> org
                        </div>
                        <div>
                          Shift: <strong className="text-slate-900">{lastLoadedPreset.modelSummary.shiftEmployees}</strong> org
                        </div>
                        <div>
                          Lokasi ({lastLoadedPreset.modelSummary.perLocationCounts.length}):{' '}
                          <strong className="text-slate-900">
                            {lastLoadedPreset.modelSummary.perLocationCounts.map((l) => l.count).join('/')}
                          </strong>{' '}
                          org
                        </div>
                        <div>
                          Group GPS ({lastLoadedPreset.modelSummary.perGroupCounts.length}):{' '}
                          <strong className="text-slate-900">
                            {lastLoadedPreset.modelSummary.perGroupCounts.map((g) => g.count).join('/')}
                          </strong>{' '}
                          org
                        </div>
                        <div className="col-span-2">
                          Level &amp; Toleransi:{' '}
                          <strong className="text-slate-900">
                            {lastLoadedPreset.modelSummary.perLevelCounts
                              .map((lvl) => `${lvl.name} (${lvl.count})`)
                              .join(' · ')}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {lastLoadedPreset.sampleAccounts.map((acc) => (
                        <div
                          key={`${acc.roleLabel}-${acc.identifier}`}
                          className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {acc.roleLabel} · {acc.nama}
                            </div>
                            <div className="font-mono text-slate-600 truncate">
                              {acc.identifier} / {acc.password}
                            </div>
                          </div>
                          {!acc.password.startsWith('(') && (
                            <button
                              type="button"
                              onClick={() => {
                                setIdentifier(acc.identifier);
                                setPassword(acc.password);
                                setErrorMessage('');
                              }}
                              className="px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 shrink-0"
                            >
                              Isi Form
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

