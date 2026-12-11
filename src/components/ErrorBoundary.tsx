import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg =
        'Terjadi kendala saat memuat atau menyinkronkan data aplikasi.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMsg =
          'Akses data ditolak oleh aturan keamanan database. Pastikan Anda masuk menggunakan akun yang terdaftar dan terverifikasi.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendlyMsg =
          'Batas kuota harian database tercapai. Silakan coba lagi besok atau periksa paket proyek Firebase Anda.';
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4 text-center">
            <div className="w-11 h-11 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-slate-900">
                Terjadi Gangguan Sistem
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                {friendlyMsg}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang Halaman</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
