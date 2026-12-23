'use client';

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Globe,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import AdminCertificatePanel from '@/components/AdminCertificatePanel';
import AdminReportPanel from '@/components/AdminReportPanel';
import AdminWhatsappPanel from '@/components/AdminWhatsappPanel';
import { CourseLogoBar } from '@/components/CourseLogoBar';
import { INFO_BOX_ICON_OPTIONS, InfoBoxIcon } from '@/components/InfoBoxIcon';
import { resolveDepartmentDisplay, t } from '@/lib/i18n';
import { resizeImageFileToDataUrl } from '@/lib/image-utils';
import { formatTimeShort, toAsciiDigits } from '@/lib/kurdish-helpers';
import { downloadCsvFile, type MatrixEmployeeRow } from '@/lib/report-export';
import type {
  AttendanceLogItem,
  AttendanceStatus,
  CourseExtraInfoBox,
  CourseLogoItem,
  CourseRecord,
  CourseSessionAdmin,
  DepartmentItem,
  InfoBoxIconName,
  Lang,
} from '@/lib/types';

interface SessionState {
  authenticated: boolean;
  setupRequired: boolean;
  envPasswordManaged: boolean;
  adminName: string;
  organizationNameKu: string;
  organizationNameEn: string;
  siteUrl?: string;
  vercelUrl?: string;
  isLocalEnvironment?: boolean;
  defaultLiveSyncUrl?: string;
}

interface AdminCourseBundle {
  course: CourseRecord;
  sessions: CourseSessionAdmin[];
  stats: {
    totalCheckins: number;
    uniqueEmployees: number;
  };
}

interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  role: 'super_admin' | 'admin';
  is_active: boolean;
  created_at: string;
}

type AdminTab =
  | 'overview'
  | 'reports'
  | 'certificates'
  | 'whatsapp'
  | 'qr'
  | 'settings'
  | 'security';

const LANG_STORAGE_KEY = 'ta_lang_v1';

