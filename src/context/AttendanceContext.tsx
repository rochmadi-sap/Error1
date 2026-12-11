import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  ensureCompactPhotoDataUrl,
  generateSaltHex,
  googleProvider,
  handleFirestoreError,
  hashCredentialPassword,
  OperationType,
  sha256Hex,
  stripUndefined,
} from '../firebase';
import {
  AdminUser,
  AttendanceStoreData,
  CompanyEvent,
  DayKey,
  Employee,
  EmployeeLevel,
  EmployeeSchedule,
  EventAttendanceRecord,
  FieldReport,
  FieldReportReply,
  GpsAdaptiveConfig,
  GpsTrackPoint,
  GpsTrackSource,
  LocationPoint,
  RegularAttendanceRecord,
  ReportCategory,
  ReportResolutionStatus,
  RoleType,
  ShiftDefinition,
  TrackingGroup,
} from '../types/attendance';
import {
  calculateHaversineDistanceMeters,
  canUserUpdateReportResolution,
  createStandardDaySchedule,
  DEFAULT_TRACKING_SCHEDULE_WINDOW,
  EmployeeTrackingScheduleEvaluation,
  evaluateCheckInTimeStatus,
  evaluateCheckOutComparison,
  evaluateEmployeeTrackingSchedule,
  evaluateEventTimeStatus,
  findNearestAllowedLocation,
  formatTimeHHMMSS,
  getAllowedShiftsForEmployee,
  getEffectiveScheduleForDate,
  getEffectiveWorkType,
  getTodayDateKey,
  isShiftCrossDay,
  suggestClosestShift,
} from '../utils/attendanceUtils';
import {
  BOOTSTRAP_LEVELS,
  BOOTSTRAP_LOCATIONS,
  BOOTSTRAP_SHIFTS,
  BOOTSTRAP_TRACKING_GROUPS,
  DEFAULT_MASTER_ADMIN_EMAIL,
  DEFAULT_MASTER_ADMIN_ID,
  DEFAULT_MASTER_ADMIN_NAME,
  DEFAULT_MASTER_ADMIN_PASSWORD,
  DEFAULT_MASTER_ADMIN_TITLE,
  DEFAULT_MASTER_ADMIN_USERNAME,
} from '../data/bootstrapData';
import {
  buildDemoPreset,
  DemoPresetId,
  DemoPresetModelSummary,
  DemoSampleAccountInfo,
} from '../data/demoPresets';

const LEGACY_LOCAL_KEYS = [
  'hadirku_prod_store_v1',
  'hadirku_prod_session_v1',
  'hadirku_store_v1',
  'hadirku_auth_session_v1',
  'hadirku_preset_v1',
];

export const DEFAULT_GPS_ADAPTIVE_CONFIG: GpsAdaptiveConfig = {
  movingIntervalSec: 60,
  stationaryIntervalSec: 150,
  distanceThresholdMeters: 15,
};

export function createEmptyStoreData(): AttendanceStoreData {
  return {
    adminUsers: [],
    levels: [],
    locations: [],
    shifts: [],
    employees: [],
    schedules: [],
    regularAttendances: [],
    events: [],
    eventAttendances: [],
    fieldReports: [],
    trackingGroups: [],
    gpsTracks: [],
    gpsAdaptiveConfig: { ...DEFAULT_GPS_ADAPTIVE_CONFIG },
  };
}

function normalizeGpsAdaptiveConfig(
  raw?: Partial<GpsAdaptiveConfig>
): GpsAdaptiveConfig {
  const moving = Number(raw?.movingIntervalSec);
  const stationary = Number(raw?.stationaryIntervalSec);
  const threshold = Number(raw?.distanceThresholdMeters);
  return {
    movingIntervalSec:
      Number.isFinite(moving) && moving >= 10 && moving <= 300
        ? Math.round(moving)
        : DEFAULT_GPS_ADAPTIVE_CONFIG.movingIntervalSec,
    stationaryIntervalSec:
      Number.isFinite(stationary) && stationary >= 60 && stationary <= 600
        ? Math.round(stationary)
        : DEFAULT_GPS_ADAPTIVE_CONFIG.stationaryIntervalSec,
    distanceThresholdMeters:
      Number.isFinite(threshold) && threshold >= 5 && threshold <= 500
        ? Math.round(threshold)
        : DEFAULT_GPS_ADAPTIVE_CONFIG.distanceThresholdMeters,
  };
}

function normalizeScheduleDoc(
  raw: Record<string, unknown>
): EmployeeSchedule {
  const perHariRaw = (raw.per_hari || {}) as Record<
    DayKey,
    { aktif?: boolean; jam_masuk?: string; jam_pulang?: string }
  >;
  const nextPerHari = {} as Record<
    DayKey,
    { aktif: boolean; jam_masuk: string; jam_pulang: string }
  >;
  const defaultMasuk =
    typeof raw.jam_masuk_default === 'string' && raw.jam_masuk_default
      ? raw.jam_masuk_default
      : '08:00';
  const defaultPulang =
    typeof raw.jam_pulang_default === 'string' && raw.jam_pulang_default
      ? raw.jam_pulang_default
      : '17:00';
  (['senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu', 'minggu'] as DayKey[]).forEach(
    (day) => {
      const cell = perHariRaw[day];
      nextPerHari[day] = {
        aktif: Boolean(cell?.aktif),
        jam_masuk: cell?.jam_masuk || defaultMasuk,
        jam_pulang: cell?.jam_pulang || defaultPulang,
      };
    }
  );
  return {
    employee_id: String(raw.employee_id || ''),
    nama_pola: String(raw.nama_pola || 'Reguler Kantor'),
    tipe: raw.tipe === 'shift' ? 'shift' : 'harian',
    jam_masuk_default: defaultMasuk,
    jam_pulang_default: defaultPulang,
    per_hari: nextPerHari,
  };
}

function normalizeFieldReportDoc(raw: Record<string, unknown>): FieldReport {
  const rep = raw as unknown as FieldReport;
  const existingPhotos = Array.isArray(rep.photos)
    ? rep.photos
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .slice(0, 3)
    : [];
  const normalizedPhotos =
    existingPhotos.length > 0
      ? existingPhotos
      : rep.photo
        ? [rep.photo]
        : [];
  const primaryPhoto = rep.photo || normalizedPhotos[0] || '';
  const resolvedStatus: ReportResolutionStatus =
    rep.resolution_status === 'Terbuka' ||
    rep.resolution_status === 'Sedang Diproses' ||
    rep.resolution_status === 'Selesai'
      ? rep.resolution_status
      : rep.status === 'Sudah Ditinjau'
        ? 'Sedang Diproses'
        : 'Terbuka';
  return {
    ...rep,
    photo: primaryPhoto,
    photos: normalizedPhotos,
    resolution_status: resolvedStatus,
    recipient_ids: Array.isArray(rep.recipient_ids) ? rep.recipient_ids : [],
    replies: Array.isArray(rep.replies) ? rep.replies : [],
    read_by_ids: Array.isArray(rep.read_by_ids)
      ? rep.read_by_ids
      : [rep.employee_id],
  };
}

async function commitOperationsInBatches(
  operations: Array<(batch: WriteBatch) => void>
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const chunk = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((op) => op(batch));
    await batch.commit();
  }
}

function cleanupLegacyLocalStorage(): void {
  try {
    LEGACY_LOCAL_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage access errors
  }
}

interface AuthSession {
  userType: 'admin' | 'employee';
  userId: string;
  role: RoleType;
}

export interface PhotoModalPayload {
  title: string;
  subtitle: string;
  photoUrl: string;
  photos?: string[];
  initialPhotoIndex?: number;
  waktu: string;
  lokasi: string;
  jarakM?: number;
  radiusStatus?: string;
  timeStatus?: string;
  lat?: number;
  lng?: number;
  extraNote?: string;
  verificationBadge?: string;
}

interface AttendanceContextValue {
  data: AttendanceStoreData;
  isCheckingSystemSetup: boolean;
  systemInitialized: boolean;
  currentUser: Employee | null;
  currentAdmin: AdminUser | null;
  activeRole: RoleType | null;
  login: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; message: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; message: string }>;
  logout: () => void;
  setActiveRole: (role: RoleType) => void;
  initializeMasterAdmin: (params: {
    nama: string;
    username: string;
    email: string;
    jabatan?: string;
    password: string;
    includeInitialMasterData?: boolean;
  }) => Promise<{ ok: boolean; message: string }>;
  bootstrapDefaultSystem: () => Promise<{ ok: boolean; message: string }>;
  seedSpecialMasterData: () => Promise<{ ok: boolean; message: string }>;
  ensureBootstrapAdminAndMasterData: () => Promise<{
    ok: boolean;
    message: string;
  }>;
  resetDefaultAdminPassword: () => Promise<{ ok: boolean; message: string }>;
  clearCompanyData: (mode: 'operational_only' | 'factory_reset') => {
    ok: boolean;
    message: string;
  };
  lastLoadedPreset: {
    id: DemoPresetId;
    title: string;
    snapshotHints: string[];
    sampleAccounts: DemoSampleAccountInfo[];
    modelSummary: DemoPresetModelSummary;
  } | null;
  loadDemoPreset: (presetId: DemoPresetId) => Promise<{
    ok: boolean;
    message: string;
    sampleAccounts?: DemoSampleAccountInfo[];
    modelSummary?: DemoPresetModelSummary;
  }>;
  resetToStandardBootstrap: () => Promise<{ ok: boolean; message: string }>;
  toastMessage: { text: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  photoPreview: PhotoModalPayload | null;
  setPhotoPreview: (payload: PhotoModalPayload | null) => void;

  // Regular attendance
  submitRegularCheckIn: (params: {
    employeeId: string;
    photo: string;
    lat: number;
    lng: number;
    shiftId?: string;
    isDinasLuar?: boolean;
    dinasLuarNote?: string;
    dinasLuarLocationLabel?: string;
  }) => { ok: boolean; message: string };
  submitRegularCheckOut: (params: {
    employeeId: string;
    photo: string;
    lat: number;
    lng: number;
  }) => { ok: boolean; message: string };
  submitLeaveStatus: (params: {
    employeeId: string;
    status: 'Izin' | 'Sakit';
    note: string;
    tanggal?: string;
    photo?: string;
  }) => { ok: boolean; message: string };
  verifyDinasLuar: (params: {
    recordId: string;
    verified: boolean;
  }) => { ok: boolean; message: string };

  // Event attendance & management
  submitEventAttendance: (params: {
    eventId: string;
    employeeId: string;
    photo: string;
    lat: number;
    lng: number;
  }) => { ok: boolean; message: string };
  addEvent: (event: Omit<CompanyEvent, 'id'>) => void;
  updateEvent: (event: CompanyEvent) => void;
  deleteEvent: (eventId: string) => void;
  updateEventParticipants: (eventId: string, participantIds: string[]) => void;

  // Master data CRUD (Super Admin)
  addAdminUser: (admin: Omit<AdminUser, 'id'>) => void;
  updateAdminUser: (admin: AdminUser) => void;
  deleteAdminUser: (adminId: string) => void;
  addEmployee: (emp: Employee, schedule?: EmployeeSchedule) => void;
  updateEmployee: (emp: Employee) => void;
  bulkImportEmployees: (
    items: Array<{
      employee: Employee;
      schedule: EmployeeSchedule;
      trackingGroupIds: string[];
      operation: 'insert' | 'update';
    }>
  ) => { inserted: number; updated: number };
  prepareMasterDataForImportTest: () => AttendanceStoreData;
  deleteEmployee: (employeeId: string) => void;
  addLevel: (level: Omit<EmployeeLevel, 'id'>) => void;
  updateLevel: (level: EmployeeLevel) => void;
  deleteLevel: (levelId: string) => void;
  addLocation: (loc: Omit<LocationPoint, 'id'>, assignToAllEmployees?: boolean) => void;
  updateLocation: (loc: LocationPoint) => void;
  deleteLocation: (locationId: string) => void;
  addShift: (shift: Omit<ShiftDefinition, 'id'>) => void;
  updateShift: (shift: ShiftDefinition) => void;
  deleteShift: (shiftId: string) => void;
  updateSchedule: (schedule: EmployeeSchedule, allowedShiftIds?: string[]) => void;

  // Field reports
  submitFieldReport: (params: {
    employeeId: string;
    kategori: ReportCategory;
    title: string;
    description: string;
    photo?: string;
    photos?: string[];
    lat: number;
    lng: number;
    recipientIds?: string[];
  }) => { ok: boolean; message: string };
  reviewFieldReport: (params: {
    reportId: string;
    managerNote?: string;
    markReviewed?: boolean;
  }) => void;
  addFieldReportReply: (params: {
    reportId: string;
    message: string;
  }) => { ok: boolean; message: string };
  updateFieldReportResolutionStatus: (params: {
    reportId: string;
    nextStatus: ReportResolutionStatus;
  }) => { ok: boolean; message: string };
  markFieldReportRead: (reportId: string) => void;

  // Group GPS tracking
  addTrackingGroup: (group: Omit<TrackingGroup, 'id'>) => void;
  updateTrackingGroup: (group: TrackingGroup) => void;
  deleteTrackingGroup: (groupId: string) => void;
  recordGpsTrackPoint: (params: {
    employeeId: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    source: GpsTrackSource;
    eventId?: string;
    outOfSchedule?: boolean;
    customDate?: Date;
  }) => GpsTrackPoint;
  trackingEnabled: boolean;
  setTrackingEnabled: (enabled: boolean) => void;
  trackingIntervalSec: number;
  setTrackingIntervalSec: (sec: number) => void;
  gpsAdaptiveConfig: GpsAdaptiveConfig;
  updateGpsAdaptiveConfig: (cfg: GpsAdaptiveConfig) => void;
  gpsMotionState: 'moving' | 'stationary';
  activeGpsIntervalSec: number;
  lastGpsDistanceDeltaM: number | null;
  lastGpsError: string | null;
  hasCheckedOutToday: boolean;
  isTrackingEligible: boolean;
  activeTrackingContext: {
    source: GpsTrackSource;
    eventId?: string;
    label: string;
  } | null;
  employeeScheduleEvaluation: EmployeeTrackingScheduleEvaluation | null;
  sendCurrentGpsPoint: () => Promise<{
    ok: boolean;
    message: string;
    point?: GpsTrackPoint;
  }>;
  setEmployeesGpsTracked: (employeeIds: string[], tracked: boolean) => void;
}

const AttendanceContext = createContext<AttendanceContextValue | null>(null);

