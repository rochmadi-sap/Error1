import React, { useEffect, useMemo, useState } from 'react';
import { LogOut, Navigation, User } from 'lucide-react';
import {
  AttendanceCaptureModal,
  CaptureMode,
} from './components/AttendanceCaptureModal';
import { AdminEventDashboard } from './components/dashboards/AdminEventDashboard';
import { EmployeeDashboard } from './components/dashboards/EmployeeDashboard';
import { ManagerDashboard } from './components/dashboards/ManagerDashboard';
import { SuperAdminDashboard } from './components/dashboards/SuperAdminDashboard';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LiveGpsMonitorPage } from './components/LiveGpsMonitorPage';
import { LoginPage } from './components/LoginPage';
import { PhotoPreviewModal } from './components/PhotoPreviewModal';
import { AttendanceProvider, useAttendance } from './context/AttendanceContext';
import { RoleType } from './types/attendance';
import { getAccessibleTrackingGroups } from './utils/attendanceUtils';

const ROLE_LABELS: Record<RoleType, string> = {
  employee: 'Karyawan',
  manager: 'Manager',
  admin_event: 'Admin Event',
  admin: 'Super Admin / HR',
  gps_admin: 'Admin GPS',
};

const AppShell: React.FC = () => {
  const {
    data,
    currentUser,
    currentAdmin,
    activeRole,
    setActiveRole,
    logout,
    toastMessage,
  } = useAttendance();

  const [captureMode, setCaptureMode] = useState<CaptureMode | null>(null);
  const [activeView, setActiveView] = useState<'dashboard' | 'gps_monitor'>(
    'dashboard'
  );

  const activeAccount = currentAdmin || currentUser;
  const activeAccountId = currentAdmin
    ? currentAdmin.id
    : currentUser?.id_karyawan || '';

  const isGpsAdmin = activeRole === 'gps_admin';

  const canToggleAppointedEventAdmin =
    !isGpsAdmin &&
    Boolean(currentUser?.is_admin_event) &&
    currentUser?.base_role !== 'admin' &&
    currentUser?.base_role !== 'admin_event' &&
    currentUser?.base_role !== 'gps_admin';

  const accessibleGroups = useMemo(
    () =>
      getAccessibleTrackingGroups(
        currentUser,
        activeRole,
        data.trackingGroups,
        currentAdmin
      ),
    [currentUser, currentAdmin, activeRole, data.trackingGroups]
  );

  const hasGpsMonitorAccess = isGpsAdmin || accessibleGroups.length > 0;

  useEffect(() => {
    if (!activeAccount) {
      setActiveView('dashboard');
      return;
    }
    if (isGpsAdmin) {
      setActiveView('gps_monitor');
      return;
    }
    setActiveView('dashboard');
  }, [activeAccount, activeAccountId, isGpsAdmin]);

  useEffect(() => {
    if (activeAccount && !isGpsAdmin && !hasGpsMonitorAccess) {
      setActiveView('dashboard');
    }
  }, [activeAccount, isGpsAdmin, hasGpsMonitorAccess]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {!activeAccount || !activeRole ? (
        <LoginPage />
      ) : (
        <>
          {/* Top Bar Contract: [Brand title] — [Contextual Nav] — [Profil & Logout] */}
          <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
            <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
              {/* Zone 1: Brand logo & wordmark */}
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  setActiveView(isGpsAdmin ? 'gps_monitor' : 'dashboard');
                }}
                className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
              >
                <BrandLogo size="sm" />
                <span>Hadirku</span>
              </a>

              {/* Zone 2: Navigasi Workspace (Admin Event & Live GPS Monitor sesuai hak akses) */}
              <nav
                aria-label="Navigasi Workspace"
                className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium overflow-x-auto"
              >
                {!isGpsAdmin &&
                  (canToggleAppointedEventAdmin && currentUser ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRole(currentUser.base_role);
                          setActiveView('dashboard');
                        }}
                        className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                          activeView === 'dashboard' &&
                          activeRole === currentUser.base_role
                            ? 'border-blue-600 text-slate-900'
                            : 'border-transparent text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {ROLE_LABELS[currentUser.base_role]}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRole('admin_event');
                          setActiveView('dashboard');
                        }}
                        className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                          activeView === 'dashboard' &&
                          activeRole === 'admin_event'
                            ? 'border-blue-600 text-slate-900'
                            : 'border-transparent text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Admin Event
                      </button>
                    </>
                  ) : (
                    hasGpsMonitorAccess && (
                      <button
                        type="button"
                        onClick={() => setActiveView('dashboard')}
                        className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                          activeView === 'dashboard'
                            ? 'border-blue-600 text-slate-900'
                            : 'border-transparent text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {ROLE_LABELS[activeRole]}
                      </button>
                    )
                  ))}

                {hasGpsMonitorAccess && (
                  <button
                    type="button"
                    onClick={() => setActiveView('gps_monitor')}
                    className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      isGpsAdmin || activeView === 'gps_monitor'
                        ? 'border-blue-600 text-blue-700 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Live GPS Monitor</span>
                  </button>
                )}
              </nav>

              {/* Zone 3: Profil user login & tombol Logout */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden sm:flex items-center gap-2 text-right">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-slate-900 max-w-[160px] truncate">
                      {activeAccount.nama}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ROLE_LABELS[activeRole]} ·{' '}
                      <span className="font-mono">{activeAccountId}</span>
                    </div>
                  </div>
                </div>

                <div className="sm:hidden text-xs font-semibold text-slate-900 max-w-[110px] truncate">
                  {activeAccount.nama}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveView('dashboard');
                    logout();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Content: Wallboard GPS atau Dashboard sesuai role aktif */}
          <main
            className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 space-y-6 ${
              isGpsAdmin || activeView === 'gps_monitor'
                ? 'max-w-[1600px]'
                : 'max-w-7xl'
            }`}
          >
            {isGpsAdmin || (activeView === 'gps_monitor' && hasGpsMonitorAccess) ? (
              <LiveGpsMonitorPage />
            ) : (
              <>
                {activeRole === 'employee' && (
                  <EmployeeDashboard
                    onOpenCapture={(mode) => setCaptureMode(mode)}
                  />
                )}
                {activeRole === 'manager' && (
                  <ManagerDashboard
                    onOpenCapture={(mode) => setCaptureMode(mode)}
                  />
                )}
                {activeRole === 'admin_event' && <AdminEventDashboard />}
                {activeRole === 'admin' && <SuperAdminDashboard />}
              </>
            )}
          </main>

          {/* Footer */}
          <footer className="border-t border-slate-200 bg-white mt-auto">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-2">
                <BrandLogo size="xs" />
                <span>
                  Hadirku · Sistem Absensi Karyawan & Kehadiran Event Berbasis GPS & Selfie
                </span>
              </span>
              <span className="font-mono">
                {activeAccount.email}
              </span>
            </div>
          </footer>

          {/* Modals */}
          <AttendanceCaptureModal
            mode={captureMode}
            onClose={() => setCaptureMode(null)}
          />
          <PhotoPreviewModal />
        </>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-sm px-4 py-3 rounded-lg shadow-lg border text-xs sm:text-sm font-medium transition-opacity ${
            toastMessage.type === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : toastMessage.type === 'info'
                ? 'bg-slate-900 text-white border-slate-800'
                : 'bg-emerald-700 text-white border-emerald-800'
          }`}
        >
          {toastMessage.text}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AttendanceProvider>
        <AppShell />
      </AttendanceProvider>
    </ErrorBoundary>
  );
}