export default function AdminDashboard() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('ku');
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  // Dashboard data
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [courses, setCourses] = useState<AdminCourseBundle[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [attendanceSessions, setAttendanceSessions] = useState<CourseSessionAdmin[]>([]);
  const [logs, setLogs] = useState<AttendanceLogItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [liveSync, setLiveSync] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  // Overview filters
  const [overviewMode, setOverviewMode] = useState<'matrix' | 'logs'>('matrix');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDay, setFilterDay] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterDept, setFilterDept] = useState<string>('all');

  // QR studio state
  const originUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ''
  );
  const [qrTargetMode, setQrTargetMode] = useState<'course' | 'root'>('course');
  const [qrDayFilter, setQrDayFilter] = useState<string>('auto');
  const [qrSvg, setQrSvg] = useState('');
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Course editor draft
  const [draftCourse, setDraftCourse] = useState<CourseRecord | null>(null);
  const [draftSessions, setDraftSessions] = useState<CourseSessionAdmin[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  // Modals
  const [showNewCourseModal, setShowNewCourseModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);

  // New Course modal form
  const [ncTitleKu, setNcTitleKu] = useState('');
  const [ncTitleEn, setNcTitleEn] = useState('');
  const [ncLocationKu, setNcLocationKu] = useState('هۆڵی سەرەکی کۆنفرانس');
  const [ncLocationEn, setNcLocationEn] = useState('');
  const [ncInstructor, setNcInstructor] = useState('');
  const [ncInstructorEn, setNcInstructorEn] = useState('');
  const [ncStartDate, setNcStartDate] = useState('');
  const [ncDaysCount, setNcDaysCount] = useState(3);
  const [ncStartTime, setNcStartTime] = useState('09:00');
  const [ncEndTime, setNcEndTime] = useState('13:00');
  const [ncGrace, setNcGrace] = useState(15);
  const [ncSetDefault, setNcSetDefault] = useState(true);
  const [ncOnlyDay1Active, setNcOnlyDay1Active] = useState(true);
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [activatingSessionId, setActivatingSessionId] = useState<string | null>(null);

  // Manual check-in modal form
  const [mcSessionId, setMcSessionId] = useState('');
  const [mcFullName, setMcFullName] = useState('');
  const [mcDept, setMcDept] = useState('');
  const [mcPhone, setMcPhone] = useState('');
  const [mcCode, setMcCode] = useState('');
  const [mcStatus, setMcStatus] = useState<AttendanceStatus>('on_time');
  const [mcMinutesLate, setMcMinutesLate] = useState(0);
  const [mcNotes, setMcNotes] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  // Security tab form
  const [secAdminName, setSecAdminName] = useState('');
  const [secOrgKu, setSecOrgKu] = useState('');
  const [secOrgEn, setSecOrgEn] = useState('');
  const [secCurrentPassword, setSecCurrentPassword] = useState('');
  const [secNewPassword, setSecNewPassword] = useState('');
  const [savingSecurity, setSavingSecurity] = useState(false);

  // Admin users management
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminDisplayName, setNewAdminDisplayName] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [addingAdminUser, setAddingAdminUser] = useState(false);

  // Departments management
  const [departmentsList, setDepartmentsList] = useState<DepartmentItem[]>([]);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptNameEn, setNewDeptNameEn] = useState('');
  const [savingDept, setSavingDept] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editingDeptNameEn, setEditingDeptNameEn] = useState('');
  const [updatingDeptId, setUpdatingDeptId] = useState<string | null>(null);

  // Vercel domain & hero branding draft helpers
  const [siteUrlDraft, setSiteUrlDraft] = useState('');
  const [savingSiteUrl, setSavingSiteUrl] = useState(false);
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);

  // Local-only live sync panel state
  const [syncLiveUrl, setSyncLiveUrl] = useState('https://registration-gray-ten.vercel.app');
  const [syncLiveUser, setSyncLiveUser] = useState('admin');
  const [syncLivePassword, setSyncLivePassword] = useState('');
  const [syncingLive, setSyncingLive] = useState(false);
  const [showLiveSyncBox, setShowLiveSyncBox] = useState(false);
  const [liveSyncError, setLiveSyncError] = useState('');

  const dict = t(lang);
  const isRtl = lang === 'ku';

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(LANG_STORAGE_KEY);
        if (saved === 'ku' || saved === 'en') setLang(saved);
      } catch {
        // ignore
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  const toggleLang = () => {
    const next: Lang = lang === 'ku' ? 'en' : 'ku';
    setLang(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const fetchSession = useCallback(async () => {
    setLoadingSession(true);
    try {
      const res = await fetch('/api/admin/session', { cache: 'no-store' });
      const json = (await res.json()) as SessionState;
      setSessionState(json);
      setSecAdminName(json.adminName);
      setSecOrgKu(json.organizationNameKu);
      setSecOrgEn(json.organizationNameEn);
      setSiteUrlDraft(json.siteUrl || json.vercelUrl || '');
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSession(false);
    }
  }, []);

  const fetchCoursesAndAttendance = useCallback(
    async (preferCourseId?: string) => {
      setLoadingData(true);
      try {
        const res = await fetch('/api/admin/courses', { cache: 'no-store' });
        if (!res.ok) return;
        const json = (await res.json()) as { courses: AdminCourseBundle[] };
        setCourses(json.courses);

        const targetId =
          preferCourseId ||
          selectedCourseId ||
          json.courses.find((c) => c.course.is_default)?.course.id ||
          json.courses[0]?.course.id ||
          '';

        if (targetId) {
          setSelectedCourseId(targetId);
          const attRes = await fetch(
            `/api/admin/attendance?courseId=${encodeURIComponent(targetId)}`,
            { cache: 'no-store' }
          );
          if (attRes.ok) {
            const attJson = (await attRes.json()) as {
              course: CourseRecord;
              sessions: CourseSessionAdmin[];
              logs: AttendanceLogItem[];
            };
            setAttendanceSessions(attJson.sessions);
            setLogs(attJson.logs);
            setDraftCourse(attJson.course);
            setDraftSessions(attJson.sessions);
            if (attJson.sessions[0]) {
              setMcSessionId(attJson.sessions[0].id);
            }
          }
        }
      } finally {
        setLoadingData(false);
      }
    },
    [selectedCourseId]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch('/api/admin/session', { cache: 'no-store' });
        const json = (await res.json()) as SessionState;
        if (!active) return;
        if (!json.authenticated) {
          router.replace('/admin/login');
          return;
        }
        setSessionState(json);
        setSecAdminName(json.adminName);
        setSecOrgKu(json.organizationNameKu);
        setSecOrgEn(json.organizationNameEn);
        setSiteUrlDraft(json.siteUrl || json.vercelUrl || '');
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoadingSession(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!sessionState?.authenticated) return;
    let active = true;
    async function loadInitial() {
      try {
        const [res, usersRes, deptsRes] = await Promise.all([
          fetch('/api/admin/courses', { cache: 'no-store' }),
          fetch('/api/admin/users', { cache: 'no-store' }),
          fetch('/api/admin/departments', { cache: 'no-store' }),
        ]);
        if (usersRes.ok && active) {
          const usersJson = (await usersRes.json()) as { users: AdminUserRow[] };
          setAdminUsers(usersJson.users || []);
        }
        if (deptsRes.ok && active) {
          const deptsJson = (await deptsRes.json()) as {
            departments: DepartmentItem[];
          };
          setDepartmentsList(deptsJson.departments || []);
        }
        if (!res.ok || !active) return;
        const json = (await res.json()) as { courses: AdminCourseBundle[] };
        if (!active) return;
        setCourses(json.courses);

        const targetId =
          json.courses.find((c) => c.course.is_default)?.course.id ||
          json.courses[0]?.course.id ||
          '';

        if (targetId) {
          setSelectedCourseId(targetId);
          const attRes = await fetch(
            `/api/admin/attendance?courseId=${encodeURIComponent(targetId)}`,
            { cache: 'no-store' }
          );
          if (attRes.ok && active) {
            const attJson = (await attRes.json()) as {
              course: CourseRecord;
              sessions: CourseSessionAdmin[];
              logs: AttendanceLogItem[];
            };
            setAttendanceSessions(attJson.sessions);
            setLogs(attJson.logs);
            setDraftCourse(attJson.course);
            setDraftSessions(attJson.sessions);
            if (attJson.sessions[0]) {
              setMcSessionId(attJson.sessions[0].id);
            }
          }
        }
      } catch (err) {
        console.error(err);
      }
    }
    void loadInitial();
    return () => {
      active = false;
    };
  }, [sessionState?.authenticated]);

  // Live Auto-Sync: reflect new employee QR check-ins immediately without manual refresh
  useEffect(() => {
    if (!sessionState?.authenticated || !selectedCourseId || !liveSync || activeTab !== 'overview') {
      return;
    }

    let cancelled = false;
    const syncNow = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(
          `/api/admin/attendance?courseId=${encodeURIComponent(selectedCourseId)}`,
          { cache: 'no-store' }
        );
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          course: CourseRecord;
          sessions: CourseSessionAdmin[];
          logs: AttendanceLogItem[];
        };
        if (cancelled) return;
        setAttendanceSessions(json.sessions);
        setLogs(json.logs);
      } catch {
        // ignore transient polling errors
      }
    };

    const timer = setInterval(syncNow, 3500);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNow();
    };
    document.addEventListener('visibilitychange', onVisible);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('ta_attendance_sync');
      bc.onmessage = () => {
        void syncNow();
      };
    } catch {
      // ignore if BroadcastChannel unsupported
    }

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      try {
        bc?.close();
      } catch {
        // ignore
      }
    };
  }, [sessionState?.authenticated, selectedCourseId, liveSync, activeTab]);

  const handleSelectCourse = async (courseId: string) => {
    setSelectedCourseId(courseId);
    setLoadingData(true);
    try {
      const attRes = await fetch(
        `/api/admin/attendance?courseId=${encodeURIComponent(courseId)}`,
        { cache: 'no-store' }
      );
      if (attRes.ok) {
        const attJson = (await attRes.json()) as {
          course: CourseRecord;
          sessions: CourseSessionAdmin[];
          logs: AttendanceLogItem[];
        };
        setAttendanceSessions(attJson.sessions);
        setLogs(attJson.logs);
        setDraftCourse(attJson.course);
        setDraftSessions(attJson.sessions);
        if (attJson.sessions[0]) setMcSessionId(attJson.sessions[0].id);
      }
    } finally {
      setLoadingData(false);
    }
  };

  const selectedCourseBundle = useMemo(
    () => courses.find((c) => c.course.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const effectiveBaseOrigin = (sessionState?.vercelUrl || originUrl || '').replace(/\/+$/, '');

  const qrUrl = useMemo(() => {
    if (!effectiveBaseOrigin || !selectedCourseBundle) return '';
    const base =
      qrTargetMode === 'root' && selectedCourseBundle.course.is_default
        ? `${effectiveBaseOrigin}/`
        : `${effectiveBaseOrigin}/c/${selectedCourseBundle.course.slug}`;
    if (qrDayFilter !== 'auto') {
      return `${base}?day=${qrDayFilter}`;
    }
    return base;
  }, [effectiveBaseOrigin, selectedCourseBundle, qrTargetMode, qrDayFilter]);

  useEffect(() => {
    if (!qrUrl) return;
    let active = true;
    Promise.all([
      QRCode.toString(qrUrl, {
        type: 'svg',
        margin: 2,
        width: 512,
        color: { dark: '#0f172a', light: '#ffffff' },
      }),
      QRCode.toDataURL(qrUrl, {
        margin: 2,
        width: 1024,
        color: { dark: '#0f172a', light: '#ffffff' },
      }),
    ])
      .then(([svg, png]) => {
        if (!active) return;
        setQrSvg(svg);
        setQrPngUrl(png);
      })
      .catch(console.error);
    return () => {
      active = false;
    };
  }, [qrUrl]);

  // Build Per-Employee Matrix
  const matrixRows = useMemo<MatrixEmployeeRow[]>(() => {
    const map = new Map<string, MatrixEmployeeRow>();
    for (const log of logs) {
      let entry = map.get(log.employee_id);
      if (!entry) {
        entry = {
          employeeId: log.employee_id,
          fullName: log.full_name,
          department: log.department,
          phone: log.phone,
          employeeCode: log.employee_code,
          jobTitle: log.job_title,
          bySessionId: new Map(),
          attendedCount: 0,
        };
        map.set(log.employee_id, entry);
      }
      if (!entry.bySessionId.has(log.session_id)) {
        entry.bySessionId.set(log.session_id, log);
        entry.attendedCount += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.fullName.localeCompare(b.fullName, 'ar')
    );
  }, [logs]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const log of logs) {
      if (log.department) set.add(log.department);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredMatrix = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matrixRows.filter((row) => {
      if (filterDept !== 'all' && row.department !== filterDept) return false;
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.department.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q) ||
        (row.employeeCode || '').toLowerCase().includes(q)
      );
    });
  }, [matrixRows, filterDept, searchQuery]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (filterDay !== 'all' && String(log.day_number) !== filterDay) return false;
      if (filterStatus !== 'all' && log.status !== filterStatus) return false;
      if (filterDept !== 'all' && log.department !== filterDept) return false;
      if (!q) return true;
      return (
        log.full_name.toLowerCase().includes(q) ||
        log.department.toLowerCase().includes(q) ||
        log.phone.toLowerCase().includes(q) ||
        (log.employee_code || '').toLowerCase().includes(q)
      );
    });
  }, [logs, filterDay, filterStatus, filterDept, searchQuery]);

  // KPIs
  const kpis = useMemo(() => {
    const totalEmployees = matrixRows.length;
    const totalDays = attendanceSessions.length;
    const todayDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: selectedCourseBundle?.course.timezone || 'Asia/Baghdad',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const todaySession = attendanceSessions.find((s) => s.session_date === todayDate);
    const todayCheckins = todaySession
      ? logs.filter((l) => l.session_id === todaySession.id).length
      : logs.length;

    const onTimeCount = logs.filter((l) => l.status === 'on_time').length;
    const onTimeRate = logs.length > 0 ? Math.round((onTimeCount / logs.length) * 100) : 0;

    const completedAll =
      totalDays > 0
        ? matrixRows.filter((r) => r.attendedCount >= totalDays).length
        : 0;

    return { totalEmployees, todayCheckins, onTimeRate, completedAll, hasToday: Boolean(todaySession) };
  }, [matrixRows, attendanceSessions, logs, selectedCourseBundle?.course.timezone]);

  const handleLogout = async () => {
    await fetch('/api/admin/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    router.replace('/admin/login');
  };

  const refreshAdminUsers = async () => {
    const res = await fetch('/api/admin/users', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as { users: AdminUserRow[] };
      setAdminUsers(json.users || []);
    }
  };

  const handleAddAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminUsername.trim() || newAdminPassword.length < 6) return;
    setAddingAdminUser(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newAdminUsername.trim(),
          displayName: newAdminDisplayName.trim() || newAdminUsername.trim(),
          password: newAdminPassword,
          role: 'admin',
        }),
      });
      if (res.ok) {
        setNewAdminUsername('');
        setNewAdminDisplayName('');
        setNewAdminPassword('');
        showToast(dict.savedSuccess);
        await refreshAdminUsers();
      } else {
        const err = await res.json();
        showToast(err.error || 'Error');
      }
    } finally {
      setAddingAdminUser(false);
    }
  };

  const handleDeleteAdminUser = async (id: string) => {
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshAdminUsers();
    }
  };

  const formatDeptDisplay = (rawDept: string) =>
    resolveDepartmentDisplay(rawDept, lang, departmentsList);

  const handleExportCsv = () => {
    const courseSlug = selectedCourseBundle?.course.slug || 'course';
    let rows: string[][] = [];
    let filename = '';

    if (overviewMode === 'matrix') {
      const header = [
        '#',
        dict.fullNameLabel,
        dict.departmentLabel,
        dict.phoneLabel,
        dict.employeeCodeLabel,
        ...attendanceSessions.map(
          (s) => `${dict.dayPrefix} ${s.day_number} (${s.session_date})`
        ),
        lang === 'ku' ? 'کۆی گشتی' : 'Total',
      ];
      rows = [
        header,
        ...filteredMatrix.map((emp, idx) => [
          String(idx + 1),
          emp.fullName,
          formatDeptDisplay(emp.department),
          emp.phone,
          emp.employeeCode || '',
          ...attendanceSessions.map((s) => {
            const rec = emp.bySessionId.get(s.id);
            if (!rec) return '-';
            const label =
              rec.status === 'on_time'
                ? dict.statusOnTime
                : rec.status === 'late'
                  ? `${dict.statusLate} (${rec.minutes_late}m)`
                  : dict.statusExcused;
            return `${label} @ ${new Date(rec.checked_in_at).toLocaleTimeString('en-GB', {
              timeZone: 'Asia/Baghdad',
              hour: '2-digit',
              minute: '2-digit',
            })}`;
          }),
          `${emp.attendedCount}/${attendanceSessions.length}`,
        ]),
      ];
      filename = `${courseSlug}-matrix.csv`;
    } else {
      const header = [
        '#',
        dict.dayPrefix,
        lang === 'ku' ? 'بەروار' : 'Date',
        dict.fullNameLabel,
        dict.departmentLabel,
        dict.phoneLabel,
        dict.employeeCodeLabel,
        lang === 'ku' ? 'دۆخ' : 'Status',
        lang === 'ku' ? 'خولەک دواکەوتن' : 'Minutes Late',
        dict.checkedInAtLabel,
        lang === 'ku' ? 'شێواز' : 'Method',
      ];
      rows = [
        header,
        ...filteredLogs.map((l, idx) => [
          String(idx + 1),
          String(l.day_number),
          l.session_date,
          l.full_name,
          formatDeptDisplay(l.department),
          l.phone,
          l.employee_code || '',
          l.status === 'on_time'
            ? dict.statusOnTime
            : l.status === 'late'
              ? dict.statusLate
              : dict.statusExcused,
          String(l.minutes_late),
          new Date(l.checked_in_at).toLocaleString('en-GB', {
            timeZone: 'Asia/Baghdad',
          }),
          l.check_in_method,
        ]),
      ];
      filename = `${courseSlug}-logs.csv`;
    }

    downloadCsvFile(filename, rows);
  };

  const handleUpdateRecordStatus = async (
    id: string,
    status: AttendanceStatus,
    minutesLate: number
  ) => {
    const res = await fetch('/api/admin/attendance', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, minutesLate }),
    });
    if (res.ok) {
      showToast(dict.savedSuccess);
      await handleSelectCourse(selectedCourseId);
    }
  };

  const handleSessionActivation = async (
    sessionId: string,
    mode: 'exclusive' | 'toggle' = 'exclusive',
    isOpen?: boolean
  ) => {
    if (!selectedCourseId) return;
    setActivatingSessionId(sessionId);
    try {
      const res = await fetch('/api/admin/sessions/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: selectedCourseId,
          sessionId,
          mode,
          isOpen,
        }),
      });
      if (res.ok) {
        showToast(
          lang === 'ku'
            ? 'دۆخی ڕۆژی چالاک نوێکرایەوە'
            : 'Active session day updated'
        );
        try {
          const bc = new BroadcastChannel('ta_attendance_sync');
          bc.postMessage({ type: 'course_updated' });
          bc.close();
        } catch {
          // ignore
        }
        await handleSelectCourse(selectedCourseId);
      }
    } finally {
      setActivatingSessionId(null);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    const okConfirm = window.confirm(
      lang === 'ku'
        ? 'دڵنیایت لە سڕینەوەی ئەم تۆمارە؟'
        : 'Delete this attendance record?'
    );
    if (!okConfirm) return;
    const res = await fetch(`/api/admin/attendance?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast(lang === 'ku' ? 'تۆمارەکە سڕایەوە' : 'Record deleted');
      await handleSelectCourse(selectedCourseId);
    }
  };

  const handleDeleteParticipant = async (employeeId: string, fullName: string) => {
    if (!selectedCourseId) return;
    const okConfirm = window.confirm(
      lang === 'ku'
        ? `دڵنیایت لە سڕینەوەی (${fullName}) و هەموو تۆمارەکانی لەم خولەدا؟`
        : `Delete ${fullName} and all their check-ins in this course?`
    );
    if (!okConfirm) return;

    const res = await fetch(
      `/api/admin/attendance?employeeId=${encodeURIComponent(employeeId)}&courseId=${encodeURIComponent(selectedCourseId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      showToast(lang === 'ku' ? 'بەشداربوو سڕایەوە' : 'Participant deleted');
      await handleSelectCourse(selectedCourseId);
    }
  };

  const handleToggleHideDaySelector = async () => {
    if (!selectedCourseId || !draftCourse) return;
    const nextVal = !draftCourse.hide_day_selector;
    const res = await fetch('/api/admin/sessions/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: selectedCourseId,
        mode: 'hide_day_selector',
        hideDaySelector: nextVal,
      }),
    });
    if (res.ok) {
      setDraftCourse((prev) => (prev ? { ...prev, hide_day_selector: nextVal } : prev));
      showToast(
        nextVal
          ? lang === 'ku'
            ? 'هەڵبژاردنی ڕۆژ لای کارمەند شاردرایەوە'
            : 'Day selector hidden from employees'
          : lang === 'ku'
            ? 'هەڵبژاردنی ڕۆژ لای کارمەند پیشان دەدرێتەوە'
            : 'Day selector visible to employees'
      );
      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'course_updated' });
        bc.close();
      } catch {
        // ignore
      }
      await fetchCoursesAndAttendance(selectedCourseId);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDeptName.trim();
    const trimmedEn = newDeptNameEn.trim();
    if (trimmed.length < 2) return;
    setSavingDept(true);
    try {
      const res = await fetch('/api/admin/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmed,
          nameEn: trimmedEn || undefined,
        }),
      });
      if (res.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const json = (await res.json()) as {
        department?: DepartmentItem;
        created?: boolean;
        error?: string;
      };
      if (!res.ok) {
        showToast(
          json.error ||
            (lang === 'ku' ? 'زیادکردنی بەش سەرکەوتوو نەبوو' : 'Failed to add department')
        );
        return;
      }
      if (json.department) {
        setDepartmentsList((prev) =>
          prev.some((d) => d.id === json.department!.id)
            ? prev.map((d) => (d.id === json.department!.id ? json.department! : d))
            : [...prev, json.department!]
        );
      }
      setNewDeptName('');
      setNewDeptNameEn('');
      showToast(
        json.created === false
          ? lang === 'ku'
            ? 'ئەم بەشە پێشتر لە لیستەکەدا هەیە'
            : 'Department already exists'
          : lang === 'ku'
            ? 'بەشەکە بە سەرکەوتوویی زیادکرا'
            : 'Department added'
      );
      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'course_updated' });
        bc.close();
      } catch {
        // ignore
      }
    } finally {
      setSavingDept(false);
    }
  };

  const handleUpdateDepartmentEn = async (dept: DepartmentItem) => {
    setUpdatingDeptId(dept.id);
    try {
      const res = await fetch('/api/admin/departments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: dept.id,
          nameEn: editingDeptNameEn.trim(),
        }),
      });
      if (res.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const json = (await res.json()) as {
        department?: DepartmentItem;
        error?: string;
      };
      if (!res.ok) {
        showToast(
          json.error ||
            (lang === 'ku' ? 'نوێکردنەوەی ناوی ئینگلیزی سەرکەوتوو نەبوو' : 'Failed to update English name')
        );
        return;
      }
      if (json.department) {
        setDepartmentsList((prev) =>
          prev.map((d) => (d.id === json.department!.id ? json.department! : d))
        );
      }
      setEditingDeptId(null);
      setEditingDeptNameEn('');
      showToast(dict.savedSuccess);
      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'course_updated' });
        bc.close();
      } catch {
        // ignore
      }
    } finally {
      setUpdatingDeptId(null);
    }
  };

  const handleDeleteDepartment = async (id: string, name: string) => {
    const okConfirm = window.confirm(
      lang === 'ku'
        ? `دڵنیایت لە سڕینەوەی بەشی (${name}) لە لیستی فۆرمی تۆمارکردن؟`
        : `Remove "${name}" from the registration form list?`
    );
    if (!okConfirm) return;
    const res = await fetch(`/api/admin/departments?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.status === 401) {
      router.replace('/admin/login');
      return;
    }
    if (res.ok) {
      setDepartmentsList((prev) => prev.filter((d) => d.id !== id));
      showToast(lang === 'ku' ? 'بەشەکە لابرا' : 'Department removed');
      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'course_updated' });
        bc.close();
      } catch {
        // ignore
      }
    }
  };

  const handleSaveSiteUrl = async (nextUrl?: string) => {
    const val = typeof nextUrl === 'string' ? nextUrl : siteUrlDraft;
    setSavingSiteUrl(true);
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_site_url', siteUrl: val }),
      });
      if (res.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        siteUrl?: string;
        vercelUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error || (lang === 'ku' ? 'هەڵە لە پاشەکەوتکردنی لینک' : 'Invalid URL'));
        return;
      }
      setSessionState((prev) =>
        prev
          ? {
              ...prev,
              siteUrl: json.siteUrl || '',
              vercelUrl: json.vercelUrl || '',
            }
          : prev
      );
      setSiteUrlDraft(json.siteUrl || json.vercelUrl || '');
      showToast(
        json.siteUrl
          ? lang === 'ku'
            ? 'لینکی Vercel بۆ QR پاشەکەوت کرا'
            : 'Vercel QR base URL saved'
          : lang === 'ku'
            ? 'گەڕایەوە سەر ناسینەوەی خۆکاری Vercel'
            : 'Reset to auto-detected Vercel URL'
      );
    } finally {
      setSavingSiteUrl(false);
    }
  };

  const handleUploadCourseLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !draftCourse) return;
    const current = draftCourse.logos || [];
    if (current.length >= 3) {
      showToast(lang === 'ku' ? 'تەنها تا ٣ لۆگۆ دەتوانیت دابنێیت' : 'Maximum 3 logos allowed');
      return;
    }
    setUploadingLogo(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, { maxSide: 400, preferPng: true });
      const nextLogo: CourseLogoItem = {
        id: `logo-${Date.now()}`,
        url: dataUrl,
        alt: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Logo',
      };
      setDraftCourse({
        ...draftCourse,
        logos: [...current, nextLogo],
      });
    } catch {
      showToast(lang === 'ku' ? 'بارکردنی وێنە سەرکەوتوو نەبوو' : 'Failed to load logo image');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleAddLogoUrl = () => {
    if (!draftCourse) return;
    const url = logoUrlInput.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
      showToast(
        lang === 'ku'
          ? 'تکایە بەستەرێکی دروست بە https:// بنووسە'
          : 'Please enter a valid https:// URL'
      );
      return;
    }
    const current = draftCourse.logos || [];
    if (current.length >= 3) {
      showToast(lang === 'ku' ? 'تەنها تا ٣ لۆگۆ دەتوانیت دابنێیت' : 'Maximum 3 logos allowed');
      return;
    }
    setDraftCourse({
      ...draftCourse,
      logos: [
        ...current,
        { id: `logo-${Date.now()}`, url, alt: `Logo ${current.length + 1}` },
      ],
    });
    setLogoUrlInput('');
  };

  const moveDraftLogo = (index: number, delta: -1 | 1) => {
    if (!draftCourse) return;
    const list = [...(draftCourse.logos || [])];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    setDraftCourse({ ...draftCourse, logos: list });
  };

  const addDraftInfoBox = () => {
    if (!draftCourse) return;
    const nextBox: CourseExtraInfoBox = {
      id: `box-${Date.now()}`,
      icon: 'info',
      text_ku: '',
      text_en: '',
    };
    setDraftCourse({
      ...draftCourse,
      extra_info_boxes: [...(draftCourse.extra_info_boxes || []), nextBox],
    });
  };

  const updateDraftInfoBox = (id: string, patch: Partial<CourseExtraInfoBox>) => {
    if (!draftCourse) return;
    setDraftCourse({
      ...draftCourse,
      extra_info_boxes: (draftCourse.extra_info_boxes || []).map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    });
  };

  const removeDraftInfoBox = (id: string) => {
    if (!draftCourse) return;
    const nextBoxes = (draftCourse.extra_info_boxes || []).filter((b) => b.id !== id);
    setDraftCourse({
      ...draftCourse,
      extra_info_boxes: nextBoxes,
    });
    void saveHeroBranding(
      nextBoxes,
      undefined,
      lang === 'ku' ? 'تێکست بۆکسەکە سڕایەوە و پاشەکەوت کرا' : 'Info box deleted and saved'
    );
  };

  const removeDraftLogo = (logoId: string) => {
    if (!draftCourse) return;
    const nextLogos = (draftCourse.logos || []).filter((item) => item.id !== logoId);
    setDraftCourse({
      ...draftCourse,
      logos: nextLogos,
    });
    void saveHeroBranding(
      undefined,
      nextLogos,
      lang === 'ku' ? 'لۆگۆکە سڕایەوە و پاشەکەوت کرا' : 'Logo removed and saved'
    );
  };

  const saveHeroBranding = async (
    nextBoxes?: CourseExtraInfoBox[],
    nextLogos?: CourseLogoItem[],
    successText?: string
  ) => {
    if (!draftCourse) return;
    setSavingBranding(true);
    try {
      const res = await fetch(`/api/admin/courses/${draftCourse.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandingOnly: true,
          extraInfoBoxes: nextBoxes !== undefined ? nextBoxes : draftCourse.extra_info_boxes || [],
          logos: nextLogos !== undefined ? nextLogos : draftCourse.logos || [],
        }),
      });
      if (res.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        course?: CourseRecord;
        error?: string;
      };
      if (!res.ok || !json.course) {
        showToast(
          json.error ||
            (lang === 'ku' ? 'پاشەکەوتکردن سەرکەوتوو نەبوو' : 'Failed to save changes')
        );
        return;
      }
      const updated = json.course;
      setDraftCourse((prev) =>
        prev && prev.id === updated.id
          ? {
              ...prev,
              extra_info_boxes: updated.extra_info_boxes,
              logos: updated.logos,
            }
          : prev
      );
      setCourses((prev) =>
        prev.map((bundle) =>
          bundle.course.id === updated.id ? { ...bundle, course: updated } : bundle
        )
      );
      showToast(successText || dict.savedSuccess);
      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'course_updated' });
        bc.close();
      } catch {
        // ignore
      }
    } catch {
      showToast(lang === 'ku' ? 'هەڵەیەک لە پەیوەندیدا ڕوویدا.' : 'Network error');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleSaveCourseSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftCourse) return;
    setSavingSettings(true);
    setSettingsError('');
    try {
      const res = await fetch(`/api/admin/courses/${draftCourse.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titleKu: draftCourse.title_ku,
          titleEn: draftCourse.title_en,
          descriptionKu: draftCourse.description_ku,
          descriptionEn: draftCourse.description_en,
          locationKu: draftCourse.location_ku,
          locationEn: draftCourse.location_en,
          instructorName: draftCourse.instructor_name,
          instructorNameEn: draftCourse.instructor_name_en,
          gracePeriodMinutes: draftCourse.grace_period_minutes,
          earlyCheckinMinutes: draftCourse.early_checkin_minutes,
          enforceTimeWindow: draftCourse.enforce_time_window,
          requireDailyPin: draftCourse.require_daily_pin,
          hideDaySelector: draftCourse.hide_day_selector,
          extraInfoBoxes: draftCourse.extra_info_boxes || [],
          logos: draftCourse.logos || [],
          isActive: draftCourse.is_active,
          isDefault: draftCourse.is_default,
          sessions: draftSessions.map((s, idx) => ({
            id: s.id.startsWith('new-') ? undefined : s.id,
            dayNumber: idx + 1,
            titleKu: s.title_ku,
            titleEn: s.title_en,
            sessionDate: s.session_date,
            startTime: s.start_time,
            endTime: s.end_time,
            dailyPin: s.daily_pin,
            isOpen: s.is_open,
          })),
        }),
      });
      if (res.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        course?: CourseRecord;
        sessions?: CourseSessionAdmin[];
      };
      if (!res.ok) {
        const msg =
          json.error ||
          (lang === 'ku'
            ? 'پاشەکەوتکردن سەرکەوتوو نەبوو، تکایە دووبارە هەوڵ بدەوە.'
            : 'Failed to save changes.');
        setSettingsError(msg);
        showToast(msg);
        return;
      }
      if (json.course) setDraftCourse(json.course);
      if (json.sessions) {
        setDraftSessions(json.sessions);
        setAttendanceSessions(json.sessions);
      }
      showToast(dict.savedSuccess);
      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'course_updated' });
        bc.close();
      } catch {
        // ignore
      }
      await fetchCoursesAndAttendance(draftCourse.id);
    } catch {
      const msg =
        lang === 'ku' ? 'هەڵەیەک لە پەیوەندیدا ڕوویدا.' : 'Network error while saving.';
      setSettingsError(msg);
      showToast(msg);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncFromLiveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setLiveSyncError('');
    setSyncingLive(true);
    try {
      const res = await fetch('/api/admin/sync-from-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          liveUrl: syncLiveUrl,
          username: syncLiveUser,
          password: syncLivePassword,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        counts?: {
          courses: number;
          sessions: number;
          departments: number;
          employees: number;
          attendanceRecords: number;
        };
      };
      if (!res.ok) {
        setLiveSyncError(
          json.error ||
            (lang === 'ku' ? 'هاوتاکردن سەرکەوتوو نەبوو' : 'Failed to sync online data')
        );
        return;
      }

      const [sessRes, coursesRes, deptsRes] = await Promise.all([
        fetch('/api/admin/session', { cache: 'no-store' }),
        fetch('/api/admin/courses', { cache: 'no-store' }),
        fetch('/api/admin/departments', { cache: 'no-store' }),
      ]);
      if (sessRes.ok) {
        const sJson = (await sessRes.json()) as SessionState;
        setSessionState(sJson);
        setSecOrgKu(sJson.organizationNameKu);
        setSecOrgEn(sJson.organizationNameEn);
      }
      if (deptsRes.ok) {
        const dJson = (await deptsRes.json()) as { departments: DepartmentItem[] };
        setDepartmentsList(dJson.departments || []);
      }
      if (coursesRes.ok) {
        const cJson = (await coursesRes.json()) as { courses: AdminCourseBundle[] };
        setCourses(cJson.courses);
        const firstId =
          cJson.courses.find((c) => c.course.is_default)?.course.id ||
          cJson.courses[0]?.course.id ||
          '';
        if (firstId) {
          setSelectedCourseId(firstId);
          await fetchCoursesAndAttendance(firstId);
        }
      }

      setSyncLivePassword('');
      setShowLiveSyncBox(false);
      const c = json.counts;
      showToast(
        c
          ? lang === 'ku'
            ? `هەموو داتاکانی ئۆنلاین هاوتا کران: ${c.courses} خول، ${c.employees} کارمەند، ${c.attendanceRecords} تۆماری ئامادەبوون`
            : `Synced online data: ${c.courses} courses, ${c.employees} employees, ${c.attendanceRecords} check-ins`
          : dict.savedSuccess
      );
    } catch {
      setLiveSyncError(
        lang === 'ku' ? 'هەڵەی پەیوەندی لە کاتی هێنانی داتادا.' : 'Network error during sync.'
      );
    } finally {
      setSyncingLive(false);
    }
  };

  const handleCreateNewCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ncTitleKu.trim()) return;
    setCreatingCourse(true);
    try {
      const baseDate = new Date(`${ncStartDate}T00:00:00Z`);
      const kuDayNames = ['یەکەم', 'دووەم', 'سێیەم', 'چوارەم', 'پێنجەم'];
      const sessions = Array.from({ length: Math.max(1, ncDaysCount) }, (_, idx) => {
        const d = new Date(baseDate.getTime() + idx * 86400000);
        return {
          dayNumber: idx + 1,
          titleKu: `ڕۆژی ${kuDayNames[idx] || idx + 1}`,
          titleEn: `Day ${idx + 1}`,
          sessionDate: d.toISOString().slice(0, 10),
          startTime: ncStartTime,
          endTime: ncEndTime,
          isOpen: ncOnlyDay1Active ? idx === 0 : true,
        };
      });

      const res = await fetch('/api/admin/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titleKu: ncTitleKu,
          titleEn: ncTitleEn,
          locationKu: ncLocationKu,
          locationEn: ncLocationEn.trim() || undefined,
          instructorName: ncInstructor,
          instructorNameEn: ncInstructorEn.trim() || undefined,
          gracePeriodMinutes: ncGrace,
          earlyCheckinMinutes: 60,
          enforceTimeWindow: false,
          requireDailyPin: false,
          isDefault: ncSetDefault,
          sessions,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setShowNewCourseModal(false);
        setNcTitleKu('');
        setNcTitleEn('');
        setNcLocationEn('');
        setNcInstructorEn('');
        showToast(dict.savedSuccess);
        await fetchCoursesAndAttendance(json.course.id);
      }
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleManualCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !mcSessionId) return;
    setSavingManual(true);
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: selectedCourseId,
          sessionId: mcSessionId,
          fullName: mcFullName,
          department: mcDept,
          phone: toAsciiDigits(mcPhone),
          employeeCode: mcCode,
          status: mcStatus,
          minutesLate: mcStatus === 'late' ? mcMinutesLate : 0,
          notes: mcNotes,
        }),
      });
      if (res.ok) {
        setShowManualModal(false);
        setMcFullName('');
        setMcDept('');
        setMcPhone('');
        setMcCode('');
        setMcNotes('');
        showToast(dict.savedSuccess);
        await handleSelectCourse(selectedCourseId);
      }
    } finally {
      setSavingManual(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSecurity(true);
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_security',
          adminName: secAdminName,
          organizationNameKu: secOrgKu,
          organizationNameEn: secOrgEn,
          currentPassword: secCurrentPassword || undefined,
          newPassword: secNewPassword || undefined,
        }),
      });
      if (res.ok) {
        setSecCurrentPassword('');
        setSecNewPassword('');
        showToast(dict.savedSuccess);
        await fetchSession();
      } else {
        const err = await res.json();
        showToast(err.error || 'Error');
      }
    } finally {
      setSavingSecurity(false);
    }
  };

  const addDraftDay = () => {
    if (!draftSessions.length) return;
    const last = draftSessions[draftSessions.length - 1];
    const nextDate = new Date(Date.parse(`${last.session_date}T00:00:00Z`) + 86400000)
      .toISOString()
      .slice(0, 10);
    const nextNum = draftSessions.length + 1;
    const kuNames = ['یەکەم', 'دووەم', 'سێیەم', 'چوارەم', 'پێنجەم', 'شەشەم'];
    setDraftSessions([
      ...draftSessions,
      {
        id: `new-${Date.now()}`,
        course_id: last.course_id,
        day_number: nextNum,
        title_ku: `ڕۆژی ${kuNames[nextNum - 1] || nextNum}`,
        title_en: `Day ${nextNum}`,
        session_date: nextDate,
        start_time: last.start_time,
        end_time: last.end_time,
        daily_pin: null,
        is_open: true,
      },
    ]);
  };

  if (loadingSession || !sessionState?.authenticated) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="min-h-screen bg-slate-50 flex items-center justify-center"
      >
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 shadow-sm border border-slate-200">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm font-semibold text-slate-700">{dict.loading}</span>
        </div>
      </div>
    );
  }

  const orgDisplay =
    lang === 'ku' ? sessionState.organizationNameKu : sessionState.organizationNameEn;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen print:min-h-0 bg-slate-50 text-slate-900">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="print:hidden fixed bottom-5 end-5 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Navigation */}
      <header className="print:hidden sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-sm">
              <LayoutDashboard className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900">{orgDisplay}</h1>
              <p className="text-xs text-slate-500">{dict.adminPortal}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Course Picker */}
            <select
              value={selectedCourseId}
              onChange={(e) => handleSelectCourse(e.target.value)}
              className="max-w-[230px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              {courses.map((c) => (
                <option key={c.course.id} value={c.course.id}>
                  {lang === 'ku' ? c.course.title_ku : c.course.title_en || c.course.title_ku}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setNcStartDate(new Date().toISOString().slice(0, 10));
                setShowNewCourseModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{dict.newCourseBtn}</span>
            </button>

            {selectedCourseBundle && (
              <Link
                href={`/c/${selectedCourseBundle.course.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5 text-teal-600" />
                <span className="hidden md:inline">{dict.employeePortal}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600" />
              <span>{dict.switchLang}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{dict.logoutBtn}</span>
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex gap-1 overflow-x-auto border-t border-slate-100">
          {(
            [
              { id: 'overview', label: dict.tabOverview, icon: Users },
              { id: 'reports', label: dict.tabReports, icon: FileText },
              { id: 'certificates', label: dict.tabCertificates, icon: Award },
              { id: 'whatsapp', label: dict.tabWhatsapp, icon: MessageCircle },
              { id: 'qr', label: dict.tabQrStudio, icon: QrCode },
              { id: 'settings', label: dict.tabCourseSettings, icon: Settings },
              { id: 'security', label: dict.tabSecurity, icon: KeyRound },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'border-teal-600 text-teal-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main
        className={
          activeTab === 'certificates'
            ? 'mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6 print:max-w-none print:px-0 print:py-0 print:m-0 print:space-y-0'
            : 'mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6'
        }
      >
        {/* TAB 1: OVERVIEW & ATTENDANCE */}
        {activeTab === 'overview' && (
          <div className="print:hidden space-y-6">
            {/* Local-Only: Pull All Live Data (Employees, Attendance, Certificates) from Online Site */}
            {sessionState.isLocalEnvironment && (
              <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50/70 to-white p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <RefreshCw className="h-4 w-4 text-amber-600" />
                      <span>
                        {lang === 'ku'
                          ? 'هێنانی هەموو داتاکانی ئۆنلاین (کارمەندەکان، ئامادەبوون، بڕوانامە) بۆ ناو لۆکاڵ'
                          : 'Sync All Live Online Data (Employees, Attendance, Certificates) to Local'}
                      </span>
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {lang === 'ku'
                        ? 'بۆ هێنانی ناوی کارمەندان و تۆمارە ڕاستەقینەکان لە سایتە ئۆنلاینەکەوە، بە یەک کرتە زانیاری لۆگینی ئەدمینی ئۆنلاین بنووسە (هیچ داتایەکی ئۆنلاین ناگۆڕێت).'
                        : 'Enter your online admin login once to pull all courses, certificates, employees, and check-ins into local Postgres (read-only on live site).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (sessionState.defaultLiveSyncUrl && !syncLiveUrl) {
                        setSyncLiveUrl(sessionState.defaultLiveSyncUrl);
                      }
                      setShowLiveSyncBox((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ku'
                        ? showLiveSyncBox
                          ? 'داخستن'
                          : 'هێنانی داتاکانی ئۆنلاین'
                        : showLiveSyncBox
                          ? 'Close'
                          : 'Pull Live Online Data'}
                    </span>
                  </button>
                </div>

                {showLiveSyncBox && (
                  <form
                    onSubmit={handleSyncFromLiveSite}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-amber-200/70"
                  >
                    <input
                      type="url"
                      required
                      dir="ltr"
                      value={syncLiveUrl}
                      onChange={(e) => setSyncLiveUrl(e.target.value)}
                      placeholder="https://registration-gray-ten.vercel.app"
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={syncLiveUser}
                      onChange={(e) => setSyncLiveUser(e.target.value)}
                      placeholder={lang === 'ku' ? 'Username ی ئۆنلاین' : 'Online Admin Username'}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="password"
                      required
                      value={syncLivePassword}
                      onChange={(e) => setSyncLivePassword(e.target.value)}
                      placeholder={lang === 'ku' ? 'وشەی نهێنی ئەدمینی ئۆنلاین' : 'Online Admin Password'}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={syncingLive}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      {syncingLive ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                      <span>
                        {lang === 'ku' ? 'دەستپێکردنی هاوتاکردن' : 'Sync Live Data Now'}
                      </span>
                    </button>
                    {liveSyncError && (
                      <p className="sm:col-span-4 text-xs font-semibold text-rose-700">
                        {liveSyncError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            )}

            {/* Active Day Control Panel */}
            {attendanceSessions.length > 0 && (
              <div className="rounded-3xl border border-teal-200 bg-gradient-to-br from-white to-teal-50/50 p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Power className="h-4 w-4 text-teal-600" />
                      <span>
                        {lang === 'ku'
                          ? 'کۆنترۆڵی ڕۆژی چالاک (کارمەند ڕاستەوخۆ دەچێتە سەر ڕۆژی چالاک)'
                          : 'Active Day Control (Employees automatically land on the active day)'}
                      </span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lang === 'ku'
                        ? 'بە یەک کرتە دیاری بکە ئەمڕۆ کام ڕۆژەی خولەکە کراوەیە بۆ خۆتۆمارکردن.'
                        : 'Activate the active course day with one click; inactive days remain locked.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleHideDaySelector}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      draftCourse?.hide_day_selector
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {draftCourse?.hide_day_selector ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5 text-amber-700" />
                        <span>
                          {lang === 'ku'
                            ? 'هەڵبژاردنی ڕۆژ لای کارمەند شاردراوەتەوە (پیشاندانەوە)'
                            : 'Day Selector Hidden (Show)'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5 text-teal-600" />
                        <span>
                          {lang === 'ku'
                            ? 'شاردنەوەی هەڵبژاردنی ڕۆژ لای کارمەند'
                            : 'Hide Day Selector from Employees'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {attendanceSessions.map((sess) => {
                    const dayCount = logs.filter((l) => l.session_id === sess.id).length;
                    const busy = activatingSessionId === sess.id;
                    return (
                      <div
                        key={sess.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                          sess.is_open
                            ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-teal-700">
                              {dict.dayPrefix} {sess.day_number}
                            </p>
                            <p className="text-sm font-bold text-slate-900">
                              {lang === 'ku' ? sess.title_ku : sess.title_en || sess.title_ku}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {sess.session_date} • {formatTimeShort(sess.start_time)}
                            </p>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              sess.is_open
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {sess.is_open ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                <span>{lang === 'ku' ? 'چالاکە' : 'Active'}</span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3" />
                                <span>{dict.closedBadge}</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                          <span className="text-xs font-semibold text-slate-600 tabular-nums">
                            {dayCount} {lang === 'ku' ? 'تۆمار' : 'check-ins'}
                          </span>

                          <div className="flex items-center gap-1.5">
                            {!sess.is_open ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSessionActivation(sess.id, 'exclusive')}
                                className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                              >
                                <Power className="h-3 w-3" />
                                <span>
                                  {lang === 'ku' ? 'چالاککردنی ئەم ڕۆژە' : 'Activate Day'}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSessionActivation(sess.id, 'toggle', false)}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                              >
                                <Lock className="h-3 w-3" />
                                <span>{lang === 'ku' ? 'داخستن' : 'Close'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {dict.kpiEmployees}
                  </span>
                  <Users className="h-4 w-4 text-teal-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {kpis.totalEmployees}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {kpis.hasToday
                      ? dict.kpiToday
                      : lang === 'ku'
                        ? 'کۆی تۆمارەکان'
                        : 'Total Check-Ins'}
                  </span>
                  <UserCheck className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {kpis.todayCheckins}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {dict.kpiOnTimeRate}
                  </span>
                  <Clock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {kpis.onTimeRate}%
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {dict.kpiCompletedAll}
                  </span>
                  <Award className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {kpis.completedAll}
                </p>
              </div>
            </div>

            {/* Filters & Actions Bar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setOverviewMode('matrix')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      overviewMode === 'matrix'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {dict.viewMatrix}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverviewMode('logs')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      overviewMode === 'logs'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {dict.viewLogs}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLiveSync((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      liveSync
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                    title={lang === 'ku' ? 'نوێبوونەوەی ڕاستەوخۆ' : 'Live auto-sync'}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        liveSync ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    <span>{lang === 'ku' ? 'ڕاستەوخۆ' : 'Live'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCourse(selectedCourseId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowManualModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{dict.manualAddBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{dict.exportCsvBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('reports')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-teal-200" />
                    <span>{lang === 'ku' ? 'دەرهێنانی ڕاپۆرت (PDF / Excel)' : 'Full Reports'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative lg:col-span-2">
                  <Search className="h-4 w-4 text-slate-400 absolute top-2.5 start-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={dict.searchPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="all">{dict.allDepts}</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {formatDeptDisplay(d)}
                    </option>
                  ))}
                </select>

                {overviewMode === 'logs' ? (
                  <div className="flex gap-2">
                    <select
                      value={filterDay}
                      onChange={(e) => setFilterDay(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700"
                    >
                      <option value="all">{dict.allDays}</option>
                      {attendanceSessions.map((s) => (
                        <option key={s.id} value={String(s.day_number)}>
                          {dict.dayPrefix} {s.day_number}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700"
                    >
                      <option value="all">{dict.allStatuses}</option>
                      <option value="on_time">{dict.statusOnTime}</option>
                      <option value="late">{dict.statusLate}</option>
                      <option value="excused">{dict.statusExcused}</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center justify-end text-xs text-slate-500 px-2 tabular-nums">
                    {filteredMatrix.length} {lang === 'ku' ? 'کارمەند' : 'employees'}
                  </div>
                )}
              </div>
            </div>

            {/* Table Content */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              {overviewMode === 'matrix' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <tr>
                        <th className="px-4 py-3 text-start">#</th>
                        <th className="px-4 py-3 text-start">{dict.fullNameLabel}</th>
                        <th className="px-4 py-3 text-start">{dict.departmentLabel}</th>
                        <th className="px-4 py-3 text-start">{dict.phoneLabel}</th>
                        {attendanceSessions.map((s) => (
                          <th key={s.id} className="px-4 py-3 text-center whitespace-nowrap">
                            <div>
                              {dict.dayPrefix} {s.day_number}
                            </div>
                            <div className="text-[10px] font-normal text-slate-400 tabular-nums">
                              {s.session_date} ({formatTimeShort(s.start_time)})
                            </div>
                          </th>
                        ))}
                        <th className="px-4 py-3 text-center">
                          {lang === 'ku' ? 'کۆی گشتی' : 'Total'}
                        </th>
                        <th className="px-4 py-3 text-end">
                          {lang === 'ku' ? 'سڕینەوە' : 'Actions'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMatrix.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6 + attendanceSessions.length}
                            className="px-4 py-12 text-center text-slate-400"
                          >
                            {lang === 'ku'
                              ? 'هێشتا هیچ کارمەندێک تۆمار نەکراوە.'
                              : 'No employee check-ins recorded yet.'}
                          </td>
                        </tr>
                      ) : (
                        filteredMatrix.map((emp, idx) => (
                          <tr key={emp.employeeId} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 tabular-nums text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">{emp.fullName}</p>
                              {(emp.employeeCode || emp.jobTitle) && (
                                <p className="text-[11px] text-slate-500">
                                  {[emp.employeeCode, emp.jobTitle].filter(Boolean).join(' • ')}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {formatDeptDisplay(emp.department)}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-slate-700" dir="ltr">
                              {emp.phone}
                            </td>
                            {attendanceSessions.map((s) => {
                              const rec = emp.bySessionId.get(s.id);
                              if (!rec) {
                                return (
                                  <td key={s.id} className="px-4 py-3 text-center text-slate-300">
                                    —
                                  </td>
                                );
                              }
                              const timeLabel = new Date(rec.checked_in_at).toLocaleTimeString(
                                'en-GB',
                                {
                                  timeZone: 'Asia/Baghdad',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }
                              );
                              return (
                                <td key={s.id} className="px-4 py-3 text-center">
                                  <span
                                    className={`inline-flex flex-col items-center rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                                      rec.status === 'on_time'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : rec.status === 'late'
                                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                                    }`}
                                  >
                                    <span>
                                      {rec.status === 'on_time'
                                        ? dict.statusOnTime
                                        : rec.status === 'late'
                                          ? `${dict.statusLate} (${rec.minutes_late}m)`
                                          : dict.statusExcused}
                                    </span>
                                    <span className="text-[10px] font-normal opacity-80 tabular-nums">
                                      {timeLabel}
                                    </span>
                                  </span>
                                </td>
                              );
                            })}
                            <td className="px-4 py-3 text-center">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                                  emp.attendedCount >= attendanceSessions.length &&
                                  attendanceSessions.length > 0
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {emp.attendedCount}/{attendanceSessions.length}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-end">
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteParticipant(emp.employeeId, emp.fullName)
                                }
                                className="inline-flex items-center justify-center rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title={lang === 'ku' ? 'سڕینەوەی بەشداربوو' : 'Delete participant'}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <tr>
                        <th className="px-4 py-3 text-start">{dict.dayPrefix}</th>
                        <th className="px-4 py-3 text-start">{dict.fullNameLabel}</th>
                        <th className="px-4 py-3 text-start">{dict.departmentLabel}</th>
                        <th className="px-4 py-3 text-start">{dict.phoneLabel}</th>
                        <th className="px-4 py-3 text-start">{dict.checkedInAtLabel}</th>
                        <th className="px-4 py-3 text-start">Status</th>
                        <th className="px-4 py-3 text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                            {lang === 'ku' ? 'هیچ تۆمارێک نەدۆزرایەوە.' : 'No matching records.'}
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-bold text-teal-700 whitespace-nowrap">
                              {dict.dayPrefix} {log.day_number}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">{log.full_name}</p>
                              {log.employee_code && (
                                <p className="text-[11px] text-slate-400">{log.employee_code}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {formatDeptDisplay(log.department)}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-slate-700" dir="ltr">
                              {log.phone}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                              {new Date(log.checked_in_at).toLocaleString('en-GB', {
                                timeZone: 'Asia/Baghdad',
                              })}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={log.status}
                                onChange={(e) =>
                                  handleUpdateRecordStatus(
                                    log.id,
                                    e.target.value as AttendanceStatus,
                                    log.minutes_late
                                  )
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold"
                              >
                                <option value="on_time">{dict.statusOnTime}</option>
                                <option value="late">{dict.statusLate}</option>
                                <option value="excused">{dict.statusExcused}</option>
                              </select>
                            </td>
                            <td className="px-4 py-3 text-end">
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(log.id)}
                                className="inline-flex items-center justify-center rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: REPORTS & EXPORTS */}
        {activeTab === 'reports' && selectedCourseBundle && (
          <AdminReportPanel
            lang={lang}
            orgDisplay={orgDisplay}
            adminName={sessionState.adminName}
            course={selectedCourseBundle.course}
            sessions={attendanceSessions}
            logs={logs}
            matrixRows={matrixRows}
            departments={departments}
            departmentItems={departmentsList}
          />
        )}

        {/* TAB: CERTIFICATES STUDIO & PRINT */}
        {activeTab === 'certificates' && selectedCourseBundle && (
          <AdminCertificatePanel
            key={selectedCourseBundle.course.id}
            lang={lang}
            orgDisplay={orgDisplay}
            organizationNameKu={sessionState.organizationNameKu}
            organizationNameEn={sessionState.organizationNameEn}
            course={selectedCourseBundle.course}
            sessions={attendanceSessions}
            matrixRows={matrixRows}
            departments={departments}
            departmentItems={departmentsList}
            showToast={showToast}
            onCourseUpdated={(updatedCourse) => {
              setCourses((prev) =>
                prev.map((bundle) =>
                  bundle.course.id === updatedCourse.id
                    ? { ...bundle, course: updatedCourse }
                    : bundle
                )
              );
              setDraftCourse((prev) =>
                prev && prev.id === updatedCourse.id ? updatedCourse : prev
              );
            }}
          />
        )}

        {/* TAB: WHATSAPP DISPATCH & FILE SENDING */}
        {activeTab === 'whatsapp' && selectedCourseBundle && (
          <AdminWhatsappPanel
            key={selectedCourseBundle.course.id}
            lang={lang}
            orgDisplay={orgDisplay}
            publicBaseUrl={sessionState.vercelUrl || originUrl}
            localOriginUrl={originUrl}
            isLocalEnvironment={Boolean(sessionState.isLocalEnvironment)}
            course={selectedCourseBundle.course}
            sessions={attendanceSessions}
            matrixRows={matrixRows}
            departments={departments}
            departmentItems={departmentsList}
            showToast={showToast}
          />
        )}

        {/* TAB 2: QR CODE & PRINT STUDIO */}
        {activeTab === 'qr' && selectedCourseBundle && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Controls (hidden when printing) */}
            <div className="print:hidden lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">{dict.tabQrStudio}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {lang === 'ku'
                    ? 'ئەم QR کۆدە چاپ بکە و لە دەرگای هۆڵی خولەکە یان لەسەر شاشەی پڕۆجێکتەر پیشانی کارمەندانی بدە.'
                    : 'Print this poster or display it on the hall projector so employees can scan and check in.'}
                </p>
              </div>

              <div className="space-y-2 rounded-2xl border border-teal-200/80 bg-teal-50/40 p-3.5">
                <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-teal-700" />
                  <span>
                    {lang === 'ku'
                      ? 'لینکی سەرەکی سیستم (لە Vercel وەردەگیرێت)'
                      : 'Base System Domain (from Vercel)'}
                  </span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    dir="ltr"
                    value={siteUrlDraft}
                    onChange={(e) => setSiteUrlDraft(e.target.value)}
                    placeholder="https://registration-gray-ten.vercel.app"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingSiteUrl}
                    onClick={() => handleSaveSiteUrl()}
                    className="rounded-xl bg-teal-700 px-3 py-2 text-[11px] font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {savingSiteUrl ? '...' : dict.saveChangesBtn}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    {lang === 'ku'
                      ? 'لینکە دۆزراوەکە: '
                      : 'Resolved: '}
                    <span className="font-mono text-slate-700" dir="ltr">
                      {effectiveBaseOrigin || '—'}
                    </span>
                  </span>
                  {sessionState.siteUrl && (
                    <button
                      type="button"
                      onClick={() => handleSaveSiteUrl('')}
                      className="text-teal-700 font-semibold hover:underline cursor-pointer"
                    >
                      {lang === 'ku' ? 'لینکی خۆکاری Vercel' : 'Auto Vercel URL'}
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700">
                  {lang === 'ku' ? 'شێوازی لینکی ناو QR کۆد' : 'QR Target URL Mode'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQrTargetMode('course')}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                      qrTargetMode === 'course'
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    /c/{selectedCourseBundle.course.slug}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedCourseBundle.course.is_default}
                    onClick={() => setQrTargetMode('root')}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-40 ${
                      qrTargetMode === 'root'
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {lang === 'ku' ? 'لینکی سەرەکی (/)' : 'Root URL (/)'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  {lang === 'ku' ? 'دیاریکردنی ڕۆژ لە لینکەکەدا' : 'Session Day Link'}
                </label>
                <select
                  value={qrDayFilter}
                  onChange={(e) => setQrDayFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold"
                >
                  <option value="auto">
                    {lang === 'ku'
                      ? 'خۆکار (ڕۆژی ئەمڕۆ هەڵبژێردرێت — پێشنیارکراو)'
                      : 'Auto-detect active day (Recommended)'}
                  </option>
                  {selectedCourseBundle.sessions.map((s) => (
                    <option key={s.id} value={String(s.day_number)}>
                      {dict.dayPrefix} {s.day_number} ({s.session_date})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2">
                <code className="text-[11px] text-slate-700 break-all" dir="ltr">
                  {qrUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(qrUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{dict.copiedText}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{dict.copyLinkBtn}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-3.5 text-xs font-bold text-white shadow-md hover:from-teal-700 hover:to-emerald-700 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>{dict.printPosterBtn}</span>
                </button>

                <a
                  href={qrPngUrl || '#'}
                  download={`${selectedCourseBundle.course.slug}-qr.png`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-teal-600" />
                  <span>{dict.downloadPngBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([qrSvg], { type: 'image/svg+xml' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${selectedCourseBundle.course.slug}-qr.svg`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-4 w-4 text-teal-600" />
                  <span>{dict.downloadSvgBtn}</span>
                </button>
              </div>

              {selectedCourseBundle.course.require_daily_pin && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                  <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4" />
                    <span>{lang === 'ku' ? 'کۆدی نهێنی ڕۆژانە (PIN)' : 'Daily Session PINs'}</span>
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {selectedCourseBundle.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl bg-white px-3 py-2 text-center border border-amber-200"
                      >
                        <p className="text-[10px] text-slate-500">
                          {dict.dayPrefix} {s.day_number}
                        </p>
                        <p className="text-sm font-bold text-amber-800 tabular-nums">
                          {s.daily_pin || '—'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Printable A4 Poster Preview */}
            <div className="lg:col-span-7 print:col-span-12">
              <div className="rounded-3xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm print:border-0 print:shadow-none print:p-6 text-center space-y-6">
                <div className="space-y-3 border-b border-slate-200 pb-6">
                  {(selectedCourseBundle.course.logos?.length ?? 0) > 0 && (
                    <CourseLogoBar logos={selectedCourseBundle.course.logos} variant="light-card" />
                  )}
                  <p className="text-xs font-bold uppercase tracking-widest text-teal-700">
                    {orgDisplay}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                    {lang === 'ku'
                      ? selectedCourseBundle.course.title_ku
                      : selectedCourseBundle.course.title_en ||
                        selectedCourseBundle.course.title_ku}
                  </h2>
                  {lang === 'ku' && selectedCourseBundle.course.title_en && (
                    <p className="text-sm font-medium text-slate-500">
                      {selectedCourseBundle.course.title_en}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-center justify-center py-2">
                  <div className="rounded-3xl border-4 border-slate-900 bg-white p-5 shadow-sm inline-block">
                    {qrSvg ? (
                      <div
                        className="w-64 h-64 sm:w-72 sm:h-72 [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                    ) : (
                      <div className="w-64 h-64 flex items-center justify-center text-slate-400">
                        <Loader2 className="h-8 w-8 animate-spin" />
                      </div>
                    )}
                  </div>
                  <p className="mt-4 text-base font-bold text-slate-900">
                    {lang === 'ku'
                      ? 'بۆ تۆمارکردنی ئامادەبوونت، کامێرای مۆبایلەکەت ئاڕاستەی QR کۆدەکە بکە'
                      : 'Scan this QR code with your phone camera to check in'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500" dir="ltr">
                    {qrUrl}
                  </p>
                </div>

                {/* Course Schedule Summary on Poster */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-200 text-xs">
                  {selectedCourseBundle.sessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center"
                    >
                      <p className="font-bold text-teal-800">
                        {lang === 'ku' ? s.title_ku : s.title_en || s.title_ku}
                      </p>
                      <p className="mt-1 font-semibold text-slate-700 tabular-nums">
                        {s.session_date}
                      </p>
                      <p className="mt-0.5 text-slate-600 tabular-nums">
                        {formatTimeShort(s.start_time)} - {formatTimeShort(s.end_time)}
                      </p>
                    </div>
                  ))}
                </div>

                {(selectedCourseBundle.course.location_ku ||
                  selectedCourseBundle.course.location_en ||
                  selectedCourseBundle.course.instructor_name ||
                  selectedCourseBundle.course.instructor_name_en) && (
                  <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-600 pt-2">
                    {(selectedCourseBundle.course.location_ku ||
                      selectedCourseBundle.course.location_en) && (
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <MapPin className="h-4 w-4 text-teal-600" />
                        {lang === 'ku'
                          ? selectedCourseBundle.course.location_ku ||
                            selectedCourseBundle.course.location_en
                          : selectedCourseBundle.course.location_en ||
                            selectedCourseBundle.course.location_ku}
                      </span>
                    )}
                    {(selectedCourseBundle.course.instructor_name ||
                      selectedCourseBundle.course.instructor_name_en) && (
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <UserCheck className="h-4 w-4 text-teal-600" />
                        {lang === 'ku'
                          ? selectedCourseBundle.course.instructor_name ||
                            selectedCourseBundle.course.instructor_name_en
                          : selectedCourseBundle.course.instructor_name_en ||
                            selectedCourseBundle.course.instructor_name}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: COURSE & SCHEDULE SETTINGS */}
        {activeTab === 'settings' && (
          <div className="print:hidden space-y-6 max-w-4xl">
            {draftCourse && (
              <form
                onSubmit={handleSaveCourseSettings}
                className="space-y-6"
              >
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  {dict.tabCourseSettings}
                </h2>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
                  /{draftCourse.slug}
                </span>
              </div>

              {settingsError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {settingsError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'ناونیشانی خول (کوردی)' : 'Course Title (Kurdish)'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={draftCourse.title_ku}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, title_ku: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'ناونیشانی خول (English)' : 'Course Title (English)'}
                  </label>
                  <input
                    type="text"
                    value={draftCourse.title_en || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, title_en: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'وەسفی خول (کوردی)' : 'Description (Kurdish)'}
                  </label>
                  <textarea
                    rows={4}
                    value={draftCourse.description_ku || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, description_ku: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'وەسفی خول (English)' : 'Description (English)'}
                  </label>
                  <textarea
                    rows={4}
                    dir="ltr"
                    value={draftCourse.description_en || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, description_en: e.target.value })
                    }
                    placeholder="Optional English course description..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed"
                  />
                </div>

                <p className="sm:col-span-2 -mt-2 text-[11px] text-slate-500">
                  {lang === 'ku'
                    ? 'دەتوانیت Enter بۆ دێڕی نوێ و Space بۆ بۆشایی بەکاربهێنیت — ڕێک وەک خۆی لای کارمەند دەردەکەوێت.'
                    : 'Enter line breaks and multiple spaces are preserved exactly on the employee form.'}
                </p>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.locationLabel} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                  </label>
                  <input
                    type="text"
                    value={draftCourse.location_ku || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, location_ku: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.locationLabel} (English)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draftCourse.location_en || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, location_en: e.target.value })
                    }
                    placeholder="e.g. Main Conference Hall"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.instructorLabel} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                  </label>
                  <input
                    type="text"
                    value={draftCourse.instructor_name || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, instructor_name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.instructorLabel} (English)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draftCourse.instructor_name_en || ''}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, instructor_name_en: e.target.value })
                    }
                    placeholder="e.g. Specialist Training Team"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.graceLabel} ({dict.minutes})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={draftCourse.grace_period_minutes}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        grace_period_minutes: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku'
                      ? 'ڕێگەپێدانی زوو هاتن (خولەک پێش دەستپێک)'
                      : 'Early Check-in Window (min before start)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={draftCourse.early_checkin_minutes}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        early_checkin_minutes: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.enforce_time_window}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        enforce_time_window: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>
                    {lang === 'ku'
                      ? 'سنووردارکردنی تۆمارکردن تەنها بۆ کاتی دیاریکراوی ڕۆژەکە'
                      : 'Enforce strict daily date & time window'}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.require_daily_pin}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        require_daily_pin: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>
                    {lang === 'ku'
                      ? 'داواکردنی کۆدی نهێنی ڕۆژانە (PIN) لە کاتی تۆمارکردندا'
                      : 'Require Daily Session PIN during check-in'}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.is_active}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, is_active: e.target.checked })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>
                    {lang === 'ku' ? 'خولەکە چالاکە بۆ کارمەندان' : 'Course is Active'}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.is_default}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, is_default: e.target.checked })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>
                    {lang === 'ku'
                      ? 'کردنی بە خولی سەرەکی لە لینکی یەکەم (/)'
                      : 'Set as Default Course on Root (/)'}
                  </span>
                </label>

                <label className="sm:col-span-2 flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.hide_day_selector}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        hide_day_selector: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>
                    {lang === 'ku'
                      ? 'شاردنەوەی هەڵبژاردنی ڕۆژی خول لای کارمەند (تەنها فۆرمەکە دەبینێت)'
                      : 'Hide course day selector cards from employees'}
                  </span>
                </label>
              </div>
            </div>

            {/* Course Logos (1-3) */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ImagePlus className="h-4 w-4 text-teal-600" />
                    <span>
                      {lang === 'ku'
                        ? 'لۆگۆکانی سەر کارتی خول (تا ٣ لۆگۆ)'
                        : 'Course Header Logos (up to 3)'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {lang === 'ku'
                      ? '١ لۆگۆ = ناوەڕاست • ٢ لۆگۆ = لای ڕاست و لای چەپ • ٣ لۆگۆ = هەرسێکیان لەسەر ڕیزێک.'
                      : '1 logo = centered • 2 logos = right & left • 3 logos = single horizontal row.'}
                  </p>
                </div>

                {(draftCourse.logos?.length ?? 0) < 3 && (
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer">
                    {uploadingLogo ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                    <span>{lang === 'ku' ? 'بارکردنی وێنەی لۆگۆ' : 'Upload Logo Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadCourseLogo}
                      disabled={uploadingLogo}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {(draftCourse.logos?.length ?? 0) < 3 && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={logoUrlInput}
                    onChange={(e) => setLogoUrlInput(e.target.value)}
                    placeholder={
                      lang === 'ku'
                        ? 'یان لینکی ڕاستەوخۆی لۆگۆ دابنێ (https://...)'
                        : 'Or paste direct logo image URL (https://...)'
                    }
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddLogoUrl}
                    disabled={!logoUrlInput.trim()}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    {lang === 'ku' ? 'زیادکردن' : 'Add URL'}
                  </button>
                </div>
              )}

              {(draftCourse.logos?.length ?? 0) > 0 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(draftCourse.logos || []).map((logo, idx, arr) => {
                      const posLabel =
                        arr.length === 1
                          ? lang === 'ku'
                            ? 'ناوەڕاست'
                            : 'Center'
                          : arr.length === 2
                            ? idx === 0
                              ? lang === 'ku'
                                ? 'لای ڕاست'
                                : 'Right'
                              : lang === 'ku'
                                ? 'لای چەپ'
                                : 'Left'
                            : idx === 0
                              ? lang === 'ku'
                                ? 'ڕیز - ڕاست'
                                : 'Row - Right'
                              : idx === 1
                                ? lang === 'ku'
                                  ? 'ڕیز - ناوەڕاست'
                                  : 'Row - Center'
                                : lang === 'ku'
                                  ? 'ڕیز - چەپ'
                                  : 'Row - Left';

                      return (
                        <div
                          key={logo.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex flex-col items-center gap-2.5"
                        >
                          <div className="w-full flex items-center justify-between text-[11px] font-bold text-slate-600">
                            <span className="rounded-lg bg-white px-2 py-0.5 border border-slate-200">
                              {posLabel}
                            </span>
                            <div className="flex items-center gap-1">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => moveDraftLogo(idx, -1)}
                                  title="Move Right"
                                  className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer"
                                >
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {idx < arr.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => moveDraftLogo(idx, 1)}
                                  title="Move Left"
                                  className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer"
                                >
                                  <ArrowLeft className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => removeDraftLogo(logo.id)}
                                title={lang === 'ku' ? 'سڕینەوە' : 'Remove'}
                                className="p-1 rounded hover:bg-rose-50 text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="h-16 w-full rounded-xl bg-white border border-slate-200 flex items-center justify-center p-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={logo.url}
                              alt={logo.alt || `Logo ${idx + 1}`}
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Live Hero Layout Preview */}
                  <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-teal-950 to-emerald-950 p-4">
                    <p className="text-[11px] font-semibold text-teal-200/80 mb-2">
                      {lang === 'ku' ? 'پیشاندانی ڕاستەوخۆ لای کارمەند:' : 'Live employee view preview:'}
                    </p>
                    <CourseLogoBar logos={draftCourse.logos || []} variant="dark-card" />
                  </div>
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  disabled={savingBranding}
                  onClick={() =>
                    void saveHeroBranding(
                      undefined,
                      draftCourse.logos || [],
                      lang === 'ku' ? 'لۆگۆکان پاشەکەوت کران' : 'Logos saved'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingBranding ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{lang === 'ku' ? 'پاشەکەوتکردنی لۆگۆکان' : 'Save Logos'}</span>
                </button>
              </div>
            </div>

            {/* Extra Custom Text Boxes with Icons */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Plus className="h-4 w-4 text-teal-600" />
                    <span>
                      {lang === 'ku'
                        ? 'تێکست بۆکسی زیادە لەگەڵ ئایکۆن'
                        : 'Extra Text Boxes with Icons'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {lang === 'ku'
                      ? 'بۆکسی نوێ (وەک گرووپەکان، تێبینی، یان پەیوەندی) بە ئایکۆنی هەڵبژێردراو و دێڕی Enter زیاد بکە.'
                      : 'Add custom info boxes with selectable icons and line breaks shown on the course card.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addDraftInfoBox}
                  className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'ku' ? 'زیادکردنی تێکست بۆکس' : 'Add Text Box'}</span>
                </button>
              </div>

              {(draftCourse.extra_info_boxes?.length ?? 0) === 0 ? (
                <p className="text-xs text-slate-400">
                  {lang === 'ku'
                    ? 'هیچ تێکست بۆکسێکی زیادە دانەنراوە.'
                    : 'No extra text boxes added yet.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {(draftCourse.extra_info_boxes || []).map((box, idx) => (
                    <div
                      key={box.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-teal-300">
                            <InfoBoxIcon name={box.icon} className="h-4 w-4 text-teal-300" />
                          </span>
                          <span>
                            {lang === 'ku' ? `بۆکسی #${idx + 1}` : `Box #${idx + 1}`}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeDraftInfoBox(box.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{lang === 'ku' ? 'سڕینەوە' : 'Remove'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {INFO_BOX_ICON_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              updateDraftInfoBox(box.id, { icon: opt.value as InfoBoxIconName })
                            }
                            title={lang === 'ku' ? opt.labelKu : opt.labelEn}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition ${
                              box.icon === opt.value
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <InfoBoxIcon
                              name={opt.value}
                              className={`h-3.5 w-3.5 ${
                                box.icon === opt.value ? 'text-white' : 'text-teal-600'
                              }`}
                            />
                            <span>{lang === 'ku' ? opt.labelKu : opt.labelEn}</span>
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            {lang === 'ku' ? 'تێکست (کوردی)' : 'Text (Kurdish)'} *
                          </label>
                          <textarea
                            rows={2}
                            value={box.text_ku}
                            onChange={(e) =>
                              updateDraftInfoBox(box.id, { text_ku: e.target.value })
                            }
                            placeholder={
                              lang === 'ku'
                                ? 'نموونە: گرووپی یەکەم:\nچاودێری چڕ، فریاکەوتن...'
                                : 'Enter text...'
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            {lang === 'ku' ? 'تێکست (English - ئارەزوومەندانە)' : 'Text (English - Optional)'}
                          </label>
                          <textarea
                            rows={2}
                            value={box.text_en || ''}
                            onChange={(e) =>
                              updateDraftInfoBox(box.id, { text_en: e.target.value })
                            }
                            placeholder="Optional English translation..."
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-slate-500">
                  {lang === 'ku'
                    ? 'سڕینەوەی هەر بۆکسێک یەکسەر لە داتابەیس لادەبرێت. دوای زیادکردن یان گۆڕینی دەق کلیک لە پاشەکەوتکردن بکە.'
                    : 'Deleting any box saves immediately. Click Save after adding or editing text.'}
                </p>
                <button
                  type="button"
                  disabled={savingBranding}
                  onClick={() =>
                    void saveHeroBranding(
                      draftCourse.extra_info_boxes || [],
                      undefined,
                      lang === 'ku' ? 'تێکست بۆکسەکان پاشەکەوت کران' : 'Text boxes saved'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingBranding ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{lang === 'ku' ? 'پاشەکەوتکردنی تێکست بۆکسەکان' : 'Save Text Boxes'}</span>
                </button>
              </div>
            </div>

            {/* Session Days Editor */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-teal-600" />
                  <span>{dict.courseSchedule}</span>
                </h3>
                <button
                  type="button"
                  onClick={addDraftDay}
                  className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'ku' ? 'زیادکردنی ڕۆژ' : 'Add Day'}</span>
                </button>
              </div>

              <div className="space-y-3">
                {draftSessions.map((sess, idx) => (
                  <div
                    key={sess.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {dict.dayPrefix} {idx + 1} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                      </label>
                      <input
                        type="text"
                        required
                        value={sess.title_ku}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftSessions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, title_ku: val } : item))
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {dict.dayPrefix} {idx + 1} (English)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={sess.title_en || ''}
                        placeholder={`Day ${idx + 1}`}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftSessions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, title_en: val } : item))
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {lang === 'ku' ? 'بەروار' : 'Date'}
                      </label>
                      <input
                        type="date"
                        required
                        value={sess.session_date}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftSessions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, session_date: val } : item
                            )
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {dict.startTimeLabel}
                      </label>
                      <input
                        type="time"
                        required
                        value={formatTimeShort(sess.start_time)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftSessions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, start_time: val } : item
                            )
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {dict.endTimeLabel}
                      </label>
                      <input
                        type="time"
                        required
                        value={formatTimeShort(sess.end_time)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftSessions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, end_time: val } : item))
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums"
                      />
                    </div>

                    {draftCourse.require_daily_pin && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          PIN
                        </label>
                        <input
                          type="text"
                          value={sess.daily_pin || ''}
                          placeholder="1234"
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftSessions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, daily_pin: val } : item
                              )
                            );
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sess.is_open}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDraftSessions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, is_open: checked } : item
                              )
                            );
                          }}
                          className="h-4 w-4 accent-teal-600"
                        />
                        <span>{dict.openBadge}</span>
                      </label>

                      {draftSessions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSessions((prev) =>
                              prev
                                .filter((_, i) => i !== idx)
                                .map((item, i) => ({ ...item, day_number: i + 1 }))
                            )
                          }
                          className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:from-teal-700 hover:to-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>{dict.saveChangesBtn}</span>
                </button>
              </div>
            </div>
          </form>
            )}

            {/* Departments Manager */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-teal-600" />
                  <span>
                    {lang === 'ku'
                      ? 'بەڕێوەبردنی بەشەکانی فۆرمی تۆمارکردن'
                      : 'Manage Form Departments'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === 'ku'
                    ? 'ئەم بەشانە لە لیستی هەڵبژاردنی فۆرمی تۆمارکردنی کارمەنداندا دەردەکەون، دەتوانیت بەشی نوێ زیاد بکەیت یان بسڕیتەوە.'
                    : 'These departments appear in the employee registration form dropdown. Add or remove departments below.'}
                </p>
              </div>

              <form
                onSubmit={handleAddDepartment}
                className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2"
              >
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder={
                    lang === 'ku'
                      ? 'ناوی بەش (کوردی) — نموونە: بەشی فریاکەوتن'
                      : 'Department name (Kurdish / Primary)'
                  }
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={120}
                  dir="ltr"
                  value={newDeptNameEn}
                  onChange={(e) => setNewDeptNameEn(e.target.value)}
                  placeholder={
                    lang === 'ku'
                      ? 'ناوی بەش (English) — نموونە: Emergency (ER)'
                      : 'Department name (English, optional)'
                  }
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingDept || newDeptName.trim().length < 2}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingDept ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  <span>{lang === 'ku' ? 'زیادکردنی بەش' : 'Add Department'}</span>
                </button>
              </form>

              <div className="flex flex-wrap gap-2 pt-1">
                {departmentsList.map((dept) => {
                  const isEditing = editingDeptId === dept.id;
                  return (
                    <div
                      key={dept.id}
                      className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                    >
                      <div className="flex flex-col">
                        <span>{dept.name}</span>
                        {!isEditing && dept.name_en && (
                          <span className="text-[11px] font-medium text-teal-700" dir="ltr">
                            {dept.name_en}
                          </span>
                        )}
                      </div>
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            dir="ltr"
                            value={editingDeptNameEn}
                            onChange={(e) => setEditingDeptNameEn(e.target.value)}
                            placeholder="English name..."
                            className="w-40 rounded-lg border border-teal-400 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={updatingDeptId === dept.id}
                            onClick={() => void handleUpdateDepartmentEn(dept)}
                            title={lang === 'ku' ? 'پاشەکەوتکردن' : 'Save English name'}
                            className="rounded-md bg-teal-600 p-1 text-white hover:bg-teal-700 cursor-pointer disabled:opacity-60"
                          >
                            {updatingDeptId === dept.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeptId(null);
                              setEditingDeptNameEn('');
                            }}
                            title={lang === 'ku' ? 'پاشگەزبوونەوە' : 'Cancel'}
                            className="rounded-md p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeptId(dept.id);
                              setEditingDeptNameEn(dept.name_en || '');
                            }}
                            title={
                              lang === 'ku'
                                ? 'دەستکاریکردنی ناوی ئینگلیزی بەش'
                                : 'Edit English department name'
                            }
                            className="text-slate-500 hover:text-teal-700 p-0.5 rounded cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDepartment(dept.id, dept.name)}
                            title={lang === 'ku' ? 'لابردنی بەش' : 'Remove department'}
                            className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
                {departmentsList.length === 0 && (
                  <p className="text-xs text-slate-400">
                    {lang === 'ku' ? 'هیچ بەشێک تۆمار نەکراوە.' : 'No departments configured.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SECURITY & ACCOUNT */}
        {activeTab === 'security' && (
          <div className="print:hidden grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <form
              onSubmit={handleSaveSecurity}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
            >
              <h2 className="text-base font-bold text-slate-900">{dict.tabSecurity}</h2>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {dict.orgNameLabel} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                </label>
                <input
                  type="text"
                  required
                  value={secOrgKu}
                  onChange={(e) => setSecOrgKu(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {dict.orgNameLabel} (English)
                </label>
                <input
                  type="text"
                  required
                  value={secOrgEn}
                  onChange={(e) => setSecOrgEn(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {dict.adminNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={secAdminName}
                  onChange={(e) => setSecAdminName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              {!sessionState.envPasswordManaged && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <p className="text-xs font-bold text-slate-700">
                    {lang === 'ku'
                      ? 'گۆڕینی وشەی نهێنی (ئارەزوومەندانە)'
                      : 'Change Password (Optional)'}
                  </p>
                  <input
                    type="password"
                    placeholder={
                      lang === 'ku' ? 'وشەی نهێنی ئێستا' : 'Current Password'
                    }
                    value={secCurrentPassword}
                    onChange={(e) => setSecCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="password"
                    placeholder={
                      lang === 'ku'
                        ? 'وشەی نهێنی نوێ (لانیکەم ٦ پیت/ژمارە)'
                        : 'New Password (min 6 characters)'
                    }
                    value={secNewPassword}
                    onChange={(e) => setSecNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={savingSecurity}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{dict.saveChangesBtn}</span>
              </button>
            </form>

            {/* Admin Accounts Manager */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {lang === 'ku' ? 'هەژمارەکانی بەڕێوەبەر (Admin Users)' : 'Admin Accounts'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === 'ku'
                    ? 'دەتوانیت چەند ئەدمینێکی تر زیاد بکەیت بۆ بەڕێوەبردنی خولەکان.'
                    : 'Create additional administrator accounts to help manage courses.'}
                </p>
              </div>

              <div className="space-y-2">
                {adminUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{u.display_name}</p>
                      <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                        @{u.username} • {u.role}
                      </p>
                    </div>
                    {u.role !== 'super_admin' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAdminUser(u.id)}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddAdminUser} className="space-y-3 pt-3 border-t border-slate-200">
                <p className="text-xs font-bold text-slate-800">
                  {lang === 'ku' ? 'زیادکردنی بەڕێوەبەری نوێ' : 'Add New Admin'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    dir="ltr"
                    placeholder={lang === 'ku' ? 'Username (e.g. sara)' : 'Username'}
                    value={newAdminUsername}
                    onChange={(e) => setNewAdminUsername(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder={lang === 'ku' ? 'ناوی تەواو' : 'Full Name'}
                    value={newAdminDisplayName}
                    onChange={(e) => setNewAdminDisplayName(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder={lang === 'ku' ? 'وشەی نهێنی (لانیکەم ٦)' : 'Password (min 6)'}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={addingAdminUser}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{lang === 'ku' ? 'زیادکردنی ئەدمین' : 'Add Admin'}</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* NEW COURSE MODAL */}
      {showNewCourseModal && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{dict.newCourseBtn}</h3>
              <button
                type="button"
                onClick={() => setShowNewCourseModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'ku' ? 'ناوی خول (کوردی)' : 'Course Title (Kurdish)'} *
                </label>
                <input
                  type="text"
                  required
                  value={ncTitleKu}
                  onChange={(e) => setNcTitleKu(e.target.value)}
                  placeholder="نموونە: خولی سەرکردایەتی کارگێڕی"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'ku' ? 'ناوی خول (English)' : 'Course Title (English)'}
                </label>
                <input
                  type="text"
                  value={ncTitleEn}
                  onChange={(e) => setNcTitleEn(e.target.value)}
                  placeholder="e.g. Executive Leadership Workshop"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.locationLabel} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                  </label>
                  <input
                    type="text"
                    value={ncLocationKu}
                    onChange={(e) => setNcLocationKu(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.locationLabel} (English)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={ncLocationEn}
                    onChange={(e) => setNcLocationEn(e.target.value)}
                    placeholder="e.g. Conference Hall"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.instructorLabel} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                  </label>
                  <input
                    type="text"
                    value={ncInstructor}
                    onChange={(e) => setNcInstructor(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.instructorLabel} (English)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={ncInstructorEn}
                    onChange={(e) => setNcInstructorEn(e.target.value)}
                    placeholder="e.g. Training Team"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'ڕۆژی یەکەم' : 'Start Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={ncStartDate}
                    onChange={(e) => setNcStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'ژمارەی ڕۆژەکان' : 'Days'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={ncDaysCount}
                    onChange={(e) => setNcDaysCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'مۆڵەت (خولەک)' : 'Grace (min)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={ncGrace}
                    onChange={(e) => setNcGrace(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.startTimeLabel}
                  </label>
                  <input
                    type="time"
                    required
                    value={ncStartTime}
                    onChange={(e) => setNcStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.endTimeLabel}
                  </label>
                  <input
                    type="time"
                    required
                    value={ncEndTime}
                    onChange={(e) => setNcEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={ncSetDefault}
                  onChange={(e) => setNcSetDefault(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
                <span>
                  {lang === 'ku'
                    ? 'کردنی بە خولی سەرەکی'
                    : 'Set as default course'}
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={ncOnlyDay1Active}
                  onChange={(e) => setNcOnlyDay1Active(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
                <span>
                  {lang === 'ku'
                    ? 'تەنها ڕۆژی یەکەم بە چالاکی دەست پێبکات (ئەدمین ڕۆژەکانی تر چالاک دەکات)'
                    : 'Activate only Day 1 initially (Admin activates remaining days)'}
                </span>
              </label>

              <button
                type="submit"
                disabled={creatingCourse}
                className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {creatingCourse ? dict.loading : dict.newCourseBtn}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MANUAL CHECK-IN MODAL */}
      {showManualModal && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{dict.manualAddBtn}</h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleManualCheckIn} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {dict.selectDayTitle}
                </label>
                <select
                  value={mcSessionId}
                  onChange={(e) => setMcSessionId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  {attendanceSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {lang === 'ku' ? s.title_ku : s.title_en || s.title_ku} ({s.session_date})
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                placeholder={dict.fullNameLabel}
                value={mcFullName}
                onChange={(e) => setMcFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                list="admin-dept-suggestions"
                placeholder={dict.departmentLabel}
                value={mcDept}
                onChange={(e) => setMcDept(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <datalist id="admin-dept-suggestions">
                {departmentsList.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  required
                  dir="ltr"
                  placeholder={dict.phoneLabel}
                  value={mcPhone}
                  onChange={(e) => setMcPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder={dict.employeeCodeLabel}
                  value={mcCode}
                  onChange={(e) => setMcCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={mcStatus}
                  onChange={(e) => setMcStatus(e.target.value as AttendanceStatus)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="on_time">{dict.statusOnTime}</option>
                  <option value="late">{dict.statusLate}</option>
                  <option value="excused">{dict.statusExcused}</option>
                </select>
                {mcStatus === 'late' && (
                  <input
                    type="number"
                    min={1}
                    placeholder={dict.minutes}
                    value={mcMinutesLate}
                    onChange={(e) => setMcMinutesLate(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                )}
              </div>

              <input
                type="text"
                placeholder={lang === 'ku' ? 'تێبینی (ئارەزوومەندانە)' : 'Notes (optional)'}
                value={mcNotes}
                onChange={(e) => setMcNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
              />

              <button
                type="submit"
                disabled={savingManual}
                className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {savingManual ? dict.loading : dict.submitBtn}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

