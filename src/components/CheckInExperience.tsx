'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Hash,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Phone,
  QrCode,
  Search,
  Sparkles,
  User,
  UserCheck,
  AlertCircle,
  Briefcase,
  RefreshCw,
} from 'lucide-react';
import { CourseLogoBar } from '@/components/CourseLogoBar';
import { InfoBoxIcon } from '@/components/InfoBoxIcon';
import { t } from '@/lib/i18n';
import { formatTimeShort, toAsciiDigits } from '@/lib/kurdish-helpers';
import type {
  AttendanceStatus,
  CourseRecord,
  CourseSessionPublic,
  EmployeeProgressItem,
  Lang,
} from '@/lib/types';

interface SavedProfile {
  fullName: string;
  department: string;
  phone: string;
  employeeCode: string;
  jobTitle: string;
}

interface CheckInSuccessPayload {
  alreadyCheckedIn: boolean;
  record: {
    id: string;
    employeeId: string;
    fullName: string;
    department: string;
    phone: string;
    employeeCode: string | null;
    status: AttendanceStatus;
    minutesLate: number;
    checkedInAt: string;
    dayNumber: number;
    sessionTitleKu: string;
    sessionTitleEn: string | null;
  };
  progress: EmployeeProgressItem[];
}

interface PublicDataPayload {
  course: CourseRecord | null;
  sessions: CourseSessionPublic[];
  otherCourses: Array<{ id: string; slug: string; title_ku: string; title_en: string | null }>;
  zonedNow: { date: string; time: string };
  organization: { organizationNameKu: string; organizationNameEn: string };
  departments?: string[];
  departmentItems?: Array<{ name: string; name_en: string | null }>;
}

const DEFAULT_DEPARTMENTS = [
  'کارگێڕی و سەرچاوە مرۆییەکان (HR)',
  'تەکنەلۆژیای زانیاری (IT)',
  'ژمێریاری و دارایی',
  'پەیوەندییەکان و ڕاگەیاندن',
  'کاروباری یاسایی',
  'خزمەتگوزاری و لۆجستیک',
];
const OTHER_DEPT_VALUE = '__other__';
const PROFILE_STORAGE_KEY = 'ta_employee_profile_v1';
const LANG_STORAGE_KEY = 'ta_lang_v1';