export const AttendanceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [data, setData] = useState<AttendanceStoreData>(() =>
    createEmptyStoreData()
  );
  const [session, setSession] = useState<AuthSession | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isCheckingSystemSetup, setIsCheckingSystemSetup] =
    useState<boolean>(true);
  const [systemInitialized, setSystemInitialized] = useState<boolean>(false);

  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const [photoPreview, setPhotoPreview] = useState<PhotoModalPayload | null>(
    null
  );
  const [lastLoadedPreset, setLastLoadedPreset] =
    useState<AttendanceContextValue['lastLoadedPreset']>(null);
  const [trackingEnabled, setTrackingEnabled] = useState<boolean>(true);
  const [gpsMotionState, setGpsMotionState] = useState<'moving' | 'stationary'>(
    'moving'
  );
  const [lastGpsDistanceDeltaM, setLastGpsDistanceDeltaM] = useState<
    number | null
  >(null);
  const [lastGpsError, setLastGpsError] = useState<string | null>(null);

  const gpsLoopTimeoutRef = useRef<number | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);
  const isTrackingActiveRef = useRef<boolean>(false);
  const lastWatchTriggerMsRef = useRef<number>(0);
  const lastValidSentRef = useRef<{
    employeeId: string;
    lat: number;
    lng: number;
    timestampMs: number;
    waktu: string;
    statusKey: string;
  } | null>(null);

  const employeeDirectoryRef = useRef<Employee[]>([]);
  const employeePrivateRef = useRef<
    Record<string, { email?: string; no_hp?: string; uid?: string }>
  >({});

  const gpsAdaptiveConfig = normalizeGpsAdaptiveConfig(data.gpsAdaptiveConfig);
  const activeGpsIntervalSec =
    gpsMotionState === 'moving'
      ? gpsAdaptiveConfig.movingIntervalSec
      : gpsAdaptiveConfig.stationaryIntervalSec;

  const stopAllGpsTracking = useCallback(() => {
    isTrackingActiveRef.current = false;
    if (gpsLoopTimeoutRef.current !== null) {
      window.clearTimeout(gpsLoopTimeoutRef.current);
      gpsLoopTimeoutRef.current = null;
    }
    if (gpsWatchIdRef.current !== null) {
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
      gpsWatchIdRef.current = null;
    }
  }, []);

  const showToast = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'success') => {
      setToastMessage({ text, type });
    },
    []
  );

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const checkSystemStatusFromServer = useCallback(async (): Promise<boolean> => {
    try {
      const statusRef = doc(db, 'system', 'status');
      let snap;
      try {
        snap = await getDocFromServer(statusRef);
      } catch {
        snap = await getDoc(statusRef);
      }
      const initialized =
        snap.exists() && snap.data()?.initialized === true;
      setSystemInitialized(initialized);
      return initialized;
    } catch (error) {
      console.error('Failed to check system status:', error);
      return false;
    }
  }, []);

  // Boot: clear legacy local demo/storage keys & monitor Firebase Auth state
  useEffect(() => {
    cleanupLegacyLocalStorage();
    let mounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!mounted) return;
      setFirebaseUser(user);
      setAuthReady(true);

      const initialized = await checkSystemStatusFromServer();
      if (!mounted) return;

      if (user && user.emailVerified) {
        try {
          const linkSnap = await getDoc(doc(db, 'user_links', user.uid));
          if (linkSnap.exists()) {
            const link = linkSnap.data() as {
              userType?: 'admin' | 'employee';
              userId?: string;
              role?: RoleType;
              statusAkun?: string;
            };
            if (link.userType && link.userId && link.statusAkun === 'Aktif') {
              if (link.userType === 'admin') {
                const admSnap = await getDoc(
                  doc(db, 'admin_users', link.userId)
                );
                if (
                  admSnap.exists() &&
                  admSnap.data()?.status_akun === 'Aktif'
                ) {
                  const admData = admSnap.data() as AdminUser;
                  setSystemInitialized(true);
                  setSession({
                    userType: 'admin',
                    userId: admData.id,
                    role: admData.role === 'gps_admin' ? 'gps_admin' : 'admin',
                  });
                }
              } else {
                const empSnap = await getDoc(
                  doc(db, 'employees', link.userId)
                );
                if (
                  empSnap.exists() &&
                  empSnap.data()?.status_akun === 'Aktif'
                ) {
                  const empData = empSnap.data() as Employee;
                  const validRole: RoleType =
                    empData.base_role === 'gps_admin'
                      ? 'gps_admin'
                      : link.role === 'admin_event' && empData.is_admin_event
                        ? 'admin_event'
                        : empData.base_role;
                  setSystemInitialized(true);
                  setSession({
                    userType: 'employee',
                    userId: empData.id_karyawan,
                    role: validRole,
                  });
                }
              }
            }
          } else if (!initialized && user.email) {
            // Fallback check for bootstrapped/existing admin if status doc wasn't created
            try {
              const adminSnap = await getDocs(
                query(
                  collection(db, 'admin_users'),
                  where('email', '==', user.email.toLowerCase()),
                  limit(1)
                )
              );
              if (!adminSnap.empty) {
                setSystemInitialized(true);
              }
            } catch {
              // Ignore if not admin
            }
          }
        } catch (err) {
          console.error('Session restore error:', err);
        }
      } else {
        setSession(null);
      }

      if (mounted) {
        setIsCheckingSystemSetup(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [checkSystemStatusFromServer]);

  // Real-time Firestore synchronization gated strictly on verified auth & active session
  const firebaseUid = firebaseUser?.uid || '';
  const sessionUserType = session?.userType || '';
  const sessionUserId = session?.userId || '';
  const sessionRole = session?.role || '';

  useEffect(() => {
    if (!authReady || !firebaseUid || !sessionUserId || !sessionUserType) {
      return;
    }

    const isAdminSession =
      sessionUserType === 'admin' && sessionRole === 'admin';
    const isAdminRole = isAdminSession || sessionRole === 'admin';
    const isGpsAdminRole = sessionRole === 'gps_admin';
    const isEventAdminRole = sessionRole === 'admin_event';
    const isManagerRole = sessionRole === 'manager';

    const unsubs: Array<() => void> = [];

    const mergeEmployeesWithPrivate = (
      dirList: Employee[],
      privMap: Record<string, { email?: string; no_hp?: string; uid?: string }>
    ): Employee[] =>
      dirList.map((emp) => {
        const priv = privMap[emp.id_karyawan];
        return {
          ...emp,
          email: priv?.email || emp.email || '',
          no_hp: priv?.no_hp ?? emp.no_hp,
          password: '',
          status_akun: emp.status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
          is_gps_tracked: Boolean(emp.is_gps_tracked),
          monitored_group_ids: Array.isArray(emp.monitored_group_ids)
            ? emp.monitored_group_ids
            : [],
          allowed_location_ids: Array.isArray(emp.allowed_location_ids)
            ? emp.allowed_location_ids
            : [],
          allowed_shift_ids: Array.isArray(emp.allowed_shift_ids)
            ? emp.allowed_shift_ids
            : [],
          work_type: emp.work_type === 'shift' ? 'shift' : 'daily',
          profile_mode: 'regular',
        };
      });

    // 1. system/config
    unsubs.push(
      onSnapshot(
        doc(db, 'system', 'config'),
        (snap) => {
          if (snap.exists()) {
            setData((prev) => ({
              ...prev,
              gpsAdaptiveConfig: normalizeGpsAdaptiveConfig(
                snap.data() as Partial<GpsAdaptiveConfig>
              ),
            }));
          }
        },
        (error) =>
          handleFirestoreError(error, OperationType.GET, 'system/config')
      )
    );

    // 2. admin_users
    if (isAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'admin_users'), limit(100)),
          (snap) => {
            const list: AdminUser[] = snap.docs.map((d) => {
              const raw = d.data() as AdminUser;
              return {
                ...raw,
                password: '',
                role: raw.role === 'gps_admin' ? 'gps_admin' : 'admin',
                status_akun:
                  raw.status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
                monitored_group_ids: Array.isArray(raw.monitored_group_ids)
                  ? raw.monitored_group_ids
                  : [],
              };
            });
            setData((prev) => ({ ...prev, adminUsers: list }));
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'admin_users')
        )
      );
    } else if (sessionUserType === 'admin') {
      unsubs.push(
        onSnapshot(
          doc(db, 'admin_users', sessionUserId),
          (snap) => {
            if (!snap.exists()) {
              setData((prev) => ({ ...prev, adminUsers: [] }));
              return;
            }
            const raw = snap.data() as AdminUser;
            setData((prev) => ({
              ...prev,
              adminUsers: [
                {
                  ...raw,
                  password: '',
                  role: raw.role === 'gps_admin' ? 'gps_admin' : 'admin',
                  status_akun:
                    raw.status_akun === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
                  monitored_group_ids: Array.isArray(raw.monitored_group_ids)
                    ? raw.monitored_group_ids
                    : [],
                },
              ],
            }));
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.GET,
              `admin_users/${sessionUserId}`
            )
        )
      );
    }

    // 3. employees (non-PII directory)
    const empQuery =
      isAdminRole || isGpsAdminRole || isEventAdminRole
        ? query(collection(db, 'employees'), limit(500))
        : query(
            collection(db, 'employees'),
            where('status_akun', '==', 'Aktif'),
            limit(500)
          );
    unsubs.push(
      onSnapshot(
        empQuery,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as Employee);
          employeeDirectoryRef.current = list;
          setData((prev) => ({
            ...prev,
            employees: mergeEmployeesWithPrivate(
              list,
              employeePrivateRef.current
            ),
          }));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'employees')
      )
    );

    // 4. employees_private (PII strictly restricted to admin or self)
    if (isAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'employees_private'), limit(500)),
          (snap) => {
            const nextPriv: Record<
              string,
              { email?: string; no_hp?: string; uid?: string }
            > = {};
            snap.docs.forEach((d) => {
              const val = d.data() as {
                id_karyawan: string;
                email?: string;
                no_hp?: string;
                uid?: string;
              };
              nextPriv[d.id] = val;
            });
            employeePrivateRef.current = nextPriv;
            setData((prev) => ({
              ...prev,
              employees: mergeEmployeesWithPrivate(
                employeeDirectoryRef.current,
                nextPriv
              ),
            }));
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.LIST,
              'employees_private'
            )
        )
      );
    } else if (sessionUserType === 'employee') {
      unsubs.push(
        onSnapshot(
          doc(db, 'employees_private', sessionUserId),
          (snap) => {
            if (snap.exists()) {
              const val = snap.data() as {
                email?: string;
                no_hp?: string;
                uid?: string;
              };
              employeePrivateRef.current = {
                ...employeePrivateRef.current,
                [sessionUserId]: val,
              };
              setData((prev) => ({
                ...prev,
                employees: mergeEmployeesWithPrivate(
                  employeeDirectoryRef.current,
                  employeePrivateRef.current
                ),
              }));
            }
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.GET,
              `employees_private/${sessionUserId}`
            )
        )
      );
    }

    // 5. levels, locations, shifts, events, tracking_groups
    unsubs.push(
      onSnapshot(
        query(collection(db, 'levels'), limit(100)),
        (snap) => {
          setData((prev) => ({
            ...prev,
            levels: snap.docs.map((d) => d.data() as EmployeeLevel),
          }));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'levels')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'locations'), limit(100)),
        (snap) => {
          setData((prev) => ({
            ...prev,
            locations: snap.docs.map((d) => d.data() as LocationPoint),
          }));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'locations')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'shifts'), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => {
            const sh = d.data() as ShiftDefinition;
            return {
              ...sh,
              lintas_hari: isShiftCrossDay(sh.jam_masuk, sh.jam_keluar),
            };
          });
          setData((prev) => ({ ...prev, shifts: list }));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'shifts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'events'), limit(200)),
        (snap) => {
          setData((prev) => ({
            ...prev,
            events: snap.docs.map((d) => d.data() as CompanyEvent),
          }));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'events')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tracking_groups'), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => {
            const grp = d.data() as TrackingGroup;
            return {
              ...grp,
              member_ids: Array.isArray(grp.member_ids) ? grp.member_ids : [],
              schedule_windows:
                Array.isArray(grp.schedule_windows) &&
                grp.schedule_windows.length > 0
                  ? grp.schedule_windows
                  : [DEFAULT_TRACKING_SCHEDULE_WINDOW],
            };
          });
          setData((prev) => ({ ...prev, trackingGroups: list }));
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, 'tracking_groups')
      )
    );

    // 6. schedules (role-scoped)
    if (isAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'schedules'), limit(500)),
          (snap) => {
            setData((prev) => ({
              ...prev,
              schedules: snap.docs.map((d) => normalizeScheduleDoc(d.data())),
            }));
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'schedules')
        )
      );
    } else if (sessionUserType === 'employee') {
      const schedBuckets: Record<string, EmployeeSchedule[]> = {};
      const syncScheds = () => {
        const merged = new Map<string, EmployeeSchedule>();
        Object.values(schedBuckets).forEach((arr) =>
          arr.forEach((s) => merged.set(s.employee_id, s))
        );
        setData((prev) => ({
          ...prev,
          schedules: Array.from(merged.values()),
        }));
      };
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'schedules'),
            where('employee_id', '==', sessionUserId),
            limit(5)
          ),
          (snap) => {
            schedBuckets.self = snap.docs.map((d) =>
              normalizeScheduleDoc(d.data())
            );
            syncScheds();
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'schedules')
        )
      );
      if (isManagerRole) {
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'schedules'),
              where('manager_id', '==', sessionUserId),
              limit(300)
            ),
            (snap) => {
              schedBuckets.team = snap.docs.map((d) =>
                normalizeScheduleDoc(d.data())
              );
              syncScheds();
            },
            (error) =>
              handleFirestoreError(error, OperationType.LIST, 'schedules')
          )
        );
      }
    }

    // 7. regular_attendances (role-scoped)
    if (isAdminRole || isGpsAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'regular_attendances'), limit(500)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as RegularAttendanceRecord)
              .sort((a, b) =>
                (b.check_in_iso || b.tanggal).localeCompare(
                  a.check_in_iso || a.tanggal
                )
              );
            setData((prev) => ({ ...prev, regularAttendances: list }));
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.LIST,
              'regular_attendances'
            )
        )
      );
    } else if (sessionUserType === 'employee') {
      const attBuckets: Record<string, RegularAttendanceRecord[]> = {};
      const syncAtt = () => {
        const merged = new Map<string, RegularAttendanceRecord>();
        Object.values(attBuckets).forEach((arr) =>
          arr.forEach((r) => merged.set(r.id, r))
        );
        const sorted = Array.from(merged.values()).sort((a, b) =>
          (b.check_in_iso || b.tanggal).localeCompare(
            a.check_in_iso || a.tanggal
          )
        );
        setData((prev) => ({ ...prev, regularAttendances: sorted }));
      };
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'regular_attendances'),
            where('employee_id', '==', sessionUserId),
            limit(200)
          ),
          (snap) => {
            attBuckets.self = snap.docs.map(
              (d) => d.data() as RegularAttendanceRecord
            );
            syncAtt();
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.LIST,
              'regular_attendances'
            )
        )
      );
      if (isManagerRole) {
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'regular_attendances'),
              where('manager_id', '==', sessionUserId),
              limit(300)
            ),
            (snap) => {
              attBuckets.team = snap.docs.map(
                (d) => d.data() as RegularAttendanceRecord
              );
              syncAtt();
            },
            (error) =>
              handleFirestoreError(
                error,
                OperationType.LIST,
                'regular_attendances'
              )
          )
        );
      }
    }

    // 8. event_attendances (role-scoped)
    if (isAdminRole || isEventAdminRole || isGpsAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'event_attendances'), limit(500)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as EventAttendanceRecord)
              .sort((a, b) => b.check_in_iso.localeCompare(a.check_in_iso));
            setData((prev) => ({ ...prev, eventAttendances: list }));
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.LIST,
              'event_attendances'
            )
        )
      );
    } else if (sessionUserType === 'employee') {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'event_attendances'),
            where('employee_id', '==', sessionUserId),
            limit(200)
          ),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as EventAttendanceRecord)
              .sort((a, b) => b.check_in_iso.localeCompare(a.check_in_iso));
            setData((prev) => ({ ...prev, eventAttendances: list }));
          },
          (error) =>
            handleFirestoreError(
              error,
              OperationType.LIST,
              'event_attendances'
            )
        )
      );
    }

    // 9. field_reports (role-scoped)
    if (isAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'field_reports'), limit(300)),
          (snap) => {
            const list = snap.docs
              .map((d) => normalizeFieldReportDoc(d.data()))
              .sort((a, b) => b.created_iso.localeCompare(a.created_iso));
            setData((prev) => ({ ...prev, fieldReports: list }));
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'field_reports')
        )
      );
    } else if (sessionUserType === 'employee') {
      const repBuckets: Record<string, FieldReport[]> = {};
      const syncReps = () => {
        const merged = new Map<string, FieldReport>();
        Object.values(repBuckets).forEach((arr) =>
          arr.forEach((r) => merged.set(r.id, r))
        );
        const sorted = Array.from(merged.values()).sort((a, b) =>
          b.created_iso.localeCompare(a.created_iso)
        );
        setData((prev) => ({ ...prev, fieldReports: sorted }));
      };
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'field_reports'),
            where('employee_id', '==', sessionUserId),
            limit(150)
          ),
          (snap) => {
            repBuckets.sent = snap.docs.map((d) =>
              normalizeFieldReportDoc(d.data())
            );
            syncReps();
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'field_reports')
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'field_reports'),
            where('manager_id', '==', sessionUserId),
            limit(150)
          ),
          (snap) => {
            repBuckets.mgr = snap.docs.map((d) =>
              normalizeFieldReportDoc(d.data())
            );
            syncReps();
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'field_reports')
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'field_reports'),
            where('recipient_ids', 'array-contains', sessionUserId),
            limit(150)
          ),
          (snap) => {
            repBuckets.recv = snap.docs.map((d) =>
              normalizeFieldReportDoc(d.data())
            );
            syncReps();
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'field_reports')
        )
      );
    }

    // 10. gps_tracks (role-scoped)
    if (isAdminRole || isGpsAdminRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'gps_tracks'), limit(500)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as GpsTrackPoint)
              .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
            setData((prev) => ({ ...prev, gpsTracks: list }));
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'gps_tracks')
        )
      );
    } else if (sessionUserType === 'employee') {
      const gpsBuckets: Record<string, GpsTrackPoint[]> = {};
      const syncGps = () => {
        const merged = new Map<string, GpsTrackPoint>();
        Object.values(gpsBuckets).forEach((arr) =>
          arr.forEach((p) => merged.set(p.id, p))
        );
        const sorted = Array.from(merged.values()).sort((a, b) =>
          a.timestamp.localeCompare(b.timestamp)
        );
        setData((prev) => ({ ...prev, gpsTracks: sorted }));
      };
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'gps_tracks'),
            where('employee_id', '==', sessionUserId),
            limit(200)
          ),
          (snap) => {
            gpsBuckets.self = snap.docs.map((d) => d.data() as GpsTrackPoint);
            syncGps();
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'gps_tracks')
        )
      );
      if (isManagerRole) {
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'gps_tracks'),
              where('manager_id', '==', sessionUserId),
              limit(300)
            ),
            (snap) => {
              gpsBuckets.team = snap.docs.map((d) => d.data() as GpsTrackPoint);
              syncGps();
            },
            (error) =>
              handleFirestoreError(error, OperationType.LIST, 'gps_tracks')
          )
        );
      }
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUid, sessionUserType, sessionUserId, sessionRole]);

  const currentAdmin =
    session?.userType === 'admin'
      ? data.adminUsers.find((a) => a.id === session.userId) || null
      : null;

  const currentUser =
    session?.userType === 'employee'
      ? data.employees.find((e) => e.id_karyawan === session.userId) || null
      : null;

  const activeRole = session ? session.role : null;

  // Jika akun yang sedang login dinonaktifkan atau dihapus di database, akhiri sesi otomatis
  useEffect(() => {
    if (!session) return;
    if (session.userType === 'admin') {
      if (
        data.adminUsers.length > 0 &&
        (!currentAdmin || currentAdmin.status_akun === 'Nonaktif')
      ) {
        setSession(null);
      }
    } else if (
      data.employees.length > 0 &&
      (!currentUser || currentUser.status_akun === 'Nonaktif')
    ) {
      setSession(null);
    }
  }, [
    session,
    currentAdmin,
    currentUser,
    data.adminUsers.length,
    data.employees.length,
  ]);

  // Hitung apakah user sedang aktif hadir (Check-In tanpa Check-Out atau hadir pada Event Aktif hari ini)
  const todayKey = getTodayDateKey();
  const regularToday = currentUser
    ? data.regularAttendances.find(
        (r) => r.employee_id === currentUser.id_karyawan && r.tanggal === todayKey
      )
    : undefined;

  const hasCheckedOutToday = Boolean(regularToday?.check_out_time);

  const activeRegularToday =
    regularToday &&
    Boolean(regularToday.check_in_time) &&
    !regularToday.check_out_time
      ? regularToday
      : undefined;

  const activeEventAttendanceToday = currentUser
    ? data.eventAttendances.find((ea) => {
        if (
          ea.employee_id !== currentUser.id_karyawan ||
          ea.tanggal !== todayKey
        ) {
          return false;
        }
        const ev = data.events.find((e) => e.id === ea.event_id);
        return ev?.status_event === 'Aktif';
      })
    : undefined;

  const activeEventAfterCheckOut = Boolean(
    activeEventAttendanceToday &&
      (!regularToday?.check_out_iso ||
        activeEventAttendanceToday.check_in_iso > regularToday.check_out_iso)
  );

  const activeEventObj =
    activeEventAttendanceToday && activeEventAfterCheckOut
      ? data.events.find((e) => e.id === activeEventAttendanceToday.event_id)
      : undefined;

  const activeTrackingContext: AttendanceContextValue['activeTrackingContext'] =
    activeEventObj
      ? {
          source: 'event',
          eventId: activeEventObj.id,
          label: `Event: ${activeEventObj.nama_event}`,
        }
      : activeRegularToday
        ? {
            source: 'attendance',
            label: `Absensi Reguler (${activeRegularToday.check_in_location_name || 'Kantor'})`,
          }
        : null;

  const isTrackingEligible = Boolean(
    currentUser?.base_role !== 'gps_admin' &&
      currentUser?.is_gps_tracked &&
      activeTrackingContext
  );

  const employeeScheduleEvaluation: EmployeeTrackingScheduleEvaluation | null =
    currentUser &&
    currentUser.base_role !== 'gps_admin' &&
    currentUser.is_gps_tracked
      ? evaluateEmployeeTrackingSchedule(
          currentUser.id_karyawan,
          data.trackingGroups,
          activeTrackingContext
            ? {
                source: activeTrackingContext.source,
                eventId: activeTrackingContext.eventId,
              }
            : null,
          new Date()
        )
      : null;

  const ensureGoogleAuthUser = async (): Promise<{
    user: User | null;
    errorMessage?: string;
  }> => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      return { user: auth.currentUser };
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        return {
          user: null,
          errorMessage: 'Akun Google Anda harus memiliki email terverifikasi.',
        };
      }
      return { user: cred.user };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed') || msg.includes('cancelled')) {
        return {
          user: null,
          errorMessage:
            'Verifikasi akun Google dibatalkan. Silakan selesaikan verifikasi Google untuk melanjutkan.',
        };
      }
      return {
        user: null,
        errorMessage: 'Gagal memverifikasi sesi Google. Silakan coba lagi.',
      };
    }
  };

  const syncLoginBindingsForAdmin = async (
    adm: AdminUser,
    plainPassword: string,
    existingSalt?: string,
    existingPassHash?: string,
    existingClaimedUid?: string
  ): Promise<void> => {
    const keys = Array.from(
      new Set([
        adm.id.trim().toLowerCase(),
        adm.username.trim().toLowerCase(),
        adm.email.trim().toLowerCase(),
      ])
    ).filter(Boolean);

    let salt = existingSalt || '';
    let passHash = existingPassHash || '';
    const claimedUid = existingClaimedUid ?? adm.uid ?? '';

    if (plainPassword.trim().length >= 6) {
      salt = generateSaltHex();
      passHash = await hashCredentialPassword(plainPassword.trim(), salt);
    } else if (!salt || !passHash) {
      const existingKey = await sha256Hex(adm.id.trim().toLowerCase());
      const existingSnap = await getDoc(doc(db, 'login_bindings', existingKey));
      if (existingSnap.exists()) {
        const d = existingSnap.data() as { salt?: string; passHash?: string };
        salt = d.salt || '';
        passHash = d.passHash || '';
      }
    }

    if (!salt || !passHash) return;

    const batch = writeBatch(db);
    for (const rawId of keys) {
      const lookupKey = await sha256Hex(rawId);
      batch.set(doc(db, 'login_bindings', lookupKey), {
        lookupKey,
        userType: 'admin',
        targetId: adm.id,
        salt,
        passHash,
        claimedUid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  };

  const login: AttendanceContextValue['login'] = async (
    identifier,
    password
  ) => {
    const cleanId = identifier.trim().toLowerCase();
    if (!cleanId || !password) {
      return {
        ok: false,
        message: 'Masukkan Email, Username, atau ID beserta Password.',
      };
    }

    const authCheck = await ensureGoogleAuthUser();
    if (!authCheck.user) {
      return {
        ok: false,
        message:
          authCheck.errorMessage ||
          'Verifikasi sesi Google diperlukan untuk masuk.',
      };
    }
    const fbUser = authCheck.user;

    try {
      const lookupKey = await sha256Hex(cleanId);
      const bindingSnap = await getDoc(doc(db, 'login_bindings', lookupKey));
      if (!bindingSnap.exists()) {
        return {
          ok: false,
          message: 'Email, Username, atau ID Karyawan tidak ditemukan.',
        };
      }

      const binding = bindingSnap.data() as {
        lookupKey: string;
        userType: 'admin' | 'employee';
        targetId: string;
        salt: string;
        passHash: string;
        claimedUid: string;
      };

      const computedHash = await hashCredentialPassword(
        password,
        binding.salt
      );
      if (computedHash !== binding.passHash) {
        return {
          ok: false,
          message: 'Password yang Anda masukkan tidak sesuai.',
        };
      }

      if (binding.userType === 'admin') {
        let admSnap;
        try {
          admSnap = await getDoc(doc(db, 'admin_users', binding.targetId));
        } catch (admErr) {
          const msg = admErr instanceof Error ? admErr.message.toLowerCase() : '';
          if (msg.includes('permission') || msg.includes('insufficient')) {
            await signOut(auth).catch(() => {});
            return {
              ok: false,
              message:
                'Akun Google yang dipilih tidak sesuai dengan email Admin terdaftar. Klik "Masuk" lagi untuk memilih akun Google Admin yang benar.',
            };
          }
          throw admErr;
        }
        if (!admSnap.exists()) {
          return {
            ok: false,
            message: 'Email, Username, atau ID Karyawan tidak ditemukan.',
          };
        }
        const foundAdmin = admSnap.data() as AdminUser;
        if (foundAdmin.status_akun === 'Nonaktif') {
          return {
            ok: false,
            message: 'Akun Admin ini berstatus Nonaktif.',
          };
        }

        const adminRole: RoleType =
          foundAdmin.role === 'gps_admin' ? 'gps_admin' : 'admin';
        const fbEmailLower = (fbUser.email || '').toLowerCase();

        // Ensure Firebase admin grant (Master Admin only) & user_links exist
        const batch = writeBatch(db);
        if (adminRole === 'admin') {
          const grantRef = doc(db, 'admins', fbUser.uid);
          const grantSnap = await getDoc(grantRef);
          if (!grantSnap.exists()) {
            if (
              fbEmailLower !== foundAdmin.email.toLowerCase() &&
              fbEmailLower !== 'rochmadi.sap@gmail.com'
            ) {
              await signOut(auth).catch(() => {});
              return {
                ok: false,
                message: `Untuk login Admin pada perangkat ini, klik "Masuk" kembali lalu pilih akun Google dengan email ${foundAdmin.email}.`,
              };
            }
            batch.set(grantRef, {
              uid: fbUser.uid,
              email: fbEmailLower,
              adminId: foundAdmin.id,
              role: 'admin',
              createdAt: serverTimestamp(),
            });
          }
        } else if (
          foundAdmin.uid &&
          foundAdmin.uid !== fbUser.uid &&
          fbEmailLower !== foundAdmin.email.toLowerCase() &&
          fbEmailLower !== 'rochmadi.sap@gmail.com'
        ) {
          await signOut(auth).catch(() => {});
          return {
            ok: false,
            message: `Akun Admin GPS ini tertaut dengan email ${foundAdmin.email}. Klik "Masuk" kembali dan pilih akun Google yang sesuai.`,
          };
        }

        if (
          fbEmailLower === foundAdmin.email.toLowerCase() &&
          !foundAdmin.uid
        ) {
          batch.update(doc(db, 'admin_users', foundAdmin.id), {
            uid: fbUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'user_links', fbUser.uid), {
          uid: fbUser.uid,
          userType: 'admin',
          userId: foundAdmin.id,
          role: adminRole,
          statusAkun: 'Aktif',
          updatedAt: serverTimestamp(),
        });
        if (!binding.claimedUid) {
          batch.update(doc(db, 'login_bindings', lookupKey), {
            claimedUid: fbUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();

        setSystemInitialized(true);
        setSession({
          userType: 'admin',
          userId: foundAdmin.id,
          role: adminRole,
        });
        showToast(`Selamat datang, ${foundAdmin.nama}`, 'success');
        return { ok: true, message: 'Login Admin berhasil.' };
      }

      // Employee login
      let empSnap;
      try {
        empSnap = await getDoc(doc(db, 'employees', binding.targetId));
      } catch (empErr) {
        const msg = empErr instanceof Error ? empErr.message.toLowerCase() : '';
        if (msg.includes('permission') || msg.includes('insufficient')) {
          return {
            ok: false,
            message:
              'Akun Anda tidak aktif atau tidak memiliki izin akses. Hubungi Master Admin / HR.',
          };
        }
        throw empErr;
      }
      if (!empSnap.exists()) {
        return {
          ok: false,
          message: 'Email, Username, atau ID Karyawan tidak ditemukan.',
        };
      }
      const foundEmp = empSnap.data() as Employee & { uid?: string };
      if (foundEmp.status_akun === 'Nonaktif') {
        return {
          ok: false,
          message:
            'Akun Anda berstatus Nonaktif. Hubungi Super Admin / HR untuk aktivasi kembali.',
        };
      }

      if (foundEmp.uid && foundEmp.uid !== fbUser.uid) {
        try {
          await getDoc(doc(db, 'employees_private', foundEmp.id_karyawan));
        } catch {
          await signOut(auth).catch(() => {});
          return {
            ok: false,
            message:
              'Akun karyawan ini tertaut dengan akun Google yang berbeda. Klik "Masuk" lagi dan pilih akun Google yang sesuai dengan email terdaftar Anda.',
          };
        }
      }

      const batch = writeBatch(db);
      if (!foundEmp.uid) {
        batch.update(doc(db, 'employees', foundEmp.id_karyawan), {
          uid: fbUser.uid,
          updatedAt: serverTimestamp(),
        });
        try {
          const privSnap = await getDoc(
            doc(db, 'employees_private', foundEmp.id_karyawan)
          );
          if (privSnap.exists() && !privSnap.data()?.uid) {
            batch.update(doc(db, 'employees_private', foundEmp.id_karyawan), {
              uid: fbUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // employees_private rule also allows active callerEmployeeId() read
        }
      }
      if (!binding.claimedUid) {
        batch.update(doc(db, 'login_bindings', lookupKey), {
          claimedUid: fbUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(
        doc(db, 'user_links', fbUser.uid),
        stripUndefined({
          uid: fbUser.uid,
          userType: 'employee',
          userId: foundEmp.id_karyawan,
          role: foundEmp.base_role,
          isAdminEvent: Boolean(foundEmp.is_admin_event),
          managerId: foundEmp.manager_id || '',
          statusAkun: 'Aktif',
          updatedAt: serverTimestamp(),
        })
      );
      await batch.commit();

      setSystemInitialized(true);
      setSession({
        userType: 'employee',
        userId: foundEmp.id_karyawan,
        role: foundEmp.base_role,
      });
      showToast(`Selamat datang, ${foundEmp.nama}`, 'success');
      return { ok: true, message: 'Login berhasil.' };
    } catch (error) {
      console.error('Login error:', error);
      return {
        ok: false,
        message:
          'Gagal memverifikasi akun. Pastikan akun Google Anda sesuai atau hubungi Master Admin.',
      };
    }
  };

  const loginWithGoogle: AttendanceContextValue['loginWithGoogle'] =
    async () => {
      const authCheck = await ensureGoogleAuthUser();
      if (!authCheck.user) {
        return {
          ok: false,
          message:
            authCheck.errorMessage || 'Gagal masuk dengan akun Google.',
        };
      }
      const fbUser = authCheck.user;
      const fbEmail = (fbUser.email || '').trim().toLowerCase();
      if (!fbEmail) {
        return {
          ok: false,
          message: 'Akun Google tidak memiliki alamat email yang valid.',
        };
      }

      try {
        // 1. Check admin_users by verified Google email
        const admQuery = query(
          collection(db, 'admin_users'),
          where('email', '==', fbEmail),
          limit(1)
        );
        const admSnap = await getDocs(admQuery);
        if (!admSnap.empty) {
          const foundAdmin = admSnap.docs[0].data() as AdminUser;
          if (foundAdmin.status_akun === 'Nonaktif') {
            return {
              ok: false,
              message: 'Akun Admin ini berstatus Nonaktif.',
            };
          }
          const adminRole: RoleType =
            foundAdmin.role === 'gps_admin' ? 'gps_admin' : 'admin';

          const batch = writeBatch(db);
          if (adminRole === 'admin') {
            const grantSnap = await getDoc(doc(db, 'admins', fbUser.uid));
            if (!grantSnap.exists()) {
              batch.set(doc(db, 'admins', fbUser.uid), {
                uid: fbUser.uid,
                email: fbEmail,
                adminId: foundAdmin.id,
                role: 'admin',
                createdAt: serverTimestamp(),
              });
            }
          }
          if (!foundAdmin.uid) {
            batch.update(doc(db, 'admin_users', foundAdmin.id), {
              uid: fbUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
          batch.set(doc(db, 'user_links', fbUser.uid), {
            uid: fbUser.uid,
            userType: 'admin',
            userId: foundAdmin.id,
            role: adminRole,
            statusAkun: 'Aktif',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();

          setSystemInitialized(true);
          setSession({
            userType: 'admin',
            userId: foundAdmin.id,
            role: adminRole,
          });
          showToast(`Selamat datang, ${foundAdmin.nama}`, 'success');
          return { ok: true, message: 'Login Google Admin berhasil.' };
        }

        // 2. Check employees_private by verified Google email
        const privQuery = query(
          collection(db, 'employees_private'),
          where('email', '==', fbEmail),
          limit(1)
        );
        const privSnap = await getDocs(privQuery);
        if (!privSnap.empty) {
          const priv = privSnap.docs[0].data() as { id_karyawan: string };
          const empSnap = await getDoc(doc(db, 'employees', priv.id_karyawan));
          if (empSnap.exists()) {
            const foundEmp = empSnap.data() as Employee & { uid?: string };
            if (foundEmp.status_akun === 'Nonaktif') {
              return {
                ok: false,
                message:
                  'Akun Anda berstatus Nonaktif. Hubungi Super Admin / HR untuk aktivasi kembali.',
              };
            }
            const batch = writeBatch(db);
            if (!foundEmp.uid) {
              batch.update(doc(db, 'employees', foundEmp.id_karyawan), {
                uid: fbUser.uid,
                updatedAt: serverTimestamp(),
              });
            }
            batch.update(doc(db, 'employees_private', foundEmp.id_karyawan), {
              uid: fbUser.uid,
              updatedAt: serverTimestamp(),
            });
            batch.set(
              doc(db, 'user_links', fbUser.uid),
              stripUndefined({
                uid: fbUser.uid,
                userType: 'employee',
                userId: foundEmp.id_karyawan,
                role: foundEmp.base_role,
                isAdminEvent: Boolean(foundEmp.is_admin_event),
                managerId: foundEmp.manager_id || '',
                statusAkun: 'Aktif',
                updatedAt: serverTimestamp(),
              })
            );
            await batch.commit();

            setSystemInitialized(true);
            setSession({
              userType: 'employee',
              userId: foundEmp.id_karyawan,
              role: foundEmp.base_role,
            });
            showToast(`Selamat datang, ${foundEmp.nama}`, 'success');
            return { ok: true, message: 'Login Google berhasil.' };
          }
        }

        return {
          ok: false,
          message: `Akun Google (${fbEmail}) belum terdaftar pada perusahaan. Silakan masuk menggunakan Email/Username/ID & Password Anda.`,
        };
      } catch (error) {
        console.error('Google login error:', error);
        return {
          ok: false,
          message: 'Gagal memeriksa akun Google di database.',
        };
      }
    };

  const logout = () => {
    stopAllGpsTracking();
    lastValidSentRef.current = null;
    setLastGpsDistanceDeltaM(null);
    setLastGpsError(null);
    setGpsMotionState('moving');
    setSession(null);
    setPhotoPreview(null);
    setData(createEmptyStoreData());
    void signOut(auth).catch(() => {
      // Ignore signOut cleanup errors
    });
    showToast('Anda telah keluar dari sesi.', 'info');
  };

  const setActiveRole = (role: RoleType) => {
    if (!currentUser || currentUser.base_role === 'gps_admin') return;
    if (
      role === currentUser.base_role ||
      (role === 'admin_event' && currentUser.is_admin_event)
    ) {
      const nextSession: AuthSession = {
        userType: 'employee',
        userId: currentUser.id_karyawan,
        role,
      };
      if (firebaseUser) {
        void updateDoc(doc(db, 'user_links', firebaseUser.uid), {
          role,
          updatedAt: serverTimestamp(),
        })
          .then(() => {
            setSession(nextSession);
          })
          .catch((error) =>
            handleFirestoreError(
              error,
              OperationType.UPDATE,
              `user_links/${firebaseUser.uid}`
            )
          );
      } else {
        setSession(nextSession);
      }
    }
  };

  const seedMasterDataIdempotent = useCallback(
    async (options?: {
      includeTrackingGroup?: boolean;
    }): Promise<{
      addedShifts: number;
      addedLevels: number;
      addedLocations: number;
      addedGroups: number;
      skippedTotal: number;
    }> => {
      const includeTrackingGroup = Boolean(options?.includeTrackingGroup);

      const [shiftsSnap, levelsSnap, locationsSnap, groupsSnap] =
        await Promise.all([
          getDocs(collection(db, 'shifts')),
          getDocs(collection(db, 'levels')),
          getDocs(collection(db, 'locations')),
          includeTrackingGroup
            ? getDocs(collection(db, 'tracking_groups'))
            : Promise.resolve(null),
        ]);

      const existingShifts = shiftsSnap.docs.map(
        (d) => d.data() as ShiftDefinition
      );
      const existingLevels = levelsSnap.docs.map(
        (d) => d.data() as EmployeeLevel
      );
      const existingLocations = locationsSnap.docs.map(
        (d) => d.data() as LocationPoint
      );
      const existingGroups = groupsSnap
        ? groupsSnap.docs.map((d) => d.data() as TrackingGroup)
        : [];

      const existingShiftIds = new Set(existingShifts.map((s) => s.id));
      const existingShiftNames = new Set(
        existingShifts.map((s) => s.nama_shift.trim().toLowerCase())
      );
      const existingLevelIds = new Set(existingLevels.map((l) => l.id));
      const existingLevelNames = new Set(
        existingLevels.map((l) => l.nama_level.trim().toLowerCase())
      );
      const existingLocIds = new Set(existingLocations.map((l) => l.id));
      const existingLocNames = new Set(
        existingLocations.map((l) => l.nama_lokasi.trim().toLowerCase())
      );
      const existingGroupIds = new Set(existingGroups.map((g) => g.id));
      const existingGroupNames = new Set(
        existingGroups.map((g) => g.nama_group.trim().toLowerCase())
      );

      const ops: Array<(batch: WriteBatch) => void> = [];
      const newShifts: ShiftDefinition[] = [];
      const newLevels: EmployeeLevel[] = [];
      const newLocations: LocationPoint[] = [];
      const newGroups: TrackingGroup[] = [];
      let skippedTotal = 0;

      BOOTSTRAP_SHIFTS.forEach((sh) => {
        if (
          existingShiftIds.has(sh.id) ||
          existingShiftNames.has(sh.nama_shift.trim().toLowerCase())
        ) {
          skippedTotal += 1;
          return;
        }
        const normalizedShift: ShiftDefinition = {
          ...sh,
          lintas_hari: isShiftCrossDay(sh.jam_masuk, sh.jam_keluar),
        };
        newShifts.push(normalizedShift);
        ops.push((b) =>
          b.set(
            doc(db, 'shifts', normalizedShift.id),
            stripUndefined({
              ...normalizedShift,
              updatedAt: serverTimestamp(),
            })
          )
        );
      });

      BOOTSTRAP_LEVELS.forEach((lvl) => {
        if (
          existingLevelIds.has(lvl.id) ||
          existingLevelNames.has(lvl.nama_level.trim().toLowerCase())
        ) {
          skippedTotal += 1;
          return;
        }
        newLevels.push(lvl);
        ops.push((b) =>
          b.set(doc(db, 'levels', lvl.id), {
            ...lvl,
            updatedAt: serverTimestamp(),
          })
        );
      });

      BOOTSTRAP_LOCATIONS.forEach((loc) => {
        if (
          existingLocIds.has(loc.id) ||
          existingLocNames.has(loc.nama_lokasi.trim().toLowerCase())
        ) {
          skippedTotal += 1;
          return;
        }
        newLocations.push(loc);
        ops.push((b) =>
          b.set(doc(db, 'locations', loc.id), {
            ...loc,
            updatedAt: serverTimestamp(),
          })
        );
      });

      if (includeTrackingGroup) {
        BOOTSTRAP_TRACKING_GROUPS.forEach((grp) => {
          if (
            existingGroupIds.has(grp.id) ||
            existingGroupNames.has(grp.nama_group.trim().toLowerCase())
          ) {
            skippedTotal += 1;
            return;
          }
          newGroups.push(grp);
          ops.push((b) =>
            b.set(
              doc(db, 'tracking_groups', grp.id),
              stripUndefined({
                ...grp,
                updatedAt: serverTimestamp(),
              })
            )
          );
        });
      }

      if (ops.length > 0) {
        await commitOperationsInBatches(ops);
        setData((prev) => ({
          ...prev,
          shifts:
            newShifts.length > 0
              ? [...prev.shifts, ...newShifts]
              : prev.shifts,
          levels:
            newLevels.length > 0
              ? [...prev.levels, ...newLevels]
              : prev.levels,
          locations:
            newLocations.length > 0
              ? [...prev.locations, ...newLocations]
              : prev.locations,
          trackingGroups:
            newGroups.length > 0
              ? [...prev.trackingGroups, ...newGroups]
              : prev.trackingGroups,
        }));
      }

      return {
        addedShifts: newShifts.length,
        addedLevels: newLevels.length,
        addedLocations: newLocations.length,
        addedGroups: newGroups.length,
        skippedTotal,
      };
    },
    []
  );

  const initializeMasterAdmin: AttendanceContextValue['initializeMasterAdmin'] =
    async ({
      nama,
      username,
      email,
      jabatan,
      password,
      includeInitialMasterData = true,
    }) => {
      const cleanNama = nama.trim();
      const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, '');
      const cleanEmail = email.trim().toLowerCase();
      const cleanPassword = password.trim();
      if (!cleanNama || !cleanUsername || !cleanEmail || !cleanPassword) {
        return {
          ok: false,
          message: 'Nama, username, email, dan password wajib diisi.',
        };
      }
      if (cleanPassword.length < 6) {
        return {
          ok: false,
          message: 'Password minimal harus terdiri dari 6 karakter.',
        };
      }

      // Check server status BEFORE creating anything to prevent overwriting existing setup
      const alreadyInitialized = await checkSystemStatusFromServer();
      if (alreadyInitialized) {
        return {
          ok: false,
          message:
            'Akun Master Admin sudah terdaftar. Silakan login menggunakan akun yang tersedia.',
        };
      }

      const authCheck = await ensureGoogleAuthUser();
      if (!authCheck.user) {
        return {
          ok: false,
          message:
            authCheck.errorMessage ||
            'Verifikasi akun Google diperlukan untuk mengaktifkan database perusahaan.',
        };
      }
      const fbUser = authCheck.user;

      // Re-verify from server right before batch commit
      try {
        const doubleCheckSnap = await getDocFromServer(
          doc(db, 'system', 'status')
        );
        if (
          doubleCheckSnap.exists() &&
          doubleCheckSnap.data()?.initialized === true
        ) {
          setSystemInitialized(true);
          return {
            ok: false,
            message:
              'Akun Master Admin sudah terdaftar. Silakan login menggunakan akun yang tersedia.',
          };
        }
      } catch {
        // Proceed if server status doc does not exist yet
      }

      const firstAdmin: AdminUser = {
        id: DEFAULT_MASTER_ADMIN_ID,
        uid: fbUser.uid,
        username: cleanUsername,
        nama: cleanNama,
        jabatan: jabatan?.trim() || 'Master Admin / HR',
        email: cleanEmail,
        password: '',
        status_akun: 'Aktif',
        role: 'admin',
        monitored_group_ids: [],
      };

      const salt = generateSaltHex();
      const passHash = await hashCredentialPassword(cleanPassword, salt);
      const lookupIds = Array.from(
        new Set(['adm-001', cleanUsername, cleanEmail])
      ).filter(Boolean);

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'system', 'status'), {
          initialized: true,
          adminCount: 1,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'system', 'config'), {
          ...DEFAULT_GPS_ADAPTIVE_CONFIG,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'admins', fbUser.uid), {
          uid: fbUser.uid,
          email: (fbUser.email || cleanEmail).toLowerCase(),
          adminId: firstAdmin.id,
          role: 'admin',
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'admin_users', firstAdmin.id), {
          id: firstAdmin.id,
          uid: fbUser.uid,
          username: firstAdmin.username,
          nama: firstAdmin.nama,
          jabatan: firstAdmin.jabatan,
          email: firstAdmin.email,
          status_akun: firstAdmin.status_akun,
          role: firstAdmin.role,
          monitored_group_ids: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'user_links', fbUser.uid), {
          uid: fbUser.uid,
          userType: 'admin',
          userId: firstAdmin.id,
          role: 'admin',
          statusAkun: 'Aktif',
          updatedAt: serverTimestamp(),
        });
        for (const rawKey of lookupIds) {
          const lookupKey = await sha256Hex(rawKey);
          batch.set(doc(db, 'login_bindings', lookupKey), {
            lookupKey,
            userType: 'admin',
            targetId: firstAdmin.id,
            salt,
            passHash,
            claimedUid: fbUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();

        setData((prev) => ({ ...prev, adminUsers: [firstAdmin] }));
        setSystemInitialized(true);
        setSession({
          userType: 'admin',
          userId: firstAdmin.id,
          role: 'admin',
        });

        if (includeInitialMasterData) {
          await seedMasterDataIdempotent({ includeTrackingGroup: true });
        }

        showToast(
          `Akun Master Admin "${firstAdmin.nama}" berhasil dibuat. Lengkapi data master untuk mulai operasional.`,
          'success'
        );
        return { ok: true, message: 'Aktivasi Master Admin berhasil.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'system/status');
      }
    };

  const bootstrapDefaultSystem: AttendanceContextValue['bootstrapDefaultSystem'] =
    async () => {
      const alreadyInitialized = await checkSystemStatusFromServer();
      if (alreadyInitialized) {
        return {
          ok: false,
          message:
            'Akun Master Admin sudah terdaftar di database. Silakan masuk melalui halaman Login.',
        };
      }

      const authCheck = await ensureGoogleAuthUser();
      if (!authCheck.user) {
        return {
          ok: false,
          message:
            authCheck.errorMessage ||
            'Verifikasi akun Google diperlukan untuk menjalankan bootstrap sistem.',
        };
      }
      const fbUser = authCheck.user;
      const bootEmail = (fbUser.email || DEFAULT_MASTER_ADMIN_EMAIL).toLowerCase();

      return initializeMasterAdmin({
        nama: DEFAULT_MASTER_ADMIN_NAME,
        username: DEFAULT_MASTER_ADMIN_USERNAME,
        email: bootEmail,
        jabatan: DEFAULT_MASTER_ADMIN_TITLE,
        password: DEFAULT_MASTER_ADMIN_PASSWORD,
        includeInitialMasterData: true,
      });
    };

  const seedSpecialMasterData: AttendanceContextValue['seedSpecialMasterData'] =
    async () => {
      if (currentAdmin?.role !== 'admin') {
        showToast(
          'Hanya Master Admin yang berhak mengisi data master awal.',
          'error'
        );
        return { ok: false, message: 'Akses ditolak.' };
      }
      try {
        const res = await seedMasterDataIdempotent({
          includeTrackingGroup: false,
        });
        const totalAdded =
          res.addedShifts + res.addedLevels + res.addedLocations;
        const msg =
          totalAdded > 0
            ? `Data master awal berhasil diisi: ${res.addedShifts} Shift, ${res.addedLevels} Level, ${res.addedLocations} Lokasi (${res.skippedTotal} sudah ada & dilewati).`
            : 'Seluruh data master awal (3 Shift, 2 Level, 1 Lokasi Kantor Utama) sudah tersedia — tidak ada duplikasi dibuat.';
        showToast(msg, totalAdded > 0 ? 'success' : 'info');
        return { ok: true, message: msg };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'shifts');
      }
    };

  const ensureBootstrapAdminAndMasterData: AttendanceContextValue['ensureBootstrapAdminAndMasterData'] =
    async () => {
      if (currentAdmin?.role !== 'admin') {
        showToast(
          'Hanya Master Admin yang berhak menjalankan bootstrap sistem.',
          'error'
        );
        return { ok: false, message: 'Akses ditolak.' };
      }
      try {
        const admSnap = await getDocs(collection(db, 'admin_users'));
        const existingAdmins = admSnap.docs.map((d) => d.data() as AdminUser);
        const hasDefaultUsername = existingAdmins.some(
          (a) =>
            a.username.trim().toLowerCase() === DEFAULT_MASTER_ADMIN_USERNAME
        );

        let adminCreated = false;
        if (!hasDefaultUsername) {
          const targetId = existingAdmins.some(
            (a) => a.id === DEFAULT_MASTER_ADMIN_ID
          )
            ? 'ADM-ADMIN-BOOT'
            : DEFAULT_MASTER_ADMIN_ID;
          const bootEmail = (
            auth.currentUser?.email || DEFAULT_MASTER_ADMIN_EMAIL
          ).toLowerCase();
          const bootAdmin: AdminUser = {
            id: targetId,
            username: DEFAULT_MASTER_ADMIN_USERNAME,
            nama: DEFAULT_MASTER_ADMIN_NAME,
            jabatan: DEFAULT_MASTER_ADMIN_TITLE,
            email: bootEmail,
            password: '',
            status_akun: 'Aktif',
            role: 'admin',
            monitored_group_ids: [],
          };
          await setDoc(doc(db, 'admin_users', bootAdmin.id), {
            id: bootAdmin.id,
            username: bootAdmin.username,
            nama: bootAdmin.nama,
            jabatan: bootAdmin.jabatan,
            email: bootAdmin.email,
            status_akun: bootAdmin.status_akun,
            role: bootAdmin.role,
            monitored_group_ids: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await syncLoginBindingsForAdmin(
            bootAdmin,
            DEFAULT_MASTER_ADMIN_PASSWORD
          );
          setData((prev) => ({
            ...prev,
            adminUsers: prev.adminUsers.some((a) => a.id === bootAdmin.id)
              ? prev.adminUsers
              : [...prev.adminUsers, bootAdmin],
          }));
          adminCreated = true;
        }

        const statusSnap = await getDoc(doc(db, 'system', 'status'));
        if (!statusSnap.exists()) {
          await setDoc(doc(db, 'system', 'status'), {
            initialized: true,
            adminCount: Math.max(
              1,
              existingAdmins.length + (adminCreated ? 1 : 0)
            ),
            updatedAt: serverTimestamp(),
          });
        }

        const res = await seedMasterDataIdempotent({
          includeTrackingGroup: true,
        });
        const totalMasterAdded =
          res.addedShifts +
          res.addedLevels +
          res.addedLocations +
          res.addedGroups;

        const parts: string[] = [];
        if (adminCreated) {
          parts.push('akun admin (admin/admin@123) dibuat');
        } else {
          parts.push('akun admin sudah tersedia (dipertahankan)');
        }
        if (totalMasterAdded > 0) {
          parts.push(
            `ditambahkan ${res.addedShifts} Shift, ${res.addedLevels} Level, ${res.addedLocations} Lokasi, ${res.addedGroups} Group GPS`
          );
        } else {
          parts.push('seluruh data master dasar sudah lengkap');
        }
        const msg = `Bootstrap awal terverifikasi: ${parts.join(' · ')}.`;
        showToast(msg, adminCreated || totalMasterAdded > 0 ? 'success' : 'info');
        return { ok: true, message: msg };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'admin_users');
      }
    };

  const resetDefaultAdminPassword: AttendanceContextValue['resetDefaultAdminPassword'] =
    async () => {
      if (currentAdmin?.role !== 'admin') {
        showToast(
          'Hanya Master Admin yang berhak mereset password admin awal.',
          'error'
        );
        return { ok: false, message: 'Akses ditolak.' };
      }
      try {
        const admSnap = await getDocs(collection(db, 'admin_users'));
        const existingAdmins = admSnap.docs.map((d) => d.data() as AdminUser);
        const target =
          existingAdmins.find(
            (a) =>
              a.username.trim().toLowerCase() === DEFAULT_MASTER_ADMIN_USERNAME
          ) ||
          existingAdmins.find((a) => a.id === DEFAULT_MASTER_ADMIN_ID) ||
          null;

        if (!target) {
          const bootEmail = (
            auth.currentUser?.email || DEFAULT_MASTER_ADMIN_EMAIL
          ).toLowerCase();
          const bootAdmin: AdminUser = {
            id: DEFAULT_MASTER_ADMIN_ID,
            username: DEFAULT_MASTER_ADMIN_USERNAME,
            nama: DEFAULT_MASTER_ADMIN_NAME,
            jabatan: DEFAULT_MASTER_ADMIN_TITLE,
            email: bootEmail,
            password: '',
            status_akun: 'Aktif',
            role: 'admin',
            monitored_group_ids: [],
          };
          await setDoc(doc(db, 'admin_users', bootAdmin.id), {
            id: bootAdmin.id,
            username: bootAdmin.username,
            nama: bootAdmin.nama,
            jabatan: bootAdmin.jabatan,
            email: bootAdmin.email,
            status_akun: bootAdmin.status_akun,
            role: bootAdmin.role,
            monitored_group_ids: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await syncLoginBindingsForAdmin(
            bootAdmin,
            DEFAULT_MASTER_ADMIN_PASSWORD
          );
          setData((prev) => ({
            ...prev,
            adminUsers: [...prev.adminUsers, bootAdmin],
          }));
          const msg =
            'Akun admin default dibuat dengan password awal. Segera ubah password sebelum masuk ke produksi.';
          showToast(msg, 'info');
          return { ok: true, message: msg };
        }

        await syncLoginBindingsForAdmin(target, DEFAULT_MASTER_ADMIN_PASSWORD);
        const msg = `Password akun "@${target.username}" direset ke default bootstrap. Segera ubah password setelah selesai pengujian.`;
        showToast(msg, 'info');
        return { ok: true, message: msg };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'login_bindings');
      }
    };

  const clearCompanyData: AttendanceContextValue['clearCompanyData'] = (
    mode
  ) => {
    if (currentAdmin?.role !== 'admin') {
      showToast(
        'Hanya Master Admin yang berhak melakukan pembersihan data sistem.',
        'error'
      );
      return { ok: false, message: 'Akses ditolak.' };
    }

    stopAllGpsTracking();
    lastValidSentRef.current = null;
    setLastGpsDistanceDeltaM(null);
    setLastGpsError(null);
    setGpsMotionState('moving');
    setPhotoPreview(null);

    if (mode === 'factory_reset') {
      const empty = createEmptyStoreData();
      setData(empty);
      setSession(null);
      setSystemInitialized(false);

      void (async () => {
        try {
          const colNames = [
            'regular_attendances',
            'event_attendances',
            'field_reports',
            'gps_tracks',
            'events',
            'tracking_groups',
            'schedules',
            'shifts',
            'locations',
            'levels',
            'employees',
            'employees_private',
            'login_bindings',
            'user_links',
            'admin_users',
          ];
          const ops: Array<(batch: WriteBatch) => void> = [];
          for (const colName of colNames) {
            const snap = await getDocs(collection(db, colName));
            snap.docs.forEach((d) => {
              ops.push((b) => b.delete(d.ref));
            });
          }
          await commitOperationsInBatches(ops);
          const adminGrants = await getDocs(collection(db, 'admins'));
          const finalBatch = writeBatch(db);
          adminGrants.docs.forEach((d) => finalBatch.delete(d.ref));
          finalBatch.delete(doc(db, 'system', 'status'));
          finalBatch.delete(doc(db, 'system', 'config'));
          await finalBatch.commit();
          await signOut(auth).catch(() => {});
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, 'system');
        }
      })();

      showToast('Seluruh data perusahaan telah direset bersih.', 'info');
      return { ok: true, message: 'Reset total sistem berhasil.' };
    }

    setData((prev) => ({
      ...prev,
      regularAttendances: [],
      eventAttendances: [],
      fieldReports: [],
      gpsTracks: [],
    }));
    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        for (const colName of [
          'regular_attendances',
          'event_attendances',
          'field_reports',
          'gps_tracks',
        ]) {
          const snap = await getDocs(collection(db, colName));
          snap.docs.forEach((d) => {
            ops.push((b) => b.delete(d.ref));
          });
        }
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          'regular_attendances'
        );
      }
    })();

    showToast(
      'Seluruh data transaksi absensi, event, laporan, dan jejak GPS berhasil dibersihkan.',
      'info'
    );
    return { ok: true, message: 'Data operasional berhasil dibersihkan.' };
  };

  const prepareAdminSessionForPreset = async (): Promise<{
    ok: boolean;
    fbUser?: User;
    preservedMasterAdmin?: AdminUser;
    message?: string;
  }> => {
    const authCheck = await ensureGoogleAuthUser();
    if (!authCheck.user) {
      return {
        ok: false,
        message:
          authCheck.errorMessage ||
          'Verifikasi akun Google diperlukan untuk memuat preset demo.',
      };
    }
    const fbUser = authCheck.user;
    const fbEmail = (fbUser.email || DEFAULT_MASTER_ADMIN_EMAIL).toLowerCase();

    const alreadyInit = await checkSystemStatusFromServer();
    if (!alreadyInit) {
      const bootAdmin: AdminUser = {
        id: DEFAULT_MASTER_ADMIN_ID,
        uid: fbUser.uid,
        username: DEFAULT_MASTER_ADMIN_USERNAME,
        nama: DEFAULT_MASTER_ADMIN_NAME,
        jabatan: DEFAULT_MASTER_ADMIN_TITLE,
        email: fbEmail,
        password: '',
        status_akun: 'Aktif',
        role: 'admin',
        monitored_group_ids: [],
      };
      const salt = generateSaltHex();
      const passHash = await hashCredentialPassword(
        DEFAULT_MASTER_ADMIN_PASSWORD,
        salt
      );
      const lookupIds = Array.from(
        new Set(['adm-001', DEFAULT_MASTER_ADMIN_USERNAME, fbEmail])
      ).filter(Boolean);

      const batch = writeBatch(db);
      batch.set(doc(db, 'system', 'status'), {
        initialized: true,
        adminCount: 1,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'system', 'config'), {
        ...DEFAULT_GPS_ADAPTIVE_CONFIG,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', fbUser.uid), {
        uid: fbUser.uid,
        email: fbEmail,
        adminId: bootAdmin.id,
        role: 'admin',
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admin_users', bootAdmin.id), {
        id: bootAdmin.id,
        uid: fbUser.uid,
        username: bootAdmin.username,
        nama: bootAdmin.nama,
        jabatan: bootAdmin.jabatan,
        email: bootAdmin.email,
        status_akun: bootAdmin.status_akun,
        role: bootAdmin.role,
        monitored_group_ids: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'user_links', fbUser.uid), {
        uid: fbUser.uid,
        userType: 'admin',
        userId: bootAdmin.id,
        role: 'admin',
        statusAkun: 'Aktif',
        updatedAt: serverTimestamp(),
      });
      for (const rawKey of lookupIds) {
        const lookupKey = await sha256Hex(rawKey);
        batch.set(doc(db, 'login_bindings', lookupKey), {
          lookupKey,
          userType: 'admin',
          targetId: bootAdmin.id,
          salt,
          passHash,
          claimedUid: fbUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setSystemInitialized(true);
      return { ok: true, fbUser, preservedMasterAdmin: bootAdmin };
    }

    // System already initialized: verify caller has Master Admin capability
    let hasAdminGrant = fbEmail === 'rochmadi.sap@gmail.com';
    if (!hasAdminGrant) {
      try {
        const grantSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        hasAdminGrant =
          grantSnap.exists() && grantSnap.data()?.role === 'admin';
      } catch {
        hasAdminGrant = false;
      }
    }
    if (!hasAdminGrant) {
      return {
        ok: false,
        message:
          'Hanya Master Admin yang berhak mengganti atau mereset paket sample data perusahaan.',
      };
    }

    const admSnap = await getDocs(collection(db, 'admin_users'));
    const existingAdmins = admSnap.docs.map((d) => d.data() as AdminUser);
    const preferred =
      (currentAdmin?.role === 'admin'
        ? existingAdmins.find((a) => a.id === currentAdmin.id)
        : undefined) ||
      existingAdmins.find((a) => a.role === 'admin') ||
      null;

    if (preferred) {
      return { ok: true, fbUser, preservedMasterAdmin: preferred };
    }

    const fallbackMaster: AdminUser = {
      id: DEFAULT_MASTER_ADMIN_ID,
      uid: fbUser.uid,
      username: DEFAULT_MASTER_ADMIN_USERNAME,
      nama: DEFAULT_MASTER_ADMIN_NAME,
      jabatan: DEFAULT_MASTER_ADMIN_TITLE,
      email: fbEmail,
      password: '',
      status_akun: 'Aktif',
      role: 'admin',
      monitored_group_ids: [],
    };
    await setDoc(doc(db, 'admin_users', fallbackMaster.id), {
      id: fallbackMaster.id,
      uid: fbUser.uid,
      username: fallbackMaster.username,
      nama: fallbackMaster.nama,
      jabatan: fallbackMaster.jabatan,
      email: fallbackMaster.email,
      status_akun: fallbackMaster.status_akun,
      role: fallbackMaster.role,
      monitored_group_ids: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await syncLoginBindingsForAdmin(
      fallbackMaster,
      DEFAULT_MASTER_ADMIN_PASSWORD,
      undefined,
      undefined,
      fbUser.uid
    );
    return { ok: true, fbUser, preservedMasterAdmin: fallbackMaster };
  };

  const collectCleanupOperations = async (
    preservedMasterAdminId: string,
    preservedUid: string
  ): Promise<Array<(batch: WriteBatch) => void>> => {
    const ops: Array<(batch: WriteBatch) => void> = [];
    const bindingKeysToDelete = new Set<string>();

    const [
      regSnap,
      evaSnap,
      repSnap,
      trkSnap,
      evtSnap,
      grpSnap,
      schSnap,
      shfSnap,
      locSnap,
      lvlSnap,
      empSnap,
      privSnap,
      admSnap,
      linkSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'regular_attendances')),
      getDocs(collection(db, 'event_attendances')),
      getDocs(collection(db, 'field_reports')),
      getDocs(collection(db, 'gps_tracks')),
      getDocs(collection(db, 'events')),
      getDocs(collection(db, 'tracking_groups')),
      getDocs(collection(db, 'schedules')),
      getDocs(collection(db, 'shifts')),
      getDocs(collection(db, 'locations')),
      getDocs(collection(db, 'levels')),
      getDocs(collection(db, 'employees')),
      getDocs(collection(db, 'employees_private')),
      getDocs(collection(db, 'admin_users')),
      getDocs(collection(db, 'user_links')),
    ]);

    [
      regSnap,
      evaSnap,
      repSnap,
      trkSnap,
      evtSnap,
      grpSnap,
      schSnap,
      shfSnap,
      locSnap,
      lvlSnap,
    ].forEach((snap) => {
      snap.docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
    });

    empSnap.docs.forEach((d) => {
      bindingKeysToDelete.add(d.id.trim().toLowerCase());
      ops.push((b) => b.delete(d.ref));
    });
    privSnap.docs.forEach((d) => {
      const em = String(d.data()?.email || '').trim().toLowerCase();
      if (em) bindingKeysToDelete.add(em);
      ops.push((b) => b.delete(d.ref));
    });

    admSnap.docs.forEach((d) => {
      const adm = d.data() as AdminUser;
      if (adm.id === preservedMasterAdminId && adm.role === 'admin') return;
      bindingKeysToDelete.add(adm.id.trim().toLowerCase());
      if (adm.username) bindingKeysToDelete.add(adm.username.trim().toLowerCase());
      if (adm.email) bindingKeysToDelete.add(adm.email.trim().toLowerCase());
      ops.push((b) => b.delete(d.ref));
    });

    linkSnap.docs.forEach((d) => {
      const link = d.data() as { userId?: string; uid?: string };
      if (d.id === preservedUid || link.userId === preservedMasterAdminId) {
        return;
      }
      ops.push((b) => b.delete(d.ref));
    });

    for (const rawKey of bindingKeysToDelete) {
      if (!rawKey) continue;
      const hashKey = await sha256Hex(rawKey);
      ops.push((b) => b.delete(doc(db, 'login_bindings', hashKey)));
    }

    return ops;
  };

  const loadDemoPreset: AttendanceContextValue['loadDemoPreset'] = async (
    presetId
  ) => {
    stopAllGpsTracking();
    lastValidSentRef.current = null;
    setLastGpsDistanceDeltaM(null);
    setLastGpsError(null);
    setGpsMotionState('moving');
    setPhotoPreview(null);

    try {
      const prep = await prepareAdminSessionForPreset();
      if (!prep.ok || !prep.fbUser || !prep.preservedMasterAdmin) {
        const msg =
          prep.message || 'Gagal memverifikasi akses untuk memuat preset demo.';
        showToast(msg, 'error');
        return { ok: false, message: msg };
      }

      const { fbUser, preservedMasterAdmin } = prep;
      const preset = buildDemoPreset(presetId, new Date());
      const cleanupOps = await collectCleanupOperations(
        preservedMasterAdmin.id,
        fbUser.uid
      );
      if (cleanupOps.length > 0) {
        await commitOperationsInBatches(cleanupOps);
      }

      const writeOps: Array<(batch: WriteBatch) => void> = [];
      const empManagerMap = new Map(
        preset.store.employees.map((e) => [e.id_karyawan, e.manager_id || ''])
      );

      preset.store.levels.forEach((lvl) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'levels', lvl.id),
            stripUndefined({ ...lvl, updatedAt: serverTimestamp() })
          )
        );
      });

      preset.store.locations.forEach((loc) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'locations', loc.id),
            stripUndefined({ ...loc, updatedAt: serverTimestamp() })
          )
        );
      });

      preset.store.shifts.forEach((sh) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'shifts', sh.id),
            stripUndefined({ ...sh, updatedAt: serverTimestamp() })
          )
        );
      });

      preset.store.trackingGroups.forEach((grp) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'tracking_groups', grp.id),
            stripUndefined({ ...grp, updatedAt: serverTimestamp() })
          )
        );
      });

      preset.store.events.forEach((ev) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'events', ev.id),
            stripUndefined({
              ...ev,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      });

      const empSalt = generateSaltHex();
      const empPassHash = await hashCredentialPassword(
        preset.demoPassword,
        empSalt
      );

      for (const emp of preset.store.employees) {
        const { email, no_hp, password: _pw, ...directoryDoc } = emp;
        void _pw;
        writeOps.push((b) =>
          b.set(
            doc(db, 'employees', emp.id_karyawan),
            stripUndefined({
              ...directoryDoc,
              updatedAt: serverTimestamp(),
            })
          )
        );
        writeOps.push((b) =>
          b.set(
            doc(db, 'employees_private', emp.id_karyawan),
            stripUndefined({
              id_karyawan: emp.id_karyawan,
              email: email.trim().toLowerCase(),
              no_hp: no_hp || undefined,
              updatedAt: serverTimestamp(),
            })
          )
        );
        const empKeys = Array.from(
          new Set([
            emp.id_karyawan.trim().toLowerCase(),
            email.trim().toLowerCase(),
          ])
        ).filter(Boolean);
        for (const rawKey of empKeys) {
          const lookupKey = await sha256Hex(rawKey);
          writeOps.push((b) =>
            b.set(doc(db, 'login_bindings', lookupKey), {
              lookupKey,
              userType: 'employee',
              targetId: emp.id_karyawan,
              salt: empSalt,
              passHash: empPassHash,
              claimedUid: '',
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      preset.schedules.forEach((sch) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'schedules', sch.employee_id),
            stripUndefined({
              ...sch,
              manager_id: empManagerMap.get(sch.employee_id) || '',
              updatedAt: serverTimestamp(),
            })
          )
        );
      });

      for (const adm of preset.store.adminUsers) {
        const admSalt = generateSaltHex();
        const admPassHash = await hashCredentialPassword(
          preset.demoPassword,
          admSalt
        );
        writeOps.push((b) =>
          b.set(
            doc(db, 'admin_users', adm.id),
            stripUndefined({
              id: adm.id,
              username: adm.username,
              nama: adm.nama,
              jabatan: adm.jabatan,
              email: adm.email.trim().toLowerCase(),
              status_akun: adm.status_akun,
              role: adm.role,
              monitored_group_ids: adm.monitored_group_ids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
        const admKeys = Array.from(
          new Set([
            adm.id.trim().toLowerCase(),
            adm.username.trim().toLowerCase(),
            adm.email.trim().toLowerCase(),
          ])
        ).filter(Boolean);
        for (const rawKey of admKeys) {
          const lookupKey = await sha256Hex(rawKey);
          writeOps.push((b) =>
            b.set(doc(db, 'login_bindings', lookupKey), {
              lookupKey,
              userType: 'admin',
              targetId: adm.id,
              salt: admSalt,
              passHash: admPassHash,
              claimedUid: '',
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      preset.store.regularAttendances.forEach((rec) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'regular_attendances', rec.id),
            stripUndefined({
              ...rec,
              ownerUid: fbUser.uid,
              manager_id: empManagerMap.get(rec.employee_id) || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      });

      preset.store.eventAttendances.forEach((ea) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'event_attendances', ea.id),
            stripUndefined({
              ...ea,
              ownerUid: fbUser.uid,
              createdAt: serverTimestamp(),
            })
          )
        );
      });

      preset.store.fieldReports.forEach((rep) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'field_reports', rep.id),
            stripUndefined({
              ...rep,
              ownerUid: fbUser.uid,
              manager_id: rep.manager_id || empManagerMap.get(rep.employee_id) || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      });

      preset.store.gpsTracks.forEach((pt) => {
        writeOps.push((b) =>
          b.set(
            doc(db, 'gps_tracks', pt.id),
            stripUndefined({
              ...pt,
              ownerUid: fbUser.uid,
              manager_id: empManagerMap.get(pt.employee_id) || '',
              createdAt: serverTimestamp(),
            })
          )
        );
      });

      writeOps.push((b) =>
        b.set(doc(db, 'system', 'config'), {
          ...DEFAULT_GPS_ADAPTIVE_CONFIG,
          updatedAt: serverTimestamp(),
        })
      );
      writeOps.push((b) =>
        b.set(doc(db, 'system', 'status'), {
          initialized: true,
          adminCount: 1 + preset.store.adminUsers.length,
          updatedAt: serverTimestamp(),
        })
      );

      await commitOperationsInBatches(writeOps);

      const allAdmins = [preservedMasterAdmin, ...preset.store.adminUsers];
      const summary = {
        id: preset.meta.id,
        title: preset.meta.title,
        snapshotHints: preset.meta.snapshotHints,
        modelSummary: preset.modelSummary,
        sampleAccounts: [
          {
            roleLabel: 'Master Admin',
            nama: preservedMasterAdmin.nama,
            identifier: preservedMasterAdmin.username,
            email: preservedMasterAdmin.email,
            password:
              preservedMasterAdmin.username === DEFAULT_MASTER_ADMIN_USERNAME
                ? DEFAULT_MASTER_ADMIN_PASSWORD
                : '(Password Master Admin Anda)',
          },
          ...preset.sampleAccounts,
        ],
      };

      setLastLoadedPreset(summary);
      setSystemInitialized(true);
      setData({
        ...preset.store,
        adminUsers: allAdmins,
        gpsAdaptiveConfig: { ...DEFAULT_GPS_ADAPTIVE_CONFIG },
      });

      const msg = `Preset demo "${preset.meta.title}" berhasil dimuat (${preset.modelSummary.totalEmployees} Karyawan: ${preset.modelSummary.dailyEmployees} Harian / ${preset.modelSummary.shiftEmployees} Shift, ${preset.store.locations.length} Lokasi, ${preset.store.trackingGroups.length} Group GPS).`;
      showToast(msg, 'success');
      return {
        ok: true,
        message: msg,
        sampleAccounts: summary.sampleAccounts,
        modelSummary: preset.modelSummary,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'demo_presets');
    }
  };

  const resetToStandardBootstrap: AttendanceContextValue['resetToStandardBootstrap'] =
    async () => {
      stopAllGpsTracking();
      lastValidSentRef.current = null;
      setLastGpsDistanceDeltaM(null);
      setLastGpsError(null);
      setGpsMotionState('moving');
      setPhotoPreview(null);

      try {
        const prep = await prepareAdminSessionForPreset();
        if (!prep.ok || !prep.fbUser || !prep.preservedMasterAdmin) {
          const msg =
            prep.message ||
            'Gagal memverifikasi akses untuk mereset ke data standar.';
          showToast(msg, 'error');
          return { ok: false, message: msg };
        }

        const { fbUser, preservedMasterAdmin } = prep;
        const cleanupOps = await collectCleanupOperations(
          preservedMasterAdmin.id,
          fbUser.uid
        );
        if (cleanupOps.length > 0) {
          await commitOperationsInBatches(cleanupOps);
        }

        const writeOps: Array<(batch: WriteBatch) => void> = [];
        const stdShifts = BOOTSTRAP_SHIFTS.map((sh) => ({
          ...sh,
          lintas_hari: isShiftCrossDay(sh.jam_masuk, sh.jam_keluar),
        }));
        stdShifts.forEach((sh) => {
          writeOps.push((b) =>
            b.set(
              doc(db, 'shifts', sh.id),
              stripUndefined({ ...sh, updatedAt: serverTimestamp() })
            )
          );
        });
        BOOTSTRAP_LEVELS.forEach((lvl) => {
          writeOps.push((b) =>
            b.set(doc(db, 'levels', lvl.id), {
              ...lvl,
              updatedAt: serverTimestamp(),
            })
          );
        });
        BOOTSTRAP_LOCATIONS.forEach((loc) => {
          writeOps.push((b) =>
            b.set(doc(db, 'locations', loc.id), {
              ...loc,
              updatedAt: serverTimestamp(),
            })
          );
        });
        BOOTSTRAP_TRACKING_GROUPS.forEach((grp) => {
          writeOps.push((b) =>
            b.set(
              doc(db, 'tracking_groups', grp.id),
              stripUndefined({ ...grp, updatedAt: serverTimestamp() })
            )
          );
        });
        writeOps.push((b) =>
          b.set(doc(db, 'system', 'config'), {
            ...DEFAULT_GPS_ADAPTIVE_CONFIG,
            updatedAt: serverTimestamp(),
          })
        );
        writeOps.push((b) =>
          b.set(doc(db, 'system', 'status'), {
            initialized: true,
            adminCount: 1,
            updatedAt: serverTimestamp(),
          })
        );

        await commitOperationsInBatches(writeOps);

        setLastLoadedPreset(null);
        setSystemInitialized(true);
        setData({
          ...createEmptyStoreData(),
          adminUsers: [preservedMasterAdmin],
          levels: [...BOOTSTRAP_LEVELS],
          locations: [...BOOTSTRAP_LOCATIONS],
          shifts: stdShifts,
          trackingGroups: [...BOOTSTRAP_TRACKING_GROUPS],
          gpsAdaptiveConfig: { ...DEFAULT_GPS_ADAPTIVE_CONFIG },
        });

        const msg =
          'Database berhasil dikembalikan ke Data Standar Bootstrap (3 Shift, 2 Level, 1 Kantor Utama, 1 Group GPS dasar tanpa data transaksi).';
        showToast(msg, 'info');
        return { ok: true, message: msg };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'system/status');
      }
    };


  const submitRegularCheckIn: AttendanceContextValue['submitRegularCheckIn'] = ({
    employeeId,
    photo,
    lat,
    lng,
    shiftId,
    isDinasLuar = false,
    dinasLuarNote,
    dinasLuarLocationLabel,
  }) => {
    const employee = data.employees.find((e) => e.id_karyawan === employeeId);
    if (!employee) {
      return { ok: false, message: 'Data karyawan tidak ditemukan.' };
    }

    const today = getTodayDateKey();
    const existing = data.regularAttendances.find(
      (r) => r.employee_id === employeeId && r.tanggal === today
    );
    if (existing?.check_in_time) {
      return { ok: false, message: 'Anda sudah melakukan absen masuk hari ini.' };
    }
    if (
      existing?.attendance_status === 'Izin' ||
      existing?.attendance_status === 'Sakit'
    ) {
      return {
        ok: false,
        message: `Hari ini Anda sudah tercatat berstatus ${existing.attendance_status}.`,
      };
    }

    const nearest =
      findNearestAllowedLocation(
        lat,
        lng,
        employee.allowed_location_ids,
        data.locations
      ) ||
      (isDinasLuar
        ? data.locations[0]
          ? {
              location: data.locations[0],
              distance_m: calculateHaversineDistanceMeters(
                lat,
                lng,
                data.locations[0].latitude,
                data.locations[0].longitude
              ),
              radius_status: 'Di Luar Radius' as const,
            }
          : {
              location: {
                id: 'dinas-luar',
                nama_lokasi: dinasLuarLocationLabel?.trim() || 'Dinas Luar',
                alamat: '',
                latitude: lat,
                longitude: lng,
                radius_meter: 0,
              },
              distance_m: 0,
              radius_status: 'Di Luar Radius' as const,
            }
        : null);

    if (!nearest) {
      return {
        ok: false,
        message: 'Belum ada lokasi absen yang diizinkan untuk akun ini.',
      };
    }

    const now = new Date();
    const level = data.levels.find((l) => l.id === employee.level_id);
    const toleransi = level?.toleransi_menit ?? 15;
    const schedule = data.schedules.find((s) => s.employee_id === employeeId);
    const effectiveWorkType = getEffectiveWorkType(employee, schedule);
    const todaySchedule = getEffectiveScheduleForDate(schedule, now);

    let timeStatus = evaluateCheckInTimeStatus(now, '08:00', toleransi);
    let selectedShift: ShiftDefinition | undefined;
    let jamMasukJadwal = '08:00';
    let jamPulangJadwal = '17:00';
    let lintasHari = false;

    if (effectiveWorkType === 'shift') {
      const allowedShifts = getAllowedShiftsForEmployee(employee, data.shifts);
      selectedShift =
        (shiftId ? allowedShifts.find((s) => s.id === shiftId) : undefined) ||
        suggestClosestShift(allowedShifts, now) ||
        data.shifts[0];

      if (selectedShift) {
        jamMasukJadwal = selectedShift.jam_masuk;
        jamPulangJadwal = selectedShift.jam_keluar;
        lintasHari = selectedShift.lintas_hari;
      } else {
        jamMasukJadwal = todaySchedule.jam_masuk;
        jamPulangJadwal = todaySchedule.jam_pulang;
      }
      timeStatus = evaluateCheckInTimeStatus(now, jamMasukJadwal, toleransi);
    } else {
      jamMasukJadwal = todaySchedule.jam_masuk;
      jamPulangJadwal = todaySchedule.jam_pulang;
      timeStatus = evaluateCheckInTimeStatus(now, jamMasukJadwal, toleransi);
    }

    const cleanDinasLabel = dinasLuarLocationLabel?.trim();
    const cleanDinasNote = dinasLuarNote?.trim();
    const locationDisplay = isDinasLuar
      ? cleanDinasLabel
        ? `Dinas Luar: ${cleanDinasLabel}`
        : `Dinas Luar (${nearest.location.nama_lokasi})`
      : nearest.location.nama_lokasi;
    const unifiedStatus = isDinasLuar
      ? 'Dinas Luar'
      : timeStatus === 'Tepat Waktu'
        ? 'Hadir'
        : 'Terlambat';

    const timeStr = formatTimeHHMMSS(now);
    const newRecord: RegularAttendanceRecord = {
      id: `REG-${Date.now()}`,
      employee_id: employeeId,
      tanggal: today,
      profile_mode: 'regular',
      attendance_status: unifiedStatus,
      work_type: effectiveWorkType,
      shift_id: selectedShift?.id,
      nama_shift: selectedShift?.nama_shift,
      jam_masuk_jadwal: jamMasukJadwal,
      jam_pulang_jadwal: jamPulangJadwal,
      lintas_hari: lintasHari,
      is_dinas_luar: isDinasLuar,
      dinas_luar_note: isDinasLuar ? cleanDinasNote : undefined,
      dinas_luar_location_label: isDinasLuar ? cleanDinasLabel : undefined,
      dinas_luar_verified: isDinasLuar ? false : undefined,
      check_in_time: timeStr,
      check_in_iso: now.toISOString(),
      check_in_photo: photo,
      check_in_lat: lat,
      check_in_lng: lng,
      check_in_location_name: locationDisplay,
      check_in_distance_m: nearest.distance_m,
      check_in_radius_status: nearest.radius_status,
      check_in_time_status: timeStatus,
    };

    setData((prev) => ({
      ...prev,
      regularAttendances: [newRecord, ...prev.regularAttendances],
    }));

    const uid = auth.currentUser?.uid;
    if (uid) {
      void (async () => {
        try {
          const compactPhoto = await ensureCompactPhotoDataUrl(photo);
          await setDoc(
            doc(db, 'regular_attendances', newRecord.id),
            stripUndefined({
              ...newRecord,
              check_in_photo: compactPhoto,
              ownerUid: uid,
              manager_id: employee.manager_id || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `regular_attendances/${newRecord.id}`
          );
        }
      })();
    }

    const modeSuffix = isDinasLuar
      ? ' (Dinas Luar · Menunggu Verifikasi)'
      : selectedShift
        ? ` (${selectedShift.nama_shift})`
        : '';
    showToast(
      `Absen masuk${modeSuffix} tercatat pukul ${timeStr} (${timeStatus} · ${nearest.radius_status})`,
      'success'
    );
    return { ok: true, message: 'Absen masuk berhasil disimpan.' };
  };

  const submitLeaveStatus: AttendanceContextValue['submitLeaveStatus'] = ({
    employeeId,
    status,
    note,
    tanggal,
    photo,
  }) => {
    const employee = data.employees.find((e) => e.id_karyawan === employeeId);
    if (!employee) {
      return { ok: false, message: 'Data karyawan tidak ditemukan.' };
    }
    const cleanNote = note.trim();
    if (!cleanNote) {
      return {
        ok: false,
        message: `Keterangan alasan ${status} wajib diisi.`,
      };
    }
    const targetDate = tanggal || getTodayDateKey();
    const existing = data.regularAttendances.find(
      (r) => r.employee_id === employeeId && r.tanggal === targetDate
    );
    if (existing) {
      return {
        ok: false,
        message: `Sudah ada catatan kehadiran pada tanggal ${targetDate}.`,
      };
    }

    const schedule = data.schedules.find((s) => s.employee_id === employeeId);
    const [y, m, d] = targetDate.split('-').map((v) => parseInt(v, 10));
    const refDate = y && m && d ? new Date(y, m - 1, d) : new Date();
    const daySchedule = getEffectiveScheduleForDate(schedule, refDate);

    const newRecord: RegularAttendanceRecord = {
      id: `REG-LV-${Date.now()}`,
      employee_id: employeeId,
      tanggal: targetDate,
      profile_mode: 'regular',
      attendance_status: status,
      work_type: getEffectiveWorkType(employee, schedule),
      jam_masuk_jadwal: daySchedule.jam_masuk,
      jam_pulang_jadwal: daySchedule.jam_pulang,
      leave_note: cleanNote,
      check_in_photo: photo,
    };

    setData((prev) => ({
      ...prev,
      regularAttendances: [newRecord, ...prev.regularAttendances],
    }));

    const uid = auth.currentUser?.uid;
    if (uid) {
      void (async () => {
        try {
          const compactPhoto = photo
            ? await ensureCompactPhotoDataUrl(photo)
            : undefined;
          await setDoc(
            doc(db, 'regular_attendances', newRecord.id),
            stripUndefined({
              ...newRecord,
              check_in_photo: compactPhoto,
              ownerUid: uid,
              manager_id: employee.manager_id || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `regular_attendances/${newRecord.id}`
          );
        }
      })();
    }

    showToast(
      `Status ${status} untuk ${employee.nama} pada ${targetDate} berhasil dicatat.`,
      'success'
    );
    return { ok: true, message: `Status ${status} berhasil disimpan.` };
  };

  const verifyDinasLuar: AttendanceContextValue['verifyDinasLuar'] = ({
    recordId,
    verified,
  }) => {
    const rec = data.regularAttendances.find((r) => r.id === recordId);
    if (!rec || !rec.is_dinas_luar) {
      return { ok: false, message: 'Catatan Dinas Luar tidak ditemukan.' };
    }
    const targetEmp = data.employees.find(
      (e) => e.id_karyawan === rec.employee_id
    );
    const isAllowed =
      currentAdmin?.role === 'admin' ||
      (currentUser &&
        (activeRole === 'manager' ||
          targetEmp?.manager_id === currentUser.id_karyawan));

    if (!isAllowed) {
      showToast(
        'Hanya Manager atau Admin yang dapat memverifikasi Dinas Luar.',
        'error'
      );
      return {
        ok: false,
        message: 'Anda tidak memiliki izin verifikasi Dinas Luar.',
      };
    }

    const verifierName =
      currentUser?.nama || currentAdmin?.nama || 'Administrator';
    const now = new Date();
    const stamp = `${getTodayDateKey(now)} ${formatTimeHHMMSS(now)}`;

    setData((prev) => ({
      ...prev,
      regularAttendances: prev.regularAttendances.map((item) =>
        item.id === recordId
          ? {
              ...item,
              dinas_luar_verified: verified,
              dinas_luar_verified_by: verified ? verifierName : undefined,
              dinas_luar_verified_at: verified ? stamp : undefined,
            }
          : item
      ),
    }));

    void updateDoc(doc(db, 'regular_attendances', recordId), {
      dinas_luar_verified: verified,
      dinas_luar_verified_by: verified ? verifierName : '',
      dinas_luar_verified_at: verified ? stamp : '',
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `regular_attendances/${recordId}`
      )
    );

    showToast(
      verified
        ? `Tugas Dinas Luar ${targetEmp?.nama || ''} ditandai Terverifikasi.`
        : `Verifikasi Tugas Dinas Luar ${targetEmp?.nama || ''} dibatalkan.`,
      verified ? 'success' : 'info'
    );
    return { ok: true, message: 'Status verifikasi Dinas Luar diperbarui.' };
  };

  const submitRegularCheckOut: AttendanceContextValue['submitRegularCheckOut'] =
    ({ employeeId, photo, lat, lng }) => {
      const employee = data.employees.find((e) => e.id_karyawan === employeeId);
      if (!employee) {
        return { ok: false, message: 'Data karyawan tidak ditemukan.' };
      }

      const today = getTodayDateKey();
      const existing = data.regularAttendances.find(
        (r) => r.employee_id === employeeId && r.tanggal === today
      );
      if (!existing || !existing.check_in_time) {
        return { ok: false, message: 'Anda belum melakukan absen masuk hari ini.' };
      }
      if (existing.check_out_time) {
        return {
          ok: false,
          message: 'Anda sudah melakukan absen pulang hari ini.',
        };
      }

      const nearest =
        findNearestAllowedLocation(
          lat,
          lng,
          employee.allowed_location_ids,
          data.locations
        ) ||
        (existing.is_dinas_luar
          ? data.locations[0]
            ? {
                location: data.locations[0],
                distance_m: calculateHaversineDistanceMeters(
                  lat,
                  lng,
                  data.locations[0].latitude,
                  data.locations[0].longitude
                ),
                radius_status: 'Di Luar Radius' as const,
              }
            : {
                location: {
                  id: 'dinas-luar',
                  nama_lokasi:
                    existing.dinas_luar_location_label ||
                    existing.check_in_location_name ||
                    'Dinas Luar',
                  alamat: '',
                  latitude: lat,
                  longitude: lng,
                  radius_meter: 0,
                },
                distance_m: 0,
                radius_status: 'Di Luar Radius' as const,
              }
          : null);
      if (!nearest) {
        return {
          ok: false,
          message: 'Belum ada lokasi absen yang diizinkan untuk akun ini.',
        };
      }

      const now = new Date();
      const timeStr = formatTimeHHMMSS(now);
      const schedule = data.schedules.find((s) => s.employee_id === employeeId);
      const todaySchedule = getEffectiveScheduleForDate(schedule, now);
      const scheduledEnd = existing.jam_pulang_jadwal || todaySchedule.jam_pulang;
      const comparison = evaluateCheckOutComparison(timeStr, scheduledEnd);

      // Hentikan segera timer & watch GPS otomatis saat Check-Out selesai
      if (currentUser?.id_karyawan === employeeId) {
        stopAllGpsTracking();
        setLastGpsError(null);
      }

      const checkOutIso = now.toISOString();
      setData((prev) => ({
        ...prev,
        regularAttendances: prev.regularAttendances.map((rec) =>
          rec.id === existing.id
            ? {
                ...rec,
                check_out_time: timeStr,
                check_out_iso: checkOutIso,
                check_out_photo: photo,
                check_out_lat: lat,
                check_out_lng: lng,
                check_out_location_name: nearest.location.nama_lokasi,
                check_out_distance_m: nearest.distance_m,
                check_out_radius_status: nearest.radius_status,
              }
            : rec
        ),
      }));

      void (async () => {
        try {
          const compactPhoto = await ensureCompactPhotoDataUrl(photo);
          await updateDoc(doc(db, 'regular_attendances', existing.id), {
            check_out_time: timeStr,
            check_out_iso: checkOutIso,
            check_out_photo: compactPhoto,
            check_out_lat: lat,
            check_out_lng: lng,
            check_out_location_name: nearest.location.nama_lokasi,
            check_out_distance_m: nearest.distance_m,
            check_out_radius_status: nearest.radius_status,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `regular_attendances/${existing.id}`
          );
        }
      })();

      showToast(
        `Absen pulang tercatat pukul ${timeStr} (${nearest.radius_status} · ${comparison.shortLabel}). Pelacakan GPS otomatis dihentikan.`,
        'success'
      );
      return { ok: true, message: 'Absen pulang berhasil disimpan.' };
    };

  const submitEventAttendance: AttendanceContextValue['submitEventAttendance'] =
    ({ eventId, employeeId, photo, lat, lng }) => {
      const event = data.events.find((ev) => ev.id === eventId);
      if (!event) {
        return { ok: false, message: 'Data event tidak ditemukan.' };
      }

      const already = data.eventAttendances.find(
        (ea) => ea.event_id === eventId && ea.employee_id === employeeId
      );
      if (already) {
        return {
          ok: false,
          message: 'Anda sudah melakukan absensi pada event ini.',
        };
      }

      const distance_m = calculateHaversineDistanceMeters(
        lat,
        lng,
        event.latitude,
        event.longitude
      );
      const radius_status =
        distance_m <= event.radius_meter ? 'Dalam Radius' : 'Di Luar Radius';

      const now = new Date();
      const time_status = evaluateEventTimeStatus(
        now,
        event.jam_mulai,
        event.toleransi_menit
      );
      const timeStr = formatTimeHHMMSS(now);

      const record: EventAttendanceRecord = {
        id: `EVLOG-${Date.now()}`,
        event_id: eventId,
        employee_id: employeeId,
        tanggal: getTodayDateKey(now),
        check_in_time: timeStr,
        check_in_iso: now.toISOString(),
        photo,
        lat,
        lng,
        distance_m,
        radius_status,
        time_status,
      };

      setData((prev) => ({
        ...prev,
        eventAttendances: [record, ...prev.eventAttendances],
      }));

      const uid = auth.currentUser?.uid;
      if (uid) {
        void (async () => {
          try {
            const compactPhoto = await ensureCompactPhotoDataUrl(photo);
            await setDoc(doc(db, 'event_attendances', record.id), {
              ...record,
              photo: compactPhoto,
              ownerUid: uid,
              createdAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.CREATE,
              `event_attendances/${record.id}`
            );
          }
        })();
      }

      showToast(
        `Kehadiran event "${event.nama_event}" tercatat (${time_status})`,
        'success'
      );
      return { ok: true, message: 'Absen event berhasil disimpan.' };
    };

  const addEvent = (event: Omit<CompanyEvent, 'id'>) => {
    const newEvent: CompanyEvent = {
      ...event,
      id: `EVT-${String(data.events.length + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
    };
    setData((prev) => ({
      ...prev,
      events: [newEvent, ...prev.events],
    }));
    void setDoc(doc(db, 'events', newEvent.id), {
      ...stripUndefined(newEvent as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.CREATE, `events/${newEvent.id}`)
    );
    showToast(`Event "${event.nama_event}" berhasil ditambahkan.`, 'success');
  };

  const updateEvent = (event: CompanyEvent) => {
    setData((prev) => ({
      ...prev,
      events: prev.events.map((ev) => (ev.id === event.id ? event : ev)),
    }));
    void updateDoc(doc(db, 'events', event.id), {
      ...stripUndefined(event as unknown as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.UPDATE, `events/${event.id}`)
    );
    showToast(`Event "${event.nama_event}" berhasil diperbarui.`, 'success');
  };

  const deleteEvent = (eventId: string) => {
    const relatedAttendances = data.eventAttendances.filter(
      (ea) => ea.event_id === eventId
    );
    setData((prev) => ({
      ...prev,
      events: prev.events.filter((ev) => ev.id !== eventId),
      eventAttendances: prev.eventAttendances.filter(
        (ea) => ea.event_id !== eventId
      ),
    }));
    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (b) => b.delete(doc(db, 'events', eventId)),
        ];
        relatedAttendances.forEach((ea) => {
          ops.push((b) => b.delete(doc(db, 'event_attendances', ea.id)));
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `events/${eventId}`
        );
      }
    })();
    showToast('Event berhasil dihapus.', 'info');
  };

  const updateEventParticipants = (
    eventId: string,
    participantIds: string[]
  ) => {
    setData((prev) => ({
      ...prev,
      events: prev.events.map((ev) =>
        ev.id === eventId ? { ...ev, participant_ids: participantIds } : ev
      ),
    }));
    void updateDoc(doc(db, 'events', eventId), {
      participant_ids: participantIds,
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`)
    );
    showToast(
      `Daftar peserta diperbarui (${participantIds.length} karyawan).`,
      'success'
    );
  };

  const addAdminUser = (admin: Omit<AdminUser, 'id'>) => {
    const nextNum = data.adminUsers.length + 1;
    const newAdmin: AdminUser = {
      ...admin,
      password: '',
      id: `ADM-${String(nextNum).padStart(3, '0')}-${Date.now().toString().slice(-2)}`,
    };
    setData((prev) => ({
      ...prev,
      adminUsers: [...prev.adminUsers, newAdmin],
    }));

    void (async () => {
      try {
        await setDoc(doc(db, 'admin_users', newAdmin.id), {
          id: newAdmin.id,
          username: newAdmin.username.trim().toLowerCase(),
          nama: newAdmin.nama,
          jabatan: newAdmin.jabatan,
          email: newAdmin.email.trim().toLowerCase(),
          status_akun: newAdmin.status_akun,
          role: newAdmin.role,
          monitored_group_ids: newAdmin.monitored_group_ids || [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await syncLoginBindingsForAdmin(newAdmin, admin.password || '');
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `admin_users/${newAdmin.id}`
        );
      }
    })();

    showToast(`Akun Admin "${admin.nama}" berhasil ditambahkan.`, 'success');
  };

  const updateAdminUser = (admin: AdminUser) => {
    if (
      session?.userType === 'admin' &&
      session.userId === admin.id &&
      admin.status_akun === 'Nonaktif'
    ) {
      showToast(
        'Tidak dapat menonaktifkan akun Admin yang sedang login.',
        'error'
      );
      return;
    }
    const existing = data.adminUsers.find((a) => a.id === admin.id);
    if (existing?.role === 'admin' && admin.role === 'gps_admin') {
      const otherSuperAdmins = data.adminUsers.filter(
        (a) =>
          a.id !== admin.id && a.role === 'admin' && a.status_akun === 'Aktif'
      );
      if (otherSuperAdmins.length === 0) {
        showToast(
          'Minimal harus ada satu akun Master Admin aktif di sistem.',
          'error'
        );
        return;
      }
    }
    const sanitized: AdminUser = { ...admin, password: '' };
    setData((prev) => ({
      ...prev,
      adminUsers: prev.adminUsers.map((a) =>
        a.id === sanitized.id ? sanitized : a
      ),
    }));

    void (async () => {
      try {
        await updateDoc(
          doc(db, 'admin_users', sanitized.id),
          stripUndefined({
            username: sanitized.username.trim().toLowerCase(),
            nama: sanitized.nama,
            jabatan: sanitized.jabatan,
            email: sanitized.email.trim().toLowerCase(),
            status_akun: sanitized.status_akun,
            role: sanitized.role,
            monitored_group_ids: sanitized.monitored_group_ids || [],
            updatedAt: serverTimestamp(),
          })
        );
        await syncLoginBindingsForAdmin(sanitized, admin.password || '');
        if (existing?.uid) {
          await updateDoc(doc(db, 'user_links', existing.uid), {
            role: sanitized.role,
            statusAkun: sanitized.status_akun,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `admin_users/${sanitized.id}`
        );
      }
    })();

    showToast(`Akun "${admin.nama}" berhasil diperbarui.`, 'success');
  };

  const deleteAdminUser = (adminId: string) => {
    if (session?.userType === 'admin' && session.userId === adminId) {
      showToast(
        'Tidak dapat menghapus akun Admin yang sedang aktif login.',
        'error'
      );
      return;
    }
    const target = data.adminUsers.find((a) => a.id === adminId);
    const remainingSuperAdmins = data.adminUsers.filter(
      (a) => a.id !== adminId && a.role !== 'gps_admin'
    );
    if (target?.role !== 'gps_admin' && remainingSuperAdmins.length === 0) {
      showToast('Minimal harus ada satu akun Super Admin di sistem.', 'error');
      return;
    }
    setData((prev) => ({
      ...prev,
      adminUsers: prev.adminUsers.filter((a) => a.id !== adminId),
    }));

    void (async () => {
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'admin_users', adminId));
        if (target) {
          const keys = Array.from(
            new Set([
              target.id.toLowerCase(),
              target.username.toLowerCase(),
              target.email.toLowerCase(),
            ])
          );
          for (const k of keys) {
            const hk = await sha256Hex(k);
            batch.delete(doc(db, 'login_bindings', hk));
          }
          if (target.uid) {
            batch.delete(doc(db, 'admins', target.uid));
            batch.delete(doc(db, 'user_links', target.uid));
          }
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `admin_users/${adminId}`
        );
      }
    })();

    showToast('Akun Admin berhasil dihapus.', 'info');
  };

  const persistEmployeeWithAuth = async (
    emp: Employee,
    plainPassword: string,
    schedule?: EmployeeSchedule
  ): Promise<void> => {
    const { password: _p, email, no_hp, ...dirFields } = emp;
    void _p;
    const cleanEmail = email.trim().toLowerCase();
    const idKey = await sha256Hex(emp.id_karyawan.trim().toLowerCase());
    const emailKey = await sha256Hex(cleanEmail);

    let salt = '';
    let passHash = '';
    let claimedUid = emp.uid || '';
    if (plainPassword.trim().length >= 6) {
      salt = generateSaltHex();
      passHash = await hashCredentialPassword(plainPassword.trim(), salt);
    } else {
      const existingSnap = await getDoc(doc(db, 'login_bindings', idKey));
      if (existingSnap.exists()) {
        const d = existingSnap.data() as {
          salt?: string;
          passHash?: string;
          claimedUid?: string;
        };
        salt = d.salt || '';
        passHash = d.passHash || '';
        claimedUid = claimedUid || d.claimedUid || '';
      }
    }

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'employees', emp.id_karyawan),
      stripUndefined({
        ...dirFields,
        uid: emp.uid || '',
        profile_mode: 'regular',
        updatedAt: serverTimestamp(),
      })
    );
    batch.set(
      doc(db, 'employees_private', emp.id_karyawan),
      stripUndefined({
        id_karyawan: emp.id_karyawan,
        uid: emp.uid || '',
        email: cleanEmail,
        no_hp: no_hp || undefined,
        updatedAt: serverTimestamp(),
      })
    );
    if (schedule) {
      batch.set(
        doc(db, 'schedules', emp.id_karyawan),
        stripUndefined({
          ...schedule,
          manager_id: emp.manager_id || '',
          updatedAt: serverTimestamp(),
        })
      );
    }
    if (salt && passHash) {
      batch.set(doc(db, 'login_bindings', idKey), {
        lookupKey: idKey,
        userType: 'employee',
        targetId: emp.id_karyawan,
        salt,
        passHash,
        claimedUid,
        updatedAt: serverTimestamp(),
      });
      if (emailKey !== idKey) {
        batch.set(doc(db, 'login_bindings', emailKey), {
          lookupKey: emailKey,
          userType: 'employee',
          targetId: emp.id_karyawan,
          salt,
          passHash,
          claimedUid,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  };

  const addEmployee = (emp: Employee, schedule?: EmployeeSchedule) => {
    const isShift = emp.work_type === 'shift';
    const firstShift =
      data.shifts.find((s) => (emp.allowed_shift_ids || []).includes(s.id)) ||
      data.shifts[0];
    const newSchedule: EmployeeSchedule = schedule || {
      employee_id: emp.id_karyawan,
      nama_pola: isShift
        ? 'Pola Shift Operasional'
        : 'Jam Kerja Reguler Kantor',
      tipe: isShift ? 'shift' : 'harian',
      jam_masuk_default:
        isShift && firstShift ? firstShift.jam_masuk : '08:00',
      jam_pulang_default:
        isShift && firstShift ? firstShift.jam_keluar : '17:00',
      per_hari: createStandardDaySchedule(
        isShift && firstShift ? firstShift.jam_masuk : '08:00',
        isShift && firstShift ? firstShift.jam_keluar : '17:00',
        isShift
      ),
    };
    const sanitizedEmp: Employee = { ...emp, password: '' };
    setData((prev) => ({
      ...prev,
      employees: [...prev.employees, sanitizedEmp],
      schedules: [...prev.schedules, newSchedule],
    }));

    void persistEmployeeWithAuth(emp, emp.password || '', newSchedule).catch(
      (error) =>
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `employees/${emp.id_karyawan}`
        )
    );

    showToast(`Karyawan ${emp.nama} berhasil ditambahkan.`, 'success');
  };

  const updateEmployee = (emp: Employee) => {
    const prevEmp = data.employees.find(
      (item) => item.id_karyawan === emp.id_karyawan
    );
    const sanitizedEmp: Employee = {
      ...emp,
      uid: emp.uid || prevEmp?.uid || '',
      password: '',
    };
    setData((prev) => ({
      ...prev,
      employees: prev.employees.map((item) =>
        item.id_karyawan === emp.id_karyawan ? sanitizedEmp : item
      ),
      schedules: prev.schedules.map((sched) =>
        sched.employee_id === emp.id_karyawan
          ? {
              ...sched,
              tipe: emp.work_type === 'shift' ? 'shift' : 'harian',
              nama_pola:
                emp.work_type === 'shift' && sched.tipe !== 'shift'
                  ? 'Pola Shift Operasional'
                  : emp.work_type === 'daily' && sched.tipe !== 'harian'
                    ? 'Jadwal Harian Karyawan'
                    : sched.nama_pola,
            }
          : sched
      ),
    }));

    void (async () => {
      try {
        await persistEmployeeWithAuth(sanitizedEmp, emp.password || '');
        const existingSched = data.schedules.find(
          (s) => s.employee_id === emp.id_karyawan
        );
        if (existingSched) {
          await updateDoc(doc(db, 'schedules', emp.id_karyawan), {
            manager_id: emp.manager_id || '',
            tipe: emp.work_type === 'shift' ? 'shift' : 'harian',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        if (sanitizedEmp.uid) {
          await updateDoc(doc(db, 'user_links', sanitizedEmp.uid), {
            role: sanitizedEmp.base_role,
            isAdminEvent: Boolean(sanitizedEmp.is_admin_event),
            managerId: sanitizedEmp.manager_id || '',
            statusAkun: sanitizedEmp.status_akun,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `employees/${emp.id_karyawan}`
        );
      }
    })();

    showToast(`Data karyawan ${emp.nama} berhasil diperbarui.`, 'success');
  };

  const bulkImportEmployees: AttendanceContextValue['bulkImportEmployees'] = (
    items
  ) => {
    let inserted = 0;
    let updated = 0;
    const itemById = new Map(
      items.map((it) => [it.employee.id_karyawan, it])
    );

    items.forEach((it) => {
      if (it.operation === 'update') updated += 1;
      else inserted += 1;
    });

    const sanitizedItems = items.map((it) => ({
      ...it,
      employee: { ...it.employee, password: '' },
    }));

    let updatedGroupsSnapshot: TrackingGroup[] = [];

    setData((prev) => {
      const existingEmpIds = new Set(
        prev.employees.map((e) => e.id_karyawan)
      );
      const nextEmployees = prev.employees.map((emp) => {
        const matched = itemById.get(emp.id_karyawan);
        return matched ? { ...matched.employee, password: '' } : emp;
      });
      sanitizedItems.forEach((it) => {
        if (!existingEmpIds.has(it.employee.id_karyawan)) {
          nextEmployees.push(it.employee);
          existingEmpIds.add(it.employee.id_karyawan);
        }
      });

      const existingSchedIds = new Set(
        prev.schedules.map((s) => s.employee_id)
      );
      const nextSchedules = prev.schedules.map((sched) => {
        const matched = itemById.get(sched.employee_id);
        return matched ? matched.schedule : sched;
      });
      sanitizedItems.forEach((it) => {
        if (!existingSchedIds.has(it.employee.id_karyawan)) {
          nextSchedules.push(it.schedule);
          existingSchedIds.add(it.employee.id_karyawan);
        }
      });

      const groupMembersToAdd = new Map<string, Set<string>>();
      sanitizedItems.forEach((it) => {
        if (it.employee.base_role === 'gps_admin') return;
        it.trackingGroupIds.forEach((gid) => {
          if (!groupMembersToAdd.has(gid)) {
            groupMembersToAdd.set(gid, new Set());
          }
          groupMembersToAdd.get(gid)!.add(it.employee.id_karyawan);
        });
      });

      const nextGroups = prev.trackingGroups.map((g) => {
        const addSet = groupMembersToAdd.get(g.id);
        if (!addSet || addSet.size === 0) return g;
        const merged = Array.from(new Set([...g.member_ids, ...addSet]));
        return { ...g, member_ids: merged };
      });
      updatedGroupsSnapshot = nextGroups.filter((g) =>
        groupMembersToAdd.has(g.id)
      );

      return {
        ...prev,
        employees: nextEmployees,
        schedules: nextSchedules,
        trackingGroups: nextGroups,
      };
    });

    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        for (const it of items) {
          const emp = it.employee;
          const { password: rawPass, email, no_hp, ...dirFields } = emp;
          const cleanEmail = email.trim().toLowerCase();
          const idKey = await sha256Hex(emp.id_karyawan.trim().toLowerCase());
          const emailKey = await sha256Hex(cleanEmail);

          ops.push((b) =>
            b.set(
              doc(db, 'employees', emp.id_karyawan),
              stripUndefined({
                ...dirFields,
                uid: emp.uid || '',
                profile_mode: 'regular',
                updatedAt: serverTimestamp(),
              })
            )
          );
          ops.push((b) =>
            b.set(
              doc(db, 'employees_private', emp.id_karyawan),
              stripUndefined({
                id_karyawan: emp.id_karyawan,
                uid: emp.uid || '',
                email: cleanEmail,
                no_hp: no_hp || undefined,
                updatedAt: serverTimestamp(),
              })
            )
          );
          ops.push((b) =>
            b.set(
              doc(db, 'schedules', emp.id_karyawan),
              stripUndefined({
                ...it.schedule,
                manager_id: emp.manager_id || '',
                updatedAt: serverTimestamp(),
              })
            )
          );

          const effectivePass =
            (rawPass || '').trim() ||
            (it.operation === 'insert' ? 'Hadirku123' : '');
          if (effectivePass.length >= 6) {
            const salt = generateSaltHex();
            const passHash = await hashCredentialPassword(effectivePass, salt);
            ops.push((b) =>
              b.set(doc(db, 'login_bindings', idKey), {
                lookupKey: idKey,
                userType: 'employee',
                targetId: emp.id_karyawan,
                salt,
                passHash,
                claimedUid: emp.uid || '',
                updatedAt: serverTimestamp(),
              })
            );
            if (emailKey !== idKey) {
              ops.push((b) =>
                b.set(doc(db, 'login_bindings', emailKey), {
                  lookupKey: emailKey,
                  userType: 'employee',
                  targetId: emp.id_karyawan,
                  salt,
                  passHash,
                  claimedUid: emp.uid || '',
                  updatedAt: serverTimestamp(),
                })
              );
            }
          }
        }
        updatedGroupsSnapshot.forEach((grp) => {
          ops.push((b) =>
            b.update(doc(db, 'tracking_groups', grp.id), {
              member_ids: grp.member_ids,
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'employees');
      }
    })();

    showToast(
      `Import selesai: ${inserted} karyawan ditambahkan${
        updated > 0 ? `, ${updated} diperbarui` : ''
      }.`,
      'success'
    );
    return { inserted, updated };
  };

  const prepareMasterDataForImportTest: AttendanceContextValue['prepareMasterDataForImportTest'] =
    () => {
      const nextLevels =
        data.levels.length > 0
          ? data.levels
          : [
              {
                id: 'lvl-staff-uji',
                nama_level: 'Staff Operasional',
                toleransi_menit: 15,
              },
              {
                id: 'lvl-mgr-uji',
                nama_level: 'Manager / Supervisor',
                toleransi_menit: 30,
              },
            ];
      const nextLocations =
        data.locations.length > 0
          ? data.locations
          : [
              {
                id: 'loc-pusat-uji',
                nama_lokasi: 'Kantor Pusat',
                alamat: 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan',
                latitude: -6.225014,
                longitude: 106.809641,
                radius_meter: 150,
              },
              {
                id: 'loc-cabang-uji',
                nama_lokasi: 'Cabang Operasional',
                alamat: 'Jl. Gatot Subroto Kav. 21, Jakarta Selatan',
                latitude: -6.23142,
                longitude: 106.82195,
                radius_meter: 150,
              },
            ];
      const nextShifts =
        data.shifts.length > 0
          ? data.shifts
          : [
              {
                id: 'SHIFT-PAGI-UJI',
                nama_shift: 'Shift Pagi',
                jam_masuk: '07:00',
                jam_keluar: '15:00',
                lintas_hari: false,
                keterangan: 'Shift operasional pagi standar',
              },
              {
                id: 'SHIFT-MALAM-UJI',
                nama_shift: 'Shift Malam',
                jam_masuk: '23:00',
                jam_keluar: '07:00',
                lintas_hari: true,
                keterangan: 'Shift malam lintas hari',
              },
            ];
      const nextGroups =
        data.trackingGroups.length > 0
          ? data.trackingGroups
          : [
              {
                id: 'GRP-LAPANGAN-UJI',
                nama_group: 'Tim Operasional Lapangan',
                deskripsi:
                  'Group pemantauan GPS untuk tim operasional lapangan',
                tipe_konteks: 'attendance' as const,
                member_ids: [],
                schedule_windows: [
                  {
                    mode: 'days' as const,
                    active_days: [
                      'senin',
                      'selasa',
                      'rabu',
                      'kamis',
                      'jumat',
                    ] as DayKey[],
                    start_time: '08:00',
                    end_time: '17:00',
                    out_of_schedule_rule: 'auto_pause' as const,
                  },
                ],
              },
            ];

      const nextData: AttendanceStoreData = {
        ...data,
        levels: nextLevels,
        locations: nextLocations,
        shifts: nextShifts,
        trackingGroups: nextGroups,
      };
      setData(nextData);

      void (async () => {
        try {
          const ops: Array<(batch: WriteBatch) => void> = [];
          if (data.levels.length === 0) {
            nextLevels.forEach((l) =>
              ops.push((b) =>
                b.set(doc(db, 'levels', l.id), {
                  ...l,
                  updatedAt: serverTimestamp(),
                })
              )
            );
          }
          if (data.locations.length === 0) {
            nextLocations.forEach((loc) =>
              ops.push((b) =>
                b.set(doc(db, 'locations', loc.id), {
                  ...loc,
                  updatedAt: serverTimestamp(),
                })
              )
            );
          }
          if (data.shifts.length === 0) {
            nextShifts.forEach((sh) =>
              ops.push((b) =>
                b.set(
                  doc(db, 'shifts', sh.id),
                  stripUndefined({
                    ...sh,
                    updatedAt: serverTimestamp(),
                  })
                )
              )
            );
          }
          if (data.trackingGroups.length === 0) {
            nextGroups.forEach((grp) =>
              ops.push((b) =>
                b.set(
                  doc(db, 'tracking_groups', grp.id),
                  stripUndefined({
                    ...grp,
                    updatedAt: serverTimestamp(),
                  })
                )
              )
            );
          }
          if (ops.length > 0) {
            await commitOperationsInBatches(ops);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'levels');
        }
      })();

      showToast(
        'Master data contoh (Level, Lokasi, Shift, dan Group GPS) siap untuk uji impor.',
        'info'
      );
      return nextData;
    };

  const deleteEmployee = (employeeId: string) => {
    if (session?.userType === 'employee' && employeeId === session.userId) {
      showToast('Tidak dapat menghapus akun yang sedang aktif login.', 'error');
      return;
    }
    const target = data.employees.find((e) => e.id_karyawan === employeeId);
    setData((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id_karyawan !== employeeId),
      schedules: prev.schedules.filter((s) => s.employee_id !== employeeId),
    }));

    void (async () => {
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'employees', employeeId));
        batch.delete(doc(db, 'employees_private', employeeId));
        batch.delete(doc(db, 'schedules', employeeId));
        const idKey = await sha256Hex(employeeId.toLowerCase());
        batch.delete(doc(db, 'login_bindings', idKey));
        if (target?.email) {
          const emailKey = await sha256Hex(target.email.toLowerCase());
          batch.delete(doc(db, 'login_bindings', emailKey));
        }
        if (target?.uid) {
          batch.delete(doc(db, 'user_links', target.uid));
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `employees/${employeeId}`
        );
      }
    })();

    showToast('Data karyawan berhasil dihapus.', 'info');
  };

  const addLevel = (level: Omit<EmployeeLevel, 'id'>) => {
    const newLevel: EmployeeLevel = {
      ...level,
      id: `lvl-${Date.now().toString().slice(-5)}`,
    };
    setData((prev) => ({
      ...prev,
      levels: [...prev.levels, newLevel],
    }));
    void setDoc(doc(db, 'levels', newLevel.id), {
      ...newLevel,
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.CREATE, `levels/${newLevel.id}`)
    );
    showToast(`Level "${level.nama_level}" berhasil ditambahkan.`, 'success');
  };

  const updateLevel = (level: EmployeeLevel) => {
    setData((prev) => ({
      ...prev,
      levels: prev.levels.map((l) => (l.id === level.id ? level : l)),
    }));
    void setDoc(doc(db, 'levels', level.id), {
      ...level,
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.UPDATE, `levels/${level.id}`)
    );
    showToast(`Level "${level.nama_level}" berhasil diperbarui.`, 'success');
  };

  const deleteLevel = (levelId: string) => {
    const used = data.employees.some((e) => e.level_id === levelId);
    if (used) {
      showToast(
        'Level ini masih digunakan oleh karyawan. Ubah level karyawan terlebih dahulu.',
        'error'
      );
      return;
    }
    setData((prev) => ({
      ...prev,
      levels: prev.levels.filter((l) => l.id !== levelId),
    }));
    void deleteDoc(doc(db, 'levels', levelId)).catch((error) =>
      handleFirestoreError(error, OperationType.DELETE, `levels/${levelId}`)
    );
    showToast('Level karyawan berhasil dihapus.', 'info');
  };

  const addLocation = (
    loc: Omit<LocationPoint, 'id'>,
    assignToAllEmployees = false
  ) => {
    const newLoc: LocationPoint = {
      ...loc,
      id: `loc-${Date.now().toString().slice(-5)}`,
    };
    const affectedEmployees = assignToAllEmployees
      ? data.employees.filter(
          (emp) => !emp.allowed_location_ids.includes(newLoc.id)
        )
      : [];
    setData((prev) => ({
      ...prev,
      locations: [...prev.locations, newLoc],
      employees: assignToAllEmployees
        ? prev.employees.map((emp) => ({
            ...emp,
            allowed_location_ids: emp.allowed_location_ids.includes(newLoc.id)
              ? emp.allowed_location_ids
              : [...emp.allowed_location_ids, newLoc.id],
          }))
        : prev.employees,
    }));

    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (b) =>
            b.set(doc(db, 'locations', newLoc.id), {
              ...newLoc,
              updatedAt: serverTimestamp(),
            }),
        ];
        affectedEmployees.forEach((emp) => {
          ops.push((b) =>
            b.update(doc(db, 'employees', emp.id_karyawan), {
              allowed_location_ids: [...emp.allowed_location_ids, newLoc.id],
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `locations/${newLoc.id}`
        );
      }
    })();

    showToast(
      assignToAllEmployees
        ? `Lokasi "${loc.nama_lokasi}" ditambahkan dan diizinkan untuk semua karyawan.`
        : `Lokasi "${loc.nama_lokasi}" berhasil ditambahkan.`,
      'success'
    );
  };

  const updateLocation = (loc: LocationPoint) => {
    setData((prev) => ({
      ...prev,
      locations: prev.locations.map((l) => (l.id === loc.id ? loc : l)),
    }));
    void setDoc(doc(db, 'locations', loc.id), {
      ...loc,
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.UPDATE, `locations/${loc.id}`)
    );
    showToast(`Lokasi "${loc.nama_lokasi}" berhasil diperbarui.`, 'success');
  };

  const deleteLocation = (locationId: string) => {
    const affectedEmployees = data.employees.filter((emp) =>
      emp.allowed_location_ids.includes(locationId)
    );
    setData((prev) => ({
      ...prev,
      locations: prev.locations.filter((l) => l.id !== locationId),
      employees: prev.employees.map((emp) => ({
        ...emp,
        allowed_location_ids: emp.allowed_location_ids.filter(
          (id) => id !== locationId
        ),
      })),
    }));
    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (b) => b.delete(doc(db, 'locations', locationId)),
        ];
        affectedEmployees.forEach((emp) => {
          ops.push((b) =>
            b.update(doc(db, 'employees', emp.id_karyawan), {
              allowed_location_ids: emp.allowed_location_ids.filter(
                (id) => id !== locationId
              ),
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `locations/${locationId}`
        );
      }
    })();
    showToast('Lokasi berhasil dihapus.', 'info');
  };

  const addShift = (shift: Omit<ShiftDefinition, 'id'>) => {
    const newShift: ShiftDefinition = {
      ...shift,
      id: `SHIFT-${Date.now().toString().slice(-5)}`,
      lintas_hari: isShiftCrossDay(shift.jam_masuk, shift.jam_keluar),
    };
    setData((prev) => ({
      ...prev,
      shifts: [...prev.shifts, newShift],
    }));
    void setDoc(
      doc(db, 'shifts', newShift.id),
      stripUndefined({
        ...newShift,
        updatedAt: serverTimestamp(),
      })
    ).catch((error) =>
      handleFirestoreError(error, OperationType.CREATE, `shifts/${newShift.id}`)
    );
    showToast(`Shift "${shift.nama_shift}" berhasil ditambahkan.`, 'success');
  };

  const updateShift = (shift: ShiftDefinition) => {
    const normalized: ShiftDefinition = {
      ...shift,
      lintas_hari: isShiftCrossDay(shift.jam_masuk, shift.jam_keluar),
    };
    setData((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) => (s.id === normalized.id ? normalized : s)),
    }));
    void setDoc(
      doc(db, 'shifts', normalized.id),
      stripUndefined({
        ...normalized,
        updatedAt: serverTimestamp(),
      })
    ).catch((error) =>
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `shifts/${normalized.id}`
      )
    );
    showToast(
      `Shift "${normalized.nama_shift}" berhasil diperbarui.`,
      'success'
    );
  };

  const deleteShift = (shiftId: string) => {
    const hasShiftEmployees = data.employees.some(
      (e) => e.work_type === 'shift'
    );
    if (data.shifts.length <= 1 && hasShiftEmployees) {
      showToast(
        'Shift terakhir tidak dapat dihapus selama masih ada karyawan dengan pola kerja Shift.',
        'error'
      );
      return;
    }
    const affectedEmployees = data.employees.filter((emp) =>
      (emp.allowed_shift_ids || []).includes(shiftId)
    );
    setData((prev) => ({
      ...prev,
      shifts: prev.shifts.filter((s) => s.id !== shiftId),
      employees: prev.employees.map((emp) => ({
        ...emp,
        allowed_shift_ids: (emp.allowed_shift_ids || []).filter(
          (id) => id !== shiftId
        ),
      })),
    }));
    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (b) => b.delete(doc(db, 'shifts', shiftId)),
        ];
        affectedEmployees.forEach((emp) => {
          ops.push((b) =>
            b.update(doc(db, 'employees', emp.id_karyawan), {
              allowed_shift_ids: (emp.allowed_shift_ids || []).filter(
                (id) => id !== shiftId
              ),
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `shifts/${shiftId}`
        );
      }
    })();
    showToast('Master shift berhasil dihapus.', 'info');
  };

  const updateSchedule = (
    schedule: EmployeeSchedule,
    allowedShiftIds?: string[]
  ) => {
    const targetEmp = data.employees.find(
      (emp) => emp.id_karyawan === schedule.employee_id
    );
    const nextWorkType = schedule.tipe === 'shift' ? 'shift' : 'daily';

    setData((prev) => {
      const exists = prev.schedules.some(
        (s) => s.employee_id === schedule.employee_id
      );
      return {
        ...prev,
        schedules: exists
          ? prev.schedules.map((s) =>
              s.employee_id === schedule.employee_id ? schedule : s
            )
          : [...prev.schedules, schedule],
        employees: prev.employees.map((emp) =>
          emp.id_karyawan === schedule.employee_id
            ? {
                ...emp,
                work_type: nextWorkType,
                allowed_shift_ids:
                  allowedShiftIds !== undefined
                    ? allowedShiftIds
                    : emp.allowed_shift_ids,
              }
            : emp
        ),
      };
    });

    void (async () => {
      try {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'schedules', schedule.employee_id),
          stripUndefined({
            ...schedule,
            manager_id: targetEmp?.manager_id || '',
            updatedAt: serverTimestamp(),
          })
        );
        if (targetEmp) {
          batch.update(
            doc(db, 'employees', schedule.employee_id),
            stripUndefined({
              work_type: nextWorkType,
              allowed_shift_ids:
                allowedShiftIds !== undefined
                  ? allowedShiftIds
                  : targetEmp.allowed_shift_ids,
              updatedAt: serverTimestamp(),
            })
          );
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `schedules/${schedule.employee_id}`
        );
      }
    })();

    showToast('Jadwal & pola kerja karyawan berhasil disimpan.', 'success');
  };

  const submitFieldReport: AttendanceContextValue['submitFieldReport'] = ({
    employeeId,
    kategori,
    title,
    description,
    photo,
    photos,
    lat,
    lng,
    recipientIds = [],
  }) => {
    const emp = data.employees.find((e) => e.id_karyawan === employeeId);
    if (!emp) {
      return { ok: false, message: 'Data karyawan tidak ditemukan.' };
    }
    const rawPhotos =
      Array.isArray(photos) && photos.length > 0
        ? photos
        : photo
          ? [photo]
          : [];
    const normalizedPhotos = rawPhotos
      .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      .slice(0, 3);
    if (normalizedPhotos.length === 0) {
      return {
        ok: false,
        message: 'Minimal 1 foto bukti wajib dilampirkan.',
      };
    }
    const cleanRecipients = Array.from(
      new Set(
        recipientIds.filter(
          (id) => id && id !== employeeId && id !== emp.manager_id
        )
      )
    );
    const now = new Date();
    const tanggal = getTodayDateKey(now);
    const waktu = formatTimeHHMMSS(now);
    const newReport: FieldReport = {
      id: `REP-${Date.now()}`,
      employee_id: employeeId,
      manager_id: emp.manager_id,
      recipient_ids: cleanRecipients,
      kategori,
      title: title.trim(),
      description: description.trim(),
      photo: normalizedPhotos[0],
      photos: normalizedPhotos,
      lat,
      lng,
      tanggal,
      waktu,
      created_iso: now.toISOString(),
      status: 'Belum Dibaca',
      resolution_status: 'Terbuka',
      replies: [],
      read_by_ids: [employeeId],
    };

    setData((prev) => ({
      ...prev,
      fieldReports: [newReport, ...prev.fieldReports],
    }));

    const uid = auth.currentUser?.uid;
    if (uid) {
      void (async () => {
        try {
          const compactPhotos = await Promise.all(
            normalizedPhotos.map((p) => ensureCompactPhotoDataUrl(p, 160_000))
          );
          await setDoc(
            doc(db, 'field_reports', newReport.id),
            stripUndefined({
              ...newReport,
              photo: compactPhotos[0],
              photos: compactPhotos,
              ownerUid: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `field_reports/${newReport.id}`
          );
        }
      })();
    }

    const mgr = data.employees.find((m) => m.id_karyawan === emp.manager_id);
    let toastText = 'Laporan aktivitas berhasil disimpan.';
    if (mgr && cleanRecipients.length > 0) {
      toastText = `Laporan berhasil dikirim ke ${mgr.nama} & ${cleanRecipients.length} karyawan lainnya.`;
    } else if (mgr) {
      toastText = `Laporan berhasil dikirim ke ${mgr.nama}.`;
    } else if (cleanRecipients.length > 0) {
      toastText = `Laporan berhasil dikirim ke ${cleanRecipients.length} karyawan terpilih.`;
    }
    showToast(toastText, 'success');
    return { ok: true, message: 'Laporan berhasil dikirim.' };
  };

  const reviewFieldReport: AttendanceContextValue['reviewFieldReport'] = ({
    reportId,
    managerNote,
    markReviewed = true,
  }) => {
    const now = new Date();
    const reviewedStamp = `${getTodayDateKey(now)} ${formatTimeHHMMSS(now)}`;
    const viewerId = currentUser?.id_karyawan || currentAdmin?.id;
    const target = data.fieldReports.find((r) => r.id === reportId);

    setData((prev) => ({
      ...prev,
      fieldReports: prev.fieldReports.map((rep) => {
        if (rep.id !== reportId) return rep;
        const currentReads = rep.read_by_ids || [rep.employee_id];
        const nextReads =
          viewerId && !currentReads.includes(viewerId)
            ? [...currentReads, viewerId]
            : currentReads;
        return {
          ...rep,
          status: markReviewed ? 'Sudah Ditinjau' : rep.status,
          manager_note:
            managerNote !== undefined ? managerNote.trim() : rep.manager_note,
          reviewed_at: rep.reviewed_at || reviewedStamp,
          read_by_ids: nextReads,
        };
      }),
    }));

    if (target) {
      const currentReads = target.read_by_ids || [target.employee_id];
      const nextReads =
        viewerId && !currentReads.includes(viewerId)
          ? [...currentReads, viewerId]
          : currentReads;
      void updateDoc(
        doc(db, 'field_reports', reportId),
        stripUndefined({
          status: markReviewed ? 'Sudah Ditinjau' : target.status,
          manager_note:
            managerNote !== undefined
              ? managerNote.trim()
              : target.manager_note,
          reviewed_at: target.reviewed_at || reviewedStamp,
          read_by_ids: nextReads,
          updatedAt: serverTimestamp(),
        })
      ).catch((error) =>
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `field_reports/${reportId}`
        )
      );
    }

    if (managerNote !== undefined) {
      showToast('Tanggapan Manager berhasil disimpan.', 'success');
    }
  };

  const addFieldReportReply: AttendanceContextValue['addFieldReportReply'] = ({
    reportId,
    message,
  }) => {
    const trimmed = message.trim();
    if (!trimmed) {
      return { ok: false, message: 'Pesan balasan tidak boleh kosong.' };
    }
    const report = data.fieldReports.find((r) => r.id === reportId);
    if (!report) {
      return { ok: false, message: 'Laporan tidak ditemukan.' };
    }
    const senderId = currentUser?.id_karyawan || currentAdmin?.id;
    if (!senderId) {
      return { ok: false, message: 'Sesi pengguna tidak valid.' };
    }

    let senderName = currentAdmin?.nama || 'Pengguna';
    let senderRoleLabel = currentAdmin?.jabatan || 'Admin';
    if (currentUser) {
      senderName = currentUser.nama;
      if (report.employee_id === currentUser.id_karyawan) {
        senderRoleLabel = `${currentUser.jabatan} (Pelapor)`;
      } else if (report.manager_id === currentUser.id_karyawan) {
        senderRoleLabel = `${currentUser.jabatan} (Atasan)`;
      } else if ((report.recipient_ids || []).includes(currentUser.id_karyawan)) {
        senderRoleLabel = `${currentUser.jabatan} (Penerima)`;
      } else {
        senderRoleLabel = currentUser.jabatan;
      }
    }

    const now = new Date();
    const stamp = `${getTodayDateKey(now)} ${formatTimeHHMMSS(now)}`;
    const newReply: FieldReportReply = {
      id: `RPY-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      report_id: reportId,
      sender_id: senderId,
      sender_name: senderName,
      sender_role_label: senderRoleLabel,
      message: trimmed,
      created_at: stamp,
      created_iso: now.toISOString(),
    };

    const isManagerReplying =
      Boolean(currentUser && report.manager_id === currentUser.id_karyawan) ||
      (activeRole === 'manager' &&
        Boolean(
          currentUser &&
            data.employees.some(
              (e) =>
                e.id_karyawan === report.employee_id &&
                e.manager_id === currentUser.id_karyawan
            )
        ));

    const nextReplies = [...(report.replies || []), newReply];
    const nextStatus = isManagerReplying ? 'Sudah Ditinjau' : report.status;
    const nextReviewedAt = isManagerReplying
      ? report.reviewed_at || stamp
      : report.reviewed_at;
    const nextManagerNote =
      isManagerReplying && !report.manager_note ? trimmed : report.manager_note;

    setData((prev) => ({
      ...prev,
      fieldReports: prev.fieldReports.map((rep) => {
        if (rep.id !== reportId) return rep;
        return {
          ...rep,
          status: nextStatus,
          reviewed_at: nextReviewedAt,
          manager_note: nextManagerNote,
          replies: nextReplies,
          read_by_ids: [senderId],
        };
      }),
    }));

    void updateDoc(
      doc(db, 'field_reports', reportId),
      stripUndefined({
        status: nextStatus,
        reviewed_at: nextReviewedAt,
        manager_note: nextManagerNote,
        replies: nextReplies,
        read_by_ids: [senderId],
        updatedAt: serverTimestamp(),
      })
    ).catch((error) =>
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `field_reports/${reportId}`
      )
    );

    showToast('Balasan laporan berhasil dikirim.', 'success');
    return { ok: true, message: 'Balasan berhasil dikirim.' };
  };

  const updateFieldReportResolutionStatus: AttendanceContextValue['updateFieldReportResolutionStatus'] =
    ({ reportId, nextStatus }) => {
      const report = data.fieldReports.find((r) => r.id === reportId);
      if (!report) {
        return { ok: false, message: 'Laporan tidak ditemukan.' };
      }
      const allowed = canUserUpdateReportResolution({
        report,
        currentUser,
        currentAdmin,
        activeRole,
        employees: data.employees,
      });
      if (!allowed) {
        showToast(
          'Hanya Manager atau karyawan penerima yang dapat mengubah status penyelesaian.',
          'error'
        );
        return {
          ok: false,
          message:
            'Hanya Manager atau karyawan penerima yang dapat mengubah status penyelesaian.',
        };
      }
      if (report.resolution_status === nextStatus) {
        return { ok: true, message: 'Status penyelesaian tidak berubah.' };
      }

      const changerId = currentUser?.id_karyawan || currentAdmin?.id || 'SYS';
      const changerName =
        currentUser?.nama || currentAdmin?.nama || 'Administrator';
      const now = new Date();
      const stamp = `${getTodayDateKey(now)} ${formatTimeHHMMSS(now)}`;
      const prevStatus = report.resolution_status || 'Terbuka';

      const statusLogReply: FieldReportReply = {
        id: `RPY-STS-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        report_id: reportId,
        sender_id: changerId,
        sender_name: changerName,
        sender_role_label: 'Perubahan Status Penyelesaian',
        message: `Mengubah status penyelesaian dari "${prevStatus}" menjadi "${nextStatus}".`,
        created_at: stamp,
        created_iso: now.toISOString(),
        is_status_log: true,
      };

      const isManagerUpdating =
        Boolean(currentUser && report.manager_id === currentUser.id_karyawan) ||
        (activeRole === 'manager' &&
          Boolean(
            currentUser &&
              data.employees.some(
                (e) =>
                  e.id_karyawan === report.employee_id &&
                  e.manager_id === currentUser.id_karyawan
              )
          ));

      const nextReplies = [...(report.replies || []), statusLogReply];
      const nextReadStatus = isManagerUpdating
        ? 'Sudah Ditinjau'
        : report.status;
      const nextReviewedAt = isManagerUpdating
        ? report.reviewed_at || stamp
        : report.reviewed_at;

      setData((prev) => ({
        ...prev,
        fieldReports: prev.fieldReports.map((rep) => {
          if (rep.id !== reportId) return rep;
          return {
            ...rep,
            resolution_status: nextStatus,
            status_updated_by: changerName,
            status_updated_at: stamp,
            status: nextReadStatus,
            reviewed_at: nextReviewedAt,
            replies: nextReplies,
            read_by_ids: [changerId],
          };
        }),
      }));

      void updateDoc(
        doc(db, 'field_reports', reportId),
        stripUndefined({
          resolution_status: nextStatus,
          status_updated_by: changerName,
          status_updated_at: stamp,
          status: nextReadStatus,
          reviewed_at: nextReviewedAt,
          replies: nextReplies,
          read_by_ids: [changerId],
          updatedAt: serverTimestamp(),
        })
      ).catch((error) =>
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `field_reports/${reportId}`
        )
      );

      showToast(
        `Status penyelesaian laporan diubah menjadi "${nextStatus}".`,
        'success'
      );
      return {
        ok: true,
        message: `Status penyelesaian diubah menjadi ${nextStatus}.`,
      };
    };

  const markFieldReportRead: AttendanceContextValue['markFieldReportRead'] = (
    reportId
  ) => {
    const viewerId = currentUser?.id_karyawan || currentAdmin?.id;
    if (!viewerId) return;
    const target = data.fieldReports.find((r) => r.id === reportId);
    if (!target) return;
    const reads = target.read_by_ids || [target.employee_id];
    if (reads.includes(viewerId)) return;

    const nextReads = [...reads, viewerId];
    setData((prev) => ({
      ...prev,
      fieldReports: prev.fieldReports.map((rep) =>
        rep.id === reportId ? { ...rep, read_by_ids: nextReads } : rep
      ),
    }));

    void updateDoc(doc(db, 'field_reports', reportId), {
      read_by_ids: nextReads,
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `field_reports/${reportId}`
      )
    );
  };

  const addTrackingGroup = (group: Omit<TrackingGroup, 'id'>) => {
    const newGroup: TrackingGroup = {
      ...group,
      id: `grp-${Date.now().toString().slice(-6)}`,
    };
    setData((prev) => ({
      ...prev,
      trackingGroups: [newGroup, ...prev.trackingGroups],
    }));
    void setDoc(
      doc(db, 'tracking_groups', newGroup.id),
      stripUndefined({
        ...newGroup,
        updatedAt: serverTimestamp(),
      })
    ).catch((error) =>
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `tracking_groups/${newGroup.id}`
      )
    );
    showToast(
      `Group tracking "${group.nama_group}" berhasil dibuat.`,
      'success'
    );
  };

  const updateTrackingGroup = (group: TrackingGroup) => {
    setData((prev) => ({
      ...prev,
      trackingGroups: prev.trackingGroups.map((g) =>
        g.id === group.id ? group : g
      ),
    }));
    void setDoc(
      doc(db, 'tracking_groups', group.id),
      stripUndefined({
        ...group,
        updatedAt: serverTimestamp(),
      })
    ).catch((error) =>
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `tracking_groups/${group.id}`
      )
    );
    showToast(`Group "${group.nama_group}" berhasil diperbarui.`, 'success');
  };

  const deleteTrackingGroup = (groupId: string) => {
    const affectedAdmins = data.adminUsers.filter((adm) =>
      (adm.monitored_group_ids || []).includes(groupId)
    );
    const affectedEmployees = data.employees.filter((emp) =>
      (emp.monitored_group_ids || []).includes(groupId)
    );
    setData((prev) => ({
      ...prev,
      trackingGroups: prev.trackingGroups.filter((g) => g.id !== groupId),
      adminUsers: prev.adminUsers.map((adm) => ({
        ...adm,
        monitored_group_ids: (adm.monitored_group_ids || []).filter(
          (id) => id !== groupId
        ),
      })),
      employees: prev.employees.map((emp) => ({
        ...emp,
        monitored_group_ids: (emp.monitored_group_ids || []).filter(
          (id) => id !== groupId
        ),
      })),
    }));
    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [
          (b) => b.delete(doc(db, 'tracking_groups', groupId)),
        ];
        if (currentAdmin?.role === 'admin') {
          affectedAdmins.forEach((adm) => {
            ops.push((b) =>
              b.update(doc(db, 'admin_users', adm.id), {
                monitored_group_ids: (adm.monitored_group_ids || []).filter(
                  (id) => id !== groupId
                ),
                updatedAt: serverTimestamp(),
              })
            );
          });
        }
        affectedEmployees.forEach((emp) => {
          ops.push((b) =>
            b.update(doc(db, 'employees', emp.id_karyawan), {
              monitored_group_ids: (emp.monitored_group_ids || []).filter(
                (id) => id !== groupId
              ),
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `tracking_groups/${groupId}`
        );
      }
    })();
    showToast('Group tracking berhasil dihapus.', 'info');
  };

  const recordGpsTrackPoint: AttendanceContextValue['recordGpsTrackPoint'] = ({
    employeeId,
    latitude,
    longitude,
    accuracy,
    source,
    eventId,
    outOfSchedule = false,
    customDate,
  }) => {
    const now = customDate || new Date();
    const point: GpsTrackPoint = {
      id: `TRK-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employee_id: employeeId,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      accuracy: Math.round(accuracy || 12),
      tanggal: getTodayDateKey(now),
      waktu: formatTimeHHMMSS(now),
      timestamp: now.toISOString(),
      source,
      event_id: eventId,
      out_of_schedule: outOfSchedule,
      schedule_label: outOfSchedule ? 'Di Luar Jadwal' : 'Sesuai Jadwal',
    };

    setData((prev) => ({
      ...prev,
      gpsTracks: [...prev.gpsTracks, point],
    }));

    const uid = auth.currentUser?.uid;
    const emp = data.employees.find((e) => e.id_karyawan === employeeId);
    if (uid) {
      void setDoc(
        doc(db, 'gps_tracks', point.id),
        stripUndefined({
          ...point,
          ownerUid: uid,
          manager_id: emp?.manager_id || '',
          createdAt: serverTimestamp(),
        })
      ).catch((error) =>
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `gps_tracks/${point.id}`
        )
      );
    }

    return point;
  };

  const setEmployeesGpsTracked = (employeeIds: string[], tracked: boolean) => {
    const idSet = new Set(employeeIds);
    setData((prev) => ({
      ...prev,
      employees: prev.employees.map((emp) =>
        idSet.has(emp.id_karyawan) ? { ...emp, is_gps_tracked: tracked } : emp
      ),
    }));
    void (async () => {
      try {
        const ops: Array<(batch: WriteBatch) => void> = [];
        employeeIds.forEach((id) => {
          ops.push((b) =>
            b.update(doc(db, 'employees', id), {
              is_gps_tracked: tracked,
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitOperationsInBatches(ops);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'employees');
      }
    })();
  };

  const updateGpsAdaptiveConfig = (cfg: GpsAdaptiveConfig) => {
    const normalized = normalizeGpsAdaptiveConfig(cfg);
    setData((prev) => ({
      ...prev,
      gpsAdaptiveConfig: normalized,
    }));
    void setDoc(doc(db, 'system', 'config'), {
      ...normalized,
      updatedAt: serverTimestamp(),
    }).catch((error) =>
      handleFirestoreError(error, OperationType.UPDATE, 'system/config')
    );
    showToast(
      `Pengaturan GPS adaptif disimpan (${normalized.movingIntervalSec} dtk gerak / ${normalized.stationaryIntervalSec} dtk diam / ambang ${normalized.distanceThresholdMeters} m).`,
      'success'
    );
  };

  const setTrackingIntervalSec = (sec: number) => {
    const normalized = normalizeGpsAdaptiveConfig({
      ...gpsAdaptiveConfig,
      movingIntervalSec: sec,
    });
    setData((prev) => ({
      ...prev,
      gpsAdaptiveConfig: normalized,
    }));
    if (currentAdmin?.role === 'admin' || activeRole === 'gps_admin') {
      void setDoc(doc(db, 'system', 'config'), {
        ...normalized,
        updatedAt: serverTimestamp(),
      }).catch((error) =>
        handleFirestoreError(error, OperationType.UPDATE, 'system/config')
      );
    }
  };

  // Sinkronkan referensi titik valid terakhir milik user saat ini
  useEffect(() => {
    if (!currentUser) {
      lastValidSentRef.current = null;
      setLastGpsDistanceDeltaM(null);
      setLastGpsError(null);
      setGpsMotionState('moving');
      return;
    }
    const todayTracks = data.gpsTracks
      .filter(
        (t) =>
          t.employee_id === currentUser.id_karyawan && t.tanggal === todayKey
      )
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const latest = todayTracks[todayTracks.length - 1];
    if (latest) {
      const existingRef = lastValidSentRef.current;
      if (
        !existingRef ||
        existingRef.employeeId !== currentUser.id_karyawan ||
        new Date(latest.timestamp).getTime() >= existingRef.timestampMs
      ) {
        lastValidSentRef.current = {
          employeeId: currentUser.id_karyawan,
          lat: latest.latitude,
          lng: latest.longitude,
          timestampMs: new Date(latest.timestamp).getTime(),
          waktu: latest.waktu,
          statusKey: `${latest.source}:${latest.event_id || ''}:${
            latest.out_of_schedule ? 'out' : 'in'
          }`,
        };
      }
    } else if (
      lastValidSentRef.current?.employeeId !== currentUser.id_karyawan
    ) {
      lastValidSentRef.current = null;
    }
  }, [currentUser?.id_karyawan, data.gpsTracks, todayKey]);

  // Evaluasi jarak perpindahan, hindari duplikasi, & simpan titik GPS adaptif
  const evaluateAndRecordAdaptivePoint = useCallback(
    (params: {
      latitude: number;
      longitude: number;
      accuracy: number;
      isAuto: boolean;
      messagePrefix?: string;
    }): {
      ok: boolean;
      skipped?: boolean;
      moved: boolean;
      nextMotionState: 'moving' | 'stationary';
      message: string;
      point?: GpsTrackPoint;
    } => {
      if (!currentUser?.is_gps_tracked) {
        return {
          ok: false,
          moved: false,
          nextMotionState: gpsMotionState,
          message:
            'Akun ini tidak terdaftar dalam pelacakan GPS karyawan tertentu.',
        };
      }
      if (!activeTrackingContext) {
        return {
          ok: false,
          moved: false,
          nextMotionState: gpsMotionState,
          message:
            'Tracking GPS hanya aktif saat Anda sedang Check-In atau mengikuti Event aktif.',
        };
      }
      if (params.isAuto && !isTrackingActiveRef.current) {
        return {
          ok: false,
          skipped: true,
          moved: false,
          nextMotionState: gpsMotionState,
          message: 'Sesi pelacakan GPS sudah berhenti.',
        };
      }

      const refNow = new Date();
      const schedEval = evaluateEmployeeTrackingSchedule(
        currentUser.id_karyawan,
        data.trackingGroups,
        {
          source: activeTrackingContext.source,
          eventId: activeTrackingContext.eventId,
        },
        refNow
      );

      if (schedEval.status === 'paused_out_of_schedule') {
        return {
          ok: false,
          skipped: true,
          moved: false,
          nextMotionState: gpsMotionState,
          message: schedEval.message,
        };
      }

      const outOfSchedule = schedEval.isOutOfSchedule;
      const roundedLat = Number(params.latitude.toFixed(6));
      const roundedLng = Number(params.longitude.toFixed(6));
      const waktu = formatTimeHHMMSS(refNow);
      const statusKey = `${activeTrackingContext.source}:${
        activeTrackingContext.eventId || ''
      }:${outOfSchedule ? 'out' : 'in'}`;

      const prevRef =
        lastValidSentRef.current?.employeeId === currentUser.id_karyawan
          ? lastValidSentRef.current
          : null;

      let distM: number | null = null;
      let moved = true;
      if (prevRef) {
        distM = calculateHaversineDistanceMeters(
          prevRef.lat,
          prevRef.lng,
          roundedLat,
          roundedLng
        );
        moved = distM > gpsAdaptiveConfig.distanceThresholdMeters;

        const sameCoord =
          roundedLat === prevRef.lat && roundedLng === prevRef.lng;
        const sameTimeAndStatus =
          waktu === prevRef.waktu && statusKey === prevRef.statusKey;
        const rapidSameAutoSpot =
          params.isAuto &&
          distM <= 0.5 &&
          statusKey === prevRef.statusKey &&
          Date.now() - prevRef.timestampMs < 10_000;

        if ((sameCoord && sameTimeAndStatus) || rapidSameAutoSpot) {
          const retainedState = moved ? 'moving' : 'stationary';
          setGpsMotionState(retainedState);
          setLastGpsDistanceDeltaM(Math.round(distM));
          return {
            ok: true,
            skipped: true,
            moved,
            nextMotionState: retainedState,
            message:
              'Koordinat, waktu, dan status tidak berubah — pengiriman duplikat dilewati.',
          };
        }
      }

      const nextMotionState: 'moving' | 'stationary' = moved
        ? 'moving'
        : 'stationary';
      const point = recordGpsTrackPoint({
        employeeId: currentUser.id_karyawan,
        latitude: roundedLat,
        longitude: roundedLng,
        accuracy: params.accuracy || 12,
        source: activeTrackingContext.source,
        eventId: activeTrackingContext.eventId,
        outOfSchedule,
      });

      lastValidSentRef.current = {
        employeeId: currentUser.id_karyawan,
        lat: roundedLat,
        lng: roundedLng,
        timestampMs: Date.now(),
        waktu: point.waktu,
        statusKey,
      };
      setGpsMotionState(nextMotionState);
      setLastGpsDistanceDeltaM(distM !== null ? Math.round(distM) : null);
      setLastGpsError(null);

      const labelSuffix = outOfSchedule ? ' (Di Luar Jadwal)' : '';
      const modeLabel = moved
        ? `Mode Gerak (${gpsAdaptiveConfig.movingIntervalSec} dtk)`
        : `Mode Diam (${gpsAdaptiveConfig.stationaryIntervalSec} dtk)`;

      return {
        ok: true,
        moved,
        nextMotionState,
        message: `${
          params.messagePrefix || 'Titik GPS dikirim'
        } pukul ${point.waktu}${labelSuffix} · ${modeLabel}.`,
        point,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      currentUser,
      activeTrackingContext,
      data.trackingGroups,
      gpsAdaptiveConfig.distanceThresholdMeters,
      gpsAdaptiveConfig.movingIntervalSec,
      gpsAdaptiveConfig.stationaryIntervalSec,
      gpsMotionState,
    ]
  );

  const sendCurrentGpsPoint: AttendanceContextValue['sendCurrentGpsPoint'] =
    async () => {
      if (!currentUser?.is_gps_tracked) {
        return {
          ok: false,
          message:
            'Akun ini tidak terdaftar dalam pelacakan GPS karyawan tertentu.',
        };
      }
      if (!activeTrackingContext) {
        return {
          ok: false,
          message:
            'Tracking GPS hanya aktif saat Anda sedang Check-In atau mengikuti Event aktif.',
        };
      }

      const schedEval = evaluateEmployeeTrackingSchedule(
        currentUser.id_karyawan,
        data.trackingGroups,
        {
          source: activeTrackingContext.source,
          eventId: activeTrackingContext.eventId,
        },
        new Date()
      );

      if (schedEval.status === 'paused_out_of_schedule') {
        return {
          ok: false,
          message: schedEval.message,
        };
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const msg =
          'Perangkat atau browser ini tidak mendukung Geolocation GPS.';
        setLastGpsError(msg);
        return { ok: false, message: msg };
      }

      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const res = evaluateAndRecordAdaptivePoint({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy || 12,
              isAuto: false,
              messagePrefix: 'Titik GPS langsung dikirim',
            });
            resolve({ ok: res.ok, message: res.message, point: res.point });
          },
          (err) => {
            const msg =
              err.code === 1
                ? 'Izin lokasi GPS ditolak browser. Aktifkan izin lokasi untuk mengirim koordinat GPS.'
                : 'Gagal membaca sinyal GPS perangkat. Pastikan GPS aktif dan coba lagi.';
            setLastGpsError(msg);
            resolve({ ok: false, message: msg });
          },
          { enableHighAccuracy: true, timeout: 8000 }
        );
      });
    };

  // Simpan referensi siklus adaptif terbaru agar timer & watchPosition bebas stale closure
  const adaptiveRunnerRef = useRef<{
    pollAndSchedule: () => Promise<void>;
    handleWatchPosition: (pos: GeolocationPosition) => void;
    handleWatchError: (err: GeolocationPositionError) => void;
    scheduleNext: (delaySec: number) => void;
  } | null>(null);

  adaptiveRunnerRef.current = {
    scheduleNext: (delaySec: number) => {
      if (gpsLoopTimeoutRef.current !== null) {
        window.clearTimeout(gpsLoopTimeoutRef.current);
        gpsLoopTimeoutRef.current = null;
      }
      if (!isTrackingActiveRef.current) return;
      const safeSec = Math.max(10, delaySec);
      gpsLoopTimeoutRef.current = window.setTimeout(() => {
        void adaptiveRunnerRef.current?.pollAndSchedule();
      }, safeSec * 1000);
    },
    pollAndSchedule: async () => {
      if (
        !isTrackingActiveRef.current ||
        !currentUser ||
        !activeTrackingContext
      ) {
        stopAllGpsTracking();
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setLastGpsError(
          'Browser atau perangkat ini tidak mendukung Geolocation GPS otomatis.'
        );
        const retryDelay =
          gpsMotionState === 'moving'
            ? gpsAdaptiveConfig.movingIntervalSec
            : gpsAdaptiveConfig.stationaryIntervalSec;
        adaptiveRunnerRef.current?.scheduleNext(retryDelay);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!isTrackingActiveRef.current) return;
          const res = evaluateAndRecordAdaptivePoint({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy || 12,
            isAuto: true,
          });
          const nextDelay =
            res.nextMotionState === 'moving'
              ? gpsAdaptiveConfig.movingIntervalSec
              : gpsAdaptiveConfig.stationaryIntervalSec;
          adaptiveRunnerRef.current?.scheduleNext(nextDelay);
        },
        (err) => {
          if (!isTrackingActiveRef.current) return;
          const errMsg =
            err.code === 1
              ? 'Izin lokasi GPS belum diberikan browser. Siklus otomatis tetap siaga selama status Check-In.'
              : 'Sinyal GPS perangkat sementara tidak terbaca. Mencoba ulang otomatis pada siklus berikutnya.';
          setLastGpsError(errMsg);
          const retryDelay =
            gpsMotionState === 'moving'
              ? gpsAdaptiveConfig.movingIntervalSec
              : gpsAdaptiveConfig.stationaryIntervalSec;
          adaptiveRunnerRef.current?.scheduleNext(retryDelay);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    },
    handleWatchPosition: (pos: GeolocationPosition) => {
      if (!isTrackingActiveRef.current || !currentUser) {
        stopAllGpsTracking();
        return;
      }
      const prev = lastValidSentRef.current;
      if (!prev || prev.employeeId !== currentUser.id_karyawan) return;

      const distM = calculateHaversineDistanceMeters(
        prev.lat,
        prev.lng,
        pos.coords.latitude,
        pos.coords.longitude
      );
      setLastGpsDistanceDeltaM(Math.round(distM));

      if (distM > gpsAdaptiveConfig.distanceThresholdMeters) {
        const nowMs = Date.now();
        if (nowMs - lastWatchTriggerMsRef.current < 5000) return;
        lastWatchTriggerMsRef.current = nowMs;

        const res = evaluateAndRecordAdaptivePoint({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 12,
          isAuto: true,
        });
        if (res.ok && !res.skipped) {
          adaptiveRunnerRef.current?.scheduleNext(
            gpsAdaptiveConfig.movingIntervalSec
          );
        }
      }
    },
    handleWatchError: (err: GeolocationPositionError) => {
      if (!isTrackingActiveRef.current) return;
      if (err.code === 1) {
        setLastGpsError(
          'Akses lokasi GPS ditolak browser. Aktifkan izin lokasi pada pengaturan browser agar pelacakan GPS berjalan.'
        );
      } else {
        setLastGpsError(
          'Pemantauan perpindahan lokasi sempat terganggu. Siklus interval otomatis tetap berjalan.'
        );
      }
    },
  };

  // Pengiriman titik GPS adaptif otomatis saat karyawan aktif hadir / mengikuti event & sesuai jadwal
  useEffect(() => {
    if (
      !isTrackingEligible ||
      !trackingEnabled ||
      !currentUser ||
      !activeTrackingContext ||
      employeeScheduleEvaluation?.status === 'paused_out_of_schedule'
    ) {
      stopAllGpsTracking();
      return;
    }

    isTrackingActiveRef.current = true;
    const initialDelay =
      gpsMotionState === 'moving'
        ? gpsAdaptiveConfig.movingIntervalSec
        : gpsAdaptiveConfig.stationaryIntervalSec;
    adaptiveRunnerRef.current?.scheduleNext(initialDelay);

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      gpsWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => adaptiveRunnerRef.current?.handleWatchPosition(pos),
        (err) => adaptiveRunnerRef.current?.handleWatchError(err),
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
      );
    }

    return () => {
      stopAllGpsTracking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isTrackingEligible,
    trackingEnabled,
    gpsAdaptiveConfig.movingIntervalSec,
    gpsAdaptiveConfig.stationaryIntervalSec,
    gpsAdaptiveConfig.distanceThresholdMeters,
    employeeScheduleEvaluation?.status,
    currentUser?.id_karyawan,
    activeTrackingContext?.source,
    activeTrackingContext?.eventId,
    stopAllGpsTracking,
  ]);

  return (
    <AttendanceContext.Provider
      value={{
        data,
        isCheckingSystemSetup,
        systemInitialized,
        currentUser,
        currentAdmin,
        activeRole,
        login,
        loginWithGoogle,
        logout,
        setActiveRole,
        initializeMasterAdmin,
        bootstrapDefaultSystem,
        seedSpecialMasterData,
        ensureBootstrapAdminAndMasterData,
        resetDefaultAdminPassword,
        clearCompanyData,
        lastLoadedPreset,
        loadDemoPreset,
        resetToStandardBootstrap,
        toastMessage,
        showToast,
        photoPreview,
        setPhotoPreview,
        submitRegularCheckIn,
        submitRegularCheckOut,
        submitLeaveStatus,
        verifyDinasLuar,
        submitEventAttendance,
        addEvent,
        updateEvent,
        deleteEvent,
        updateEventParticipants,
        addAdminUser,
        updateAdminUser,
        deleteAdminUser,
        addEmployee,
        updateEmployee,
        bulkImportEmployees,
        prepareMasterDataForImportTest,
        deleteEmployee,
        addLevel,
        updateLevel,
        deleteLevel,
        addLocation,
        updateLocation,
        deleteLocation,
        addShift,
        updateShift,
        deleteShift,
        updateSchedule,
        submitFieldReport,
        reviewFieldReport,
        addFieldReportReply,
        updateFieldReportResolutionStatus,
        markFieldReportRead,
        addTrackingGroup,
        updateTrackingGroup,
        deleteTrackingGroup,
        recordGpsTrackPoint,
        trackingEnabled,
        setTrackingEnabled,
        trackingIntervalSec: activeGpsIntervalSec,
        setTrackingIntervalSec,
        gpsAdaptiveConfig,
        updateGpsAdaptiveConfig,
        gpsMotionState,
        activeGpsIntervalSec,
        lastGpsDistanceDeltaM,
        lastGpsError,
        hasCheckedOutToday,
        isTrackingEligible,
        activeTrackingContext,
        employeeScheduleEvaluation,
        sendCurrentGpsPoint,
        setEmployeesGpsTracked,
      }}
    >
      {children}
    </AttendanceContext.Provider>
  );
};

export function useAttendance(): AttendanceContextValue {
  const ctx = useContext(AttendanceContext);
  if (!ctx) {
    throw new Error('useAttendance must be used within AttendanceProvider');
  }
  return ctx;
}