export default function CheckInExperience({
  initialSlug,
  initialDayParam,
}: {
  initialSlug?: string;
  initialDayParam?: number;
}) {
  const [lang, setLang] = useState<Lang>('ku');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PublicDataPayload | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');

  // Form fields
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [customDeptMode, setCustomDeptMode] = useState(false);
  const [phone, setPhone] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [dailyPin, setDailyPin] = useState('');

  // Returning employee state
  const [savedProfile, setSavedProfile] = useState<SavedProfile | null>(null);
  const [useQuickMode, setUseQuickMode] = useState(false);
  const [showLookup, setShowLookup] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [knownProgress, setKnownProgress] = useState<EmployeeProgressItem[]>([]);

  // Submit & outcome state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [passResult, setPassResult] = useState<CheckInSuccessPayload | null>(null);

  const dict = t(lang);
  const isRtl = lang === 'ku';

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const storedLang = localStorage.getItem(LANG_STORAGE_KEY);
        if (storedLang === 'ku' || storedLang === 'en') {
          setLang(storedLang);
        }
        const rawProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (rawProfile) {
          const parsed = JSON.parse(rawProfile) as SavedProfile;
          if (parsed.fullName && parsed.phone) {
            setSavedProfile(parsed);
            setFullName(parsed.fullName);
            setDepartment(parsed.department || '');
            setPhone(parsed.phone);
            setEmployeeCode(parsed.employeeCode || '');
            setJobTitle(parsed.jobTitle || '');
            setUseQuickMode(true);
          }
        }
      } catch {
        // ignore localStorage failures
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const qs = initialSlug ? `?slug=${encodeURIComponent(initialSlug)}` : '';
        const res = await fetch(`/api/courses/public${qs}`, { cache: 'no-store' });
        if (!res.ok) {
          if (active) setData(null);
          return;
        }
        const json = (await res.json()) as PublicDataPayload;
        if (!active) return;
        setData(json);

        if (json.sessions && json.sessions.length > 0) {
          const openSessions = json.sessions.filter((s) => s.is_open);
          const byDayParam = initialDayParam
            ? openSessions.find((s) => s.day_number === initialDayParam)
            : undefined;
          const openToday = openSessions.find((s) => s.session_date === json.zonedNow.date);
          const firstOpen = openSessions[0];
          const anyToday = json.sessions.find((s) => s.session_date === json.zonedNow.date);
          const chosen = byDayParam || openToday || firstOpen || anyToday || json.sessions[0];
          setSelectedSessionId(chosen.id);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();

    // Auto-sync course active day & schedule in background without requiring manual page refresh
    const syncSchedule = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const qs = initialSlug ? `?slug=${encodeURIComponent(initialSlug)}` : '';
        const res = await fetch(`/api/courses/public${qs}`, { cache: 'no-store' });
        if (!res.ok || !active) return;
        const json = (await res.json()) as PublicDataPayload;
        if (!active) return;
        setData(json);
        if (json.sessions && json.sessions.length > 0) {
          const openSessions = json.sessions.filter((s) => s.is_open);
          const openToday = openSessions.find((s) => s.session_date === json.zonedNow.date);
          const firstOpen = openSessions[0];
          const chosen = openToday || firstOpen;
          if (chosen) {
            setSelectedSessionId((prev) =>
              openSessions.some((s) => s.id === prev) ? prev : chosen.id
            );
          }
        }
      } catch {
        // ignore transient errors
      }
    };

    const timer = setInterval(syncSchedule, 10000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncSchedule();
    };
    const onPageShow = () => {
      void syncSchedule();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onPageShow);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('ta_attendance_sync');
      bc.onmessage = () => {
        void syncSchedule();
      };
    } catch {
      // ignore
    }

    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onPageShow);
      try {
        bc?.close();
      } catch {
        // ignore
      }
    };
  }, [initialSlug, initialDayParam]);

  // If saved profile exists and course loaded, fetch their 3-day progress quietly
  useEffect(() => {
    const courseId = data?.course?.id;
    const savedPhone = savedProfile?.phone;
    if (!courseId || !savedPhone) return;

    let cancelled = false;
    fetch('/api/employee-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId, query: savedPhone }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!cancelled && Array.isArray(res.progress)) {
          setKnownProgress(res.progress);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [data?.course?.id, savedProfile?.phone]);

  const toggleLang = () => {
    const next: Lang = lang === 'ku' ? 'en' : 'ku';
    setLang(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const sessions = data?.sessions;
  const selectedSession = useMemo(() => {
    if (!sessions) return null;
    return sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;
  }, [sessions, selectedSessionId]);

  const progressBySession = useMemo(() => {
    const map = new Map<string, EmployeeProgressItem>();
    for (const item of knownProgress) {
      map.set(item.session_id, item);
    }
    return map;
  }, [knownProgress]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.course || !lookupQuery.trim()) return;
    setLookupBusy(true);
    setLookupError('');
    try {
      const res = await fetch('/api/employee-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: data.course.id,
          query: lookupQuery.trim(),
        }),
      });
      const json = await res.json();
      if (!json.employee) {
        setLookupError(dict.lookupNotFound);
      } else {
        const profile: SavedProfile = {
          fullName: json.employee.fullName,
          department: json.employee.department,
          phone: json.employee.phone,
          employeeCode: json.employee.employeeCode || '',
          jobTitle: json.employee.jobTitle || '',
        };
        setSavedProfile(profile);
        setFullName(profile.fullName);
        setDepartment(profile.department);
        setPhone(profile.phone);
        setEmployeeCode(profile.employeeCode);
        setJobTitle(profile.jobTitle);
        setKnownProgress(json.progress || []);
        setUseQuickMode(true);
        setShowLookup(false);
        try {
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
        } catch {
          // ignore
        }
      }
    } catch {
      setLookupError(dict.lookupNotFound);
    } finally {
      setLookupBusy(false);
    }
  };

  const departmentOptions = useMemo(() => {
    const list = data?.departments;
    return list && list.length > 0 ? list : DEFAULT_DEPARTMENTS;
  }, [data?.departments]);

  const deptDisplayMap = useMemo(() => {
    const map = new Map<string, string>();
    (data?.departmentItems || []).forEach((item) => {
      if (item.name_en && item.name_en.trim()) {
        map.set(item.name, item.name_en.trim());
      }
    });
    return map;
  }, [data?.departmentItems]);

  const isCustomDepartment =
    customDeptMode || (Boolean(department) && !departmentOptions.includes(department));

  const switchToBlankForm = () => {
    setUseQuickMode(false);
    setPassResult(null);
    setErrorMsg('');
    setFullName('');
    setDepartment('');
    setCustomDeptMode(false);
    setPhone('');
    setEmployeeCode('');
    setJobTitle('');
    setDailyPin('');
    setKnownProgress([]);
  };

  const mapErrorCode = (code?: string): string => {
    switch (code) {
      case 'session_closed':
        return dict.errSessionClosed;
      case 'not_today':
        return dict.errNotToday;
      case 'too_early':
        return dict.errTooEarly;
      case 'window_closed':
        return dict.errWindowClosed;
      case 'invalid_pin':
        return dict.errInvalidPin;
      case 'validation_error':
        return dict.errValidation;
      default:
        return dict.errValidation;
    }
  };

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.course || !selectedSession) return;
    setErrorMsg('');
    setSubmitting(true);

    try {
      const payload = {
        courseId: data.course.id,
        sessionId: selectedSession.id,
        fullName: fullName.trim(),
        department: department.trim(),
        phone: toAsciiDigits(phone).trim(),
        employeeCode: employeeCode.trim(),
        jobTitle: jobTitle.trim(),
        dailyPin: toAsciiDigits(dailyPin).trim(),
      };

      const res = await fetch('/api/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(mapErrorCode(json.code));
        return;
      }

      const profile: SavedProfile = {
        fullName: payload.fullName,
        department: payload.department,
        phone: json.record.phone || payload.phone,
        employeeCode: payload.employeeCode,
        jobTitle: payload.jobTitle,
      };
      setSavedProfile(profile);
      setKnownProgress(json.progress || []);
      setPassResult(json as CheckInSuccessPayload);
      setDailyPin('');

      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      } catch {
        // ignore
      }

      try {
        const bc = new BroadcastChannel('ta_attendance_sync');
        bc.postMessage({ type: 'checkin' });
        bc.close();
      } catch {
        // ignore
      }
    } catch {
      setErrorMsg(dict.errValidation);
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ku' ? 'ar-IQ' : 'en-GB', {
        timeZone: data?.course?.timezone || 'Asia/Baghdad',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  if (loading) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6"
      >
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 shadow-sm border border-slate-200">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm font-medium text-slate-700">{dict.loading}</span>
        </div>
      </div>
    );
  }

  const course = data?.course;
  const orgName =
    lang === 'ku'
      ? data?.organization?.organizationNameKu || dict.brandTitle
      : data?.organization?.organizationNameEn || dict.brandTitle;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-teal-50/40 text-slate-900"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{orgName}</p>
              <p className="truncate text-xs text-slate-500">{dict.brandSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600" />
              <span>{dict.switchLang}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        {!course ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <AlertCircle className="mx-auto h-10 w-10 text-amber-500 mb-3" />
            <h1 className="text-lg font-bold text-slate-900">{dict.errNoCourse}</h1>
          </div>
        ) : (
          <>
            {/* Course Hero Card */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-teal-950 to-emerald-950 p-6 sm:p-7 text-white shadow-lg">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(20,184,166,0.22),transparent_55%)] pointer-events-none" />
              <div className="relative space-y-4">
                {(course.logos?.length ?? 0) > 0 && (
                  <CourseLogoBar logos={course.logos} variant="dark-card" />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
                    <Sparkles className="h-3.5 w-3.5" />
                    {data.sessions.length} {lang === 'ku' ? 'ڕۆژ' : 'Days'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-teal-300" />
                    {data.zonedNow.date} • {data.zonedNow.time.slice(0, 5)}
                  </span>
                </div>

                <div>
                  <h1 className="text-xl sm:text-2xl font-bold leading-snug tracking-tight">
                    {lang === 'ku' ? course.title_ku : course.title_en || course.title_ku}
                  </h1>
                  {(lang === 'ku' ? course.description_ku : course.description_en || course.description_ku) && (
                    <p className="mt-2 text-sm text-slate-200/90 leading-relaxed whitespace-pre-wrap">
                      {lang === 'ku'
                        ? course.description_ku
                        : course.description_en || course.description_ku}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-200">
                  {(course.location_ku || course.location_en) && (
                    <div className="inline-flex items-start gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 max-w-full">
                      <MapPin className="h-3.5 w-3.5 text-teal-300 shrink-0 mt-0.5" />
                      <span className="whitespace-pre-wrap">
                        {dict.locationLabel}:{' '}
                        {lang === 'ku'
                          ? course.location_ku || course.location_en
                          : course.location_en || course.location_ku}
                      </span>
                    </div>
                  )}
                  {(course.instructor_name || course.instructor_name_en) && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
                      <User className="h-3.5 w-3.5 text-teal-300 shrink-0" />
                      <span>
                        {dict.instructorLabel}:{' '}
                        {lang === 'ku'
                          ? course.instructor_name || course.instructor_name_en
                          : course.instructor_name_en || course.instructor_name}
                      </span>
                    </div>
                  )}
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-teal-300 shrink-0" />
                    <span>
                      {dict.graceLabel}: {course.grace_period_minutes} {dict.minutes}
                    </span>
                  </div>
                  {course.hide_day_selector && selectedSession?.is_open && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/20 px-3 py-1.5 text-emerald-100 ring-1 ring-emerald-400/30 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                      <span>
                        {lang === 'ku' ? selectedSession.title_ku : selectedSession.title_en || selectedSession.title_ku}
                        {' • '}
                        {formatTimeShort(selectedSession.start_time)} - {formatTimeShort(selectedSession.end_time)}
                      </span>
                    </div>
                  )}
                  {(course.extra_info_boxes || []).map((box) => {
                    const boxText = lang === 'ku' ? box.text_ku || box.text_en : box.text_en || box.text_ku;
                    if (!boxText?.trim()) return null;
                    return (
                      <div
                        key={box.id}
                        className="inline-flex items-start gap-2 rounded-xl bg-white/10 px-3 py-2 max-w-full"
                      >
                        <InfoBoxIcon
                          name={box.icon}
                          className="h-3.5 w-3.5 text-teal-300 shrink-0 mt-0.5"
                        />
                        <span className="whitespace-pre-wrap leading-relaxed text-start">
                          {boxText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Day Selector Cards (hidden when admin activates hide_day_selector) */}
            {!course.hide_day_selector && (
              <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-teal-600" />
                  <span>{dict.selectDayTitle}</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {data.sessions.map((session) => {
                  const isSelected = selectedSession?.id === session.id;
                  const isToday = session.session_date === data.zonedNow.date;
                  const progressItem = progressBySession.get(session.id);
                  const alreadyDone = Boolean(progressItem?.status);
                  const isOpen = session.is_open;

                  return (
                    <button
                      key={session.id}
                      type="button"
                      disabled={!isOpen}
                      onClick={() => {
                        if (!isOpen) return;
                        setSelectedSessionId(session.id);
                        setPassResult(null);
                        setErrorMsg('');
                      }}
                      className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-start transition ${
                        !isOpen
                          ? 'border-slate-200 bg-slate-100/80 opacity-65 cursor-not-allowed'
                          : isSelected
                            ? 'border-teal-600 bg-teal-50/70 ring-2 ring-teal-600/20 shadow-sm cursor-pointer'
                            : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50/60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                            {dict.dayPrefix} {session.day_number}
                          </span>
                          <p className="mt-0.5 text-sm font-bold text-slate-900">
                            {lang === 'ku'
                              ? session.title_ku
                              : session.title_en || session.title_ku}
                          </p>
                        </div>

                        {alreadyDone ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            {dict.checkedInBadge}
                          </span>
                        ) : !isOpen ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            <Lock className="h-3 w-3" />
                            {dict.closedBadge}
                          </span>
                        ) : isToday ? (
                          <span className="inline-flex items-center rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-bold text-white">
                            {dict.todayBadge}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                            {lang === 'ku' ? 'چالاکە' : 'Active'}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs text-slate-600 tabular-nums w-full">
                        <span>{session.session_date}</span>
                        <span className="font-semibold text-slate-800">
                          {formatTimeShort(session.start_time)} - {formatTimeShort(session.end_time)}
                        </span>
                      </div>

                      <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] w-full">
                        <span
                          className={`font-semibold ${
                            isOpen ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          ●{' '}
                          {isOpen
                            ? lang === 'ku'
                              ? 'چالاککراوە لەلایەن ئەدمینەوە'
                              : 'Activated by Admin'
                            : lang === 'ku'
                              ? 'چاوەڕوانی چالاککردن'
                              : 'Awaiting activation'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
            )}

            {/* Digital Pass Result OR Check-in Form */}
            {passResult ? (
              <section className="rounded-3xl border border-emerald-200 bg-white p-6 sm:p-8 shadow-md space-y-6">
                <div className="flex flex-col items-center text-center space-y-3">
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-2xl shadow-sm ${
                      passResult.record.status === 'on_time'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {passResult.record.status === 'on_time' ? (
                      <CheckCircle2 className="h-9 w-9" />
                    ) : (
                      <Clock className="h-9 w-9" />
                    )}
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-slate-900">
                      {passResult.alreadyCheckedIn ? dict.alreadyTitle : dict.successTitle}
                    </h2>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {dict.digitalPassTitle}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold shadow-xs bg-slate-100">
                    <span
                      className={
                        passResult.record.status === 'on_time'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }
                    >
                      {passResult.record.status === 'on_time'
                        ? dict.statusOnTime
                        : `${dict.statusLate} (${passResult.record.minutesLate} ${dict.minutesLateText})`}
                    </span>
                  </div>
                </div>

                {/* Employee Ticket Details */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">{dict.fullNameLabel}</p>
                    <p className="font-bold text-slate-900 mt-0.5">{passResult.record.fullName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{dict.departmentLabel}</p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {passResult.record.department}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{dict.phoneLabel}</p>
                    <p className="font-semibold text-slate-800 mt-0.5 tabular-nums" dir="ltr">
                      {passResult.record.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{dict.checkedInAtLabel}</p>
                    <p className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                      {formatTimestamp(passResult.record.checkedInAt)}
                    </p>
                  </div>
                </div>

                {/* 3-Day Progress Bar */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-teal-600" />
                      {dict.attendanceProgressTitle}
                    </span>
                    <span className="tabular-nums text-teal-700">
                      {passResult.progress.filter((p) => p.status !== null).length} /{' '}
                      {passResult.progress.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {passResult.progress.map((p) => (
                      <div
                        key={p.session_id}
                        className={`rounded-xl border p-3 text-xs ${
                          p.status
                            ? 'border-emerald-200 bg-emerald-50/70'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-slate-800">
                            {lang === 'ku' ? p.title_ku : p.title_en || p.title_ku}
                          </span>
                          {p.status ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                          {p.session_date}
                        </p>
                        <p className="mt-1 font-semibold text-[11px]">
                          {p.status === 'on_time' && (
                            <span className="text-emerald-700">{dict.statusOnTime}</span>
                          )}
                          {p.status === 'late' && (
                            <span className="text-amber-700">
                              {dict.statusLate} ({p.minutes_late} {dict.minutes})
                            </span>
                          )}
                          {p.status === 'excused' && (
                            <span className="text-blue-700">{dict.statusExcused}</span>
                          )}
                          {!p.status && (
                            <span className="text-slate-400">
                              {lang === 'ku' ? 'تۆمار نەکراوە' : 'Pending'}
                            </span>
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <p className="text-xs text-slate-500">{dict.editDetailsHint}</p>
                  <button
                    type="button"
                    onClick={switchToBlankForm}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{dict.switchEmployeeBtn}</span>
                  </button>
                </div>
              </section>
            ) : !selectedSession?.is_open ? (
              <section className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm space-y-3">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <Lock className="h-7 w-7" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'ku'
                    ? 'تۆمارکردن لە ئێستادا داخراوە'
                    : 'Check-In Is Currently Closed'}
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  {lang === 'ku'
                    ? 'هیچ ڕۆژێکی خولەکە لە ئێستادا لەلایەن بەڕێوەبەرەوە چالاک نەکراوە. تکایە چاوەڕێ بکە تا ڕۆژی چالاک دەکرێتەوە.'
                    : 'No training day is currently activated by the administrator. Please check back once the session opens.'}
                </p>
              </section>
            ) : (
              <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{dict.formTitle}</h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-500">{dict.formSubtitle}</p>
                  </div>

                  {!useQuickMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowLookup((v) => !v);
                        setLookupError('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>{dict.quickLookupAction}</span>
                    </button>
                  )}
                </div>

                {/* Returning-Employee Lookup Drawer */}
                {showLookup && !useQuickMode && (
                  <form
                    onSubmit={handleLookup}
                    className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-teal-900">{dict.quickLookupHint}</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        placeholder={dict.lookupPlaceholder}
                        className="flex-1 rounded-xl border border-teal-200 bg-white px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={lookupBusy}
                        className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                      >
                        {lookupBusy ? '...' : dict.lookupBtn}
                      </button>
                    </div>
                    {lookupError && <p className="text-xs text-rose-600">{lookupError}</p>}
                  </form>
                )}

                {errorMsg && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Quick 1-Tap Mode for Returning Employee */}
                {useQuickMode && savedProfile ? (
                  <form onSubmit={handleSubmitCheckIn} className="space-y-4">
                    <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-emerald-50/60 p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
                            <UserCheck className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-teal-700">
                              {dict.welcomeBackTitle}
                            </p>
                            <p className="text-base font-bold text-slate-900">
                              {savedProfile.fullName}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={switchToBlankForm}
                          className="text-xs font-semibold text-slate-600 underline hover:text-slate-900 cursor-pointer"
                        >
                          {dict.switchEmployeeBtn}
                        </button>
                      </div>

                      <p className="text-xs text-slate-600">{dict.welcomeBackDesc}</p>

                      <div className="flex flex-wrap gap-2 text-xs text-slate-700 pt-1">
                        <span className="rounded-lg bg-white/90 px-2.5 py-1 border border-teal-100">
                          {savedProfile.department}
                        </span>
                        <span className="rounded-lg bg-white/90 px-2.5 py-1 border border-teal-100 tabular-nums" dir="ltr">
                          {savedProfile.phone}
                        </span>
                        {savedProfile.employeeCode && (
                          <span className="rounded-lg bg-white/90 px-2.5 py-1 border border-teal-100 tabular-nums">
                            {savedProfile.employeeCode}
                          </span>
                        )}
                      </div>
                    </div>

                    {course.require_daily_pin && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {dict.dailyPinLabel} *
                        </label>
                        <div className="relative">
                          <KeyRound className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={dailyPin}
                            onChange={(e) => setDailyPin(e.target.value)}
                            placeholder={dict.dailyPinPlaceholder}
                            className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !selectedSession?.is_open}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 px-6 py-4 text-sm font-bold text-white shadow-md shadow-teal-600/20 transition hover:from-teal-700 hover:to-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{dict.submittingBtn}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-5 w-5" />
                          <span>
                            {dict.oneTapBtn} (
                            {selectedSession
                              ? lang === 'ku'
                                ? selectedSession.title_ku
                                : selectedSession.title_en || selectedSession.title_ku
                              : ''}
                            )
                          </span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSubmitCheckIn} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {dict.fullNameLabel} *
                        </label>
                        <div className="relative">
                          <User className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                          <input
                            type="text"
                            required
                            minLength={2}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder={dict.fullNamePlaceholder}
                            className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                          />
                        </div>
                        <p className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] font-semibold text-amber-900">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>{dict.passportNameNotice}</span>
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-bold text-slate-700">
                            {dict.departmentLabel} *
                          </label>
                          {isCustomDepartment && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomDeptMode(false);
                                setDepartment('');
                              }}
                              className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                            >
                              {lang === 'ku' ? 'هەڵبژاردن لە لیست' : 'Choose from list'}
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Building2 className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5 pointer-events-none" />
                          {isCustomDepartment ? (
                            <input
                              type="text"
                              required
                              minLength={2}
                              value={department}
                              onChange={(e) => setDepartment(e.target.value)}
                              placeholder={dict.departmentPlaceholder}
                              className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                            />
                          ) : (
                            <select
                              required
                              value={departmentOptions.includes(department) ? department : ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === OTHER_DEPT_VALUE) {
                                  setCustomDeptMode(true);
                                  setDepartment('');
                                } else {
                                  setCustomDeptMode(false);
                                  setDepartment(val);
                                }
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                            >
                              <option value="" disabled>
                                {lang === 'ku' ? 'بەشەکەت هەڵبژێرە...' : 'Select your department...'}
                              </option>
                              {departmentOptions.map((deptName) => (
                                <option key={deptName} value={deptName}>
                                  {lang === 'en'
                                    ? deptDisplayMap.get(deptName) || deptName
                                    : deptName}
                                </option>
                              ))}
                              <option value={OTHER_DEPT_VALUE}>
                                {lang === 'ku'
                                  ? '+ بەشێکی تر (خۆم دەینووسم)'
                                  : '+ Other department (type manually)'}
                              </option>
                            </select>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {dict.phoneLabel} *
                        </label>
                        <div className="relative">
                          <Phone className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                          <input
                            type="tel"
                            required
                            dir="ltr"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder={dict.phonePlaceholder}
                            className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm tabular-nums focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none text-start"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {dict.employeeCodeLabel}
                        </label>
                        <div className="relative">
                          <Hash className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                          <input
                            type="text"
                            value={employeeCode}
                            onChange={(e) => setEmployeeCode(e.target.value)}
                            placeholder={dict.employeeCodePlaceholder}
                            className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {dict.jobTitleLabel}
                        </label>
                        <div className="relative">
                          <Briefcase className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                          <input
                            type="text"
                            value={jobTitle}
                            onChange={(e) => setJobTitle(e.target.value)}
                            placeholder={dict.jobTitlePlaceholder}
                            className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                          />
                        </div>
                      </div>

                      {course.require_daily_pin && (
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            {dict.dailyPinLabel} *
                          </label>
                          <div className="relative">
                            <KeyRound className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                            <input
                              type="text"
                              inputMode="numeric"
                              required
                              value={dailyPin}
                              onChange={(e) => setDailyPin(e.target.value)}
                              placeholder={dict.dailyPinPlaceholder}
                              className="w-full rounded-xl border border-slate-300 bg-white ps-10 pe-4 py-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || !selectedSession?.is_open}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 px-6 py-4 text-sm font-bold text-white shadow-md shadow-teal-600/20 transition hover:from-teal-700 hover:to-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{dict.submittingBtn}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-5 w-5" />
                          <span>{dict.submitBtn}</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* Other Active Courses Switcher (if multiple active courses exist) */}
            {data.otherCourses.length > 1 && (
              <section className="rounded-2xl border border-slate-200 bg-white/80 p-4">
                <p className="text-xs font-bold text-slate-600 mb-2.5">
                  {lang === 'ku' ? 'خولە چالاکەکانی تر:' : 'Other Active Courses:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.otherCourses.map((oc) => (
                    <Link
                      key={oc.id}
                      href={`/c/${oc.slug}`}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                        oc.id === course.id
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
                      }`}
                    >
                      {lang === 'ku' ? oc.title_ku : oc.title_en || oc.title_ku}
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

