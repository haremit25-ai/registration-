'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Filter,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import { CourseLogoBar } from '@/components/CourseLogoBar';
import { resolveDepartmentDisplay, t } from '@/lib/i18n';
import { formatTimeShort } from '@/lib/kurdish-helpers';
import { downloadCsvFile, type MatrixEmployeeRow } from '@/lib/report-export';
import type {
  AttendanceLogItem,
  AttendanceStatus,
  CourseRecord,
  CourseSessionAdmin,
  DepartmentItem,
  Lang,
} from '@/lib/types';

export type ReportCompletionFilter =
  | 'all'
  | 'present_day'
  | 'absent_day'
  | 'completed'
  | 'partial'
  | 'on_time'
  | 'late';

interface AdminReportPanelProps {
  lang: Lang;
  orgDisplay: string;
  adminName: string;
  course: CourseRecord;
  sessions: CourseSessionAdmin[];
  logs: AttendanceLogItem[];
  matrixRows: MatrixEmployeeRow[];
  departments: string[];
  departmentItems?: DepartmentItem[];
}

function formatBaghdadTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Baghdad',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function AdminReportPanel({
  lang,
  orgDisplay,
  adminName,
  course,
  sessions,
  logs,
  matrixRows,
  departments,
  departmentItems,
}: AdminReportPanelProps) {
  const dict = t(lang);
  const formatDept = (rawDept: string) =>
    resolveDepartmentDisplay(rawDept, lang, departmentItems);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dayFilter, setDayFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<ReportCompletionFilter>('all');

  // Report section visibility options
  const [includePhone, setIncludePhone] = useState(true);
  const [includeDayTable, setIncludeDayTable] = useState(true);
  const [includeDeptTable, setIncludeDeptTable] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(true);

  const [generatedAt, setGeneratedAt] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const nowStr = new Intl.DateTimeFormat('en-GB', {
          timeZone: course.timezone || 'Asia/Baghdad',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date());
        setGeneratedAt(nowStr);
      } catch {
        setGeneratedAt('');
      }
    });
    return () => {
      active = false;
    };
  }, [course.timezone, lang, statusFilter, deptFilter, dayFilter]);

  const activeDayFilter = useMemo(() => {
    if (dayFilter === 'all') return 'all';
    return sessions.some((s) => s.id === dayFilter) ? dayFilter : 'all';
  }, [sessions, dayFilter]);

  const visibleSessions = useMemo(
    () =>
      activeDayFilter === 'all'
        ? sessions
        : sessions.filter((s) => s.id === activeDayFilter),
    [sessions, activeDayFilter]
  );

  const targetDayForAbsent =
    activeDayFilter !== 'all' ? activeDayFilter : sessions[0]?.id || '';

  const totalSessions = sessions.length;

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matrixRows.filter((emp) => {
      if (deptFilter !== 'all' && emp.department !== deptFilter) return false;

      if (q) {
        const hit =
          emp.fullName.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q) ||
          emp.phone.toLowerCase().includes(q) ||
          (emp.employeeCode || '').toLowerCase().includes(q);
        if (!hit) return false;
      }

      const visibleRecs = visibleSessions
        .map((s) => emp.bySessionId.get(s.id))
        .filter((r): r is AttendanceLogItem => Boolean(r));

      if (statusFilter === 'present_day') {
        return visibleRecs.length > 0;
      }
      if (statusFilter === 'absent_day' && targetDayForAbsent) {
        return !emp.bySessionId.has(targetDayForAbsent);
      }
      if (statusFilter === 'completed') {
        return totalSessions > 0 && emp.attendedCount >= totalSessions;
      }
      if (statusFilter === 'partial') {
        return totalSessions > 0 && emp.attendedCount > 0 && emp.attendedCount < totalSessions;
      }
      if (statusFilter === 'on_time') {
        return visibleRecs.length > 0 && visibleRecs.every((r) => r.status === 'on_time');
      }
      if (statusFilter === 'late') {
        return visibleRecs.some((r) => r.status === 'late');
      }
      return true;
    });
  }, [
    matrixRows,
    deptFilter,
    searchQuery,
    statusFilter,
    visibleSessions,
    targetDayForAbsent,
    totalSessions,
  ]);

  const filteredEmpIds = useMemo(
    () => new Set(filteredEmployees.map((e) => e.employeeId)),
    [filteredEmployees]
  );

  const filteredLogs = useMemo(() => {
    const visibleIds = new Set(visibleSessions.map((s) => s.id));
    return logs.filter(
      (l) => filteredEmpIds.has(l.employee_id) && visibleIds.has(l.session_id)
    );
  }, [logs, filteredEmpIds, visibleSessions]);

  // Summary metrics over filtered pool
  const reportStats = useMemo(() => {
    const participants = filteredEmployees.length;
    const completers =
      visibleSessions.length > 0
        ? filteredEmployees.filter((emp) =>
            visibleSessions.every((s) => emp.bySessionId.has(s.id))
          ).length
        : 0;
    const totalCheckins = filteredLogs.length;
    const onTimeCount = filteredLogs.filter((l) => l.status === 'on_time').length;
    const lateCount = filteredLogs.filter((l) => l.status === 'late').length;
    const excusedCount = filteredLogs.filter((l) => l.status === 'excused').length;
    const onTimeRate =
      totalCheckins > 0 ? Math.round((onTimeCount / totalCheckins) * 100) : 0;

    return {
      participants,
      completers,
      totalCheckins,
      onTimeCount,
      lateCount,
      excusedCount,
      onTimeRate,
    };
  }, [filteredEmployees, filteredLogs, visibleSessions]);

  // Per-day breakdown over filtered pool
  const dayBreakdown = useMemo(() => {
    const poolCount = filteredEmployees.length;
    return visibleSessions.map((sess) => {
      let present = 0;
      let onTime = 0;
      let late = 0;
      let excused = 0;

      for (const emp of filteredEmployees) {
        const rec = emp.bySessionId.get(sess.id);
        if (!rec) continue;
        present += 1;
        if (rec.status === 'on_time') onTime += 1;
        else if (rec.status === 'late') late += 1;
        else if (rec.status === 'excused') excused += 1;
      }

      const absent = Math.max(0, poolCount - present);
      const rate = poolCount > 0 ? Math.round((present / poolCount) * 100) : 0;
      return { sess, present, onTime, late, excused, absent, rate };
    });
  }, [visibleSessions, filteredEmployees]);

  // Per-department breakdown over filtered pool
  const departmentBreakdown = useMemo(() => {
    const visibleIds = new Set(visibleSessions.map((s) => s.id));
    const map = new Map<
      string,
      {
        department: string;
        employees: number;
        completers: number;
        checkins: number;
        onTime: number;
        late: number;
        excused: number;
      }
    >();

    for (const emp of filteredEmployees) {
      let entry = map.get(emp.department);
      if (!entry) {
        entry = {
          department: emp.department,
          employees: 0,
          completers: 0,
          checkins: 0,
          onTime: 0,
          late: 0,
          excused: 0,
        };
        map.set(emp.department, entry);
      }
      entry.employees += 1;
      if (
        visibleSessions.length > 0 &&
        visibleSessions.every((s) => emp.bySessionId.has(s.id))
      ) {
        entry.completers += 1;
      }
      for (const [sid, rec] of emp.bySessionId.entries()) {
        if (!visibleIds.has(sid)) continue;
        entry.checkins += 1;
        if (rec.status === 'on_time') entry.onTime += 1;
        else if (rec.status === 'late') entry.late += 1;
        else if (rec.status === 'excused') entry.excused += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.employees - a.employees);
  }, [filteredEmployees, visibleSessions]);

  const formatRecordCell = (rec?: AttendanceLogItem): string => {
    if (!rec) return lang === 'ku' ? 'ئامادەنەبوو' : 'Absent';
    const time = formatBaghdadTime(rec.checked_in_at);
    if (rec.status === 'on_time') return `${dict.statusOnTime} (${time})`;
    if (rec.status === 'late') {
      return `${dict.statusLate} +${rec.minutes_late}m (${time})`;
    }
    return `${dict.statusExcused} (${time})`;
  };

  const statusBadgeClass = (status?: AttendanceStatus): string => {
    if (status === 'on_time') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
    if (status === 'late') {
      return 'border-amber-200 bg-amber-50 text-amber-800';
    }
    if (status === 'excused') {
      return 'border-blue-200 bg-blue-50 text-blue-800';
    }
    return 'border-slate-200 bg-slate-50 text-slate-400';
  };

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (deptFilter !== 'all') {
      parts.push(
        `${dict.departmentLabel}: ${resolveDepartmentDisplay(deptFilter, lang, departmentItems)}`
      );
    }
    if (activeDayFilter !== 'all') {
      const dayObj = sessions.find((s) => s.id === activeDayFilter);
      if (dayObj) {
        parts.push(`${dict.dayPrefix} ${dayObj.day_number} (${dayObj.session_date})`);
      }
    }
    if (statusFilter !== 'all') {
      const labelMap: Record<Exclude<ReportCompletionFilter, 'all'>, string> = {
        present_day: lang === 'ku' ? 'ئامادەبووان' : 'Present',
        absent_day: (() => {
          const dayObj = sessions.find((s) => s.id === targetDayForAbsent);
          return lang === 'ku'
            ? `ئامادەنەبووان لە (${dayObj ? `${dict.dayPrefix} ${dayObj.day_number}` : ''})`
            : `Absent on ${dayObj ? `Day ${dayObj.day_number}` : ''}`;
        })(),
        completed: lang === 'ku' ? 'تەواوکردنی هەموو ڕۆژەکان' : 'Completed All Days',
        partial: lang === 'ku' ? 'بەشداری بەشەکی' : 'Partial Attendance',
        on_time: lang === 'ku' ? 'تەنها کاتپارێزەکان' : 'All On-Time',
        late: lang === 'ku' ? 'دواکەوتووان' : 'Has Late Check-In',
      };
      parts.push(labelMap[statusFilter]);
    }
    if (searchQuery.trim()) {
      parts.push(`"${searchQuery.trim()}"`);
    }
    return parts.join(' • ');
  }, [
    deptFilter,
    activeDayFilter,
    statusFilter,
    searchQuery,
    sessions,
    targetDayForAbsent,
    dict,
    lang,
    departmentItems,
  ]);

  const exportFullReportCsv = () => {
    const rows: string[][] = [
      [orgDisplay],
      [
        lang === 'ku' ? 'ڕاپۆرتی خول' : 'Course Report',
        lang === 'ku' ? course.title_ku : course.title_en || course.title_ku,
      ],
      [
        lang === 'ku' ? 'بەرواری دەرهێنان' : 'Generated At',
        generatedAt,
        lang === 'ku' ? 'ئامادەکار' : 'Prepared By',
        adminName,
      ],
      [],
      [
        lang === 'ku' ? 'کۆی بەشداربووان' : 'Participants',
        String(reportStats.participants),
        lang === 'ku' ? 'تەواوکاران' : 'Completed All Days',
        String(reportStats.completers),
        lang === 'ku' ? 'کۆی تۆمارەکان' : 'Total Check-Ins',
        String(reportStats.totalCheckins),
        lang === 'ku' ? 'ڕێژەی کاتپارێزی' : 'On-Time Rate',
        `${reportStats.onTimeRate}%`,
      ],
      [],
      [lang === 'ku' ? '--- پوختەی ڕۆژەکان ---' : '--- Daily Breakdown ---'],
      [
        dict.dayPrefix,
        lang === 'ku' ? 'بەروار' : 'Date',
        lang === 'ku' ? 'ئامادەبووان' : 'Present',
        dict.statusOnTime,
        dict.statusLate,
        dict.statusExcused,
        lang === 'ku' ? 'ئامادەنەبوو' : 'Absent',
        '%',
      ],
      ...dayBreakdown.map((d) => [
        `${dict.dayPrefix} ${d.sess.day_number}`,
        d.sess.session_date,
        String(d.present),
        String(d.onTime),
        String(d.late),
        String(d.excused),
        String(d.absent),
        `${d.rate}%`,
      ]),
      [],
      [lang === 'ku' ? '--- لیستی بەشداربووان ---' : '--- Participants Matrix ---'],
      [
        '#',
        dict.fullNameLabel,
        dict.departmentLabel,
        ...(includePhone ? [dict.phoneLabel] : []),
        dict.employeeCodeLabel,
        ...visibleSessions.map((s) => `${dict.dayPrefix} ${s.day_number} (${s.session_date})`),
        lang === 'ku' ? 'کۆی ئامادەبوون' : 'Total',
        lang === 'ku' ? 'ئەنجام' : 'Completion',
      ],
      ...filteredEmployees.map((emp, idx) => {
        const visibleAttended = visibleSessions.filter((s) =>
          emp.bySessionId.has(s.id)
        ).length;
        return [
          String(idx + 1),
          emp.fullName,
          formatDept(emp.department),
          ...(includePhone ? [emp.phone] : []),
          emp.employeeCode || '',
          ...visibleSessions.map((s) => formatRecordCell(emp.bySessionId.get(s.id))),
          `${visibleAttended}/${visibleSessions.length}`,
          visibleSessions.length > 0 && visibleAttended >= visibleSessions.length
            ? lang === 'ku'
              ? 'تەواوکەر'
              : 'Completed'
            : lang === 'ku'
              ? 'بەشەکی'
              : 'Partial',
        ];
      }),
    ];

    downloadCsvFile(`${course.slug}-full-report.csv`, rows);
  };

  const exportDepartmentReportCsv = () => {
    const rows: string[][] = [
      [
        '#',
        dict.departmentLabel,
        lang === 'ku' ? 'ژمارەی بەشداربووان' : 'Participants',
        lang === 'ku' ? 'تەواوکردنی هەموو ڕۆژەکان' : 'Full Completers',
        lang === 'ku' ? 'کۆی تۆمارەکان' : 'Total Check-Ins',
        dict.statusOnTime,
        dict.statusLate,
        dict.statusExcused,
      ],
      ...departmentBreakdown.map((d, idx) => [
        String(idx + 1),
        formatDept(d.department),
        String(d.employees),
        String(d.completers),
        String(d.checkins),
        String(d.onTime),
        String(d.late),
        String(d.excused),
      ]),
    ];
    downloadCsvFile(`${course.slug}-departments-report.csv`, rows);
  };

  const exportDetailedLogsCsv = () => {
    const rows: string[][] = [
      [
        '#',
        dict.dayPrefix,
        lang === 'ku' ? 'بەروار' : 'Date',
        dict.fullNameLabel,
        dict.departmentLabel,
        ...(includePhone ? [dict.phoneLabel] : []),
        dict.employeeCodeLabel,
        lang === 'ku' ? 'دۆخ' : 'Status',
        lang === 'ku' ? 'خولەک دواکەوتن' : 'Minutes Late',
        dict.checkedInAtLabel,
        lang === 'ku' ? 'شێواز' : 'Method',
      ],
      ...filteredLogs.map((l, idx) => [
        String(idx + 1),
        String(l.day_number),
        l.session_date,
        l.full_name,
        formatDept(l.department),
        ...(includePhone ? [l.phone] : []),
        l.employee_code || '',
        l.status,
        String(l.minutes_late),
        new Date(l.checked_in_at).toLocaleString('en-GB', {
          timeZone: course.timezone || 'Asia/Baghdad',
        }),
        l.check_in_method,
      ]),
    ];
    downloadCsvFile(`${course.slug}-detailed-logs-report.csv`, rows);
  };

  return (
    <div className="space-y-6">
      {/* Controls & Export Bar (Hidden on Print / PDF) */}
      <div className="print:hidden rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Filter className="h-4 w-4 text-teal-600" />
              <span>
                {lang === 'ku'
                  ? 'دەرهێنانی ڕاپۆرت و ئاماری فەرمی خول'
                  : 'Official Course Reports & Exports'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'ku'
                ? 'فلتەرەکان دیاری بکە و ڕاپۆرتەکە وەک PDF چاپ بکە یان دایبەزێنە بۆ Excel.'
                : 'Filter participants and print as PDF or export to Excel-compatible CSV.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:from-teal-700 hover:to-emerald-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>{lang === 'ku' ? 'چاپکردن / دەرهێنانی PDF' : 'Print / Export PDF'}</span>
            </button>

            <button
              type="button"
              onClick={exportFullReportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              <span>{lang === 'ku' ? 'ڕاپۆرتی گشتی (Excel)' : 'Full Report (CSV)'}</span>
            </button>

            <button
              type="button"
              onClick={exportDepartmentReportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Building2 className="h-3.5 w-3.5 text-teal-600" />
              <span>{lang === 'ku' ? 'ڕاپۆرتی بەشەکان' : 'Departments CSV'}</span>
            </button>

            <button
              type="button"
              onClick={exportDetailedLogsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5 text-teal-600" />
              <span>{lang === 'ku' ? 'تۆماری وردی کات' : 'Detailed Logs CSV'}</span>
            </button>
          </div>
        </div>

        {/* Filter Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="relative">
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
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">{dict.allDepts}</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {formatDept(d)}
              </option>
            ))}
          </select>

          <select
            value={activeDayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">{dict.allDays}</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {dict.dayPrefix} {s.day_number} ({s.session_date})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value as ReportCompletionFilter;
              setStatusFilter(next);
              if (next === 'absent_day' && activeDayFilter === 'all' && sessions[0]) {
                setDayFilter(sessions[0].id);
              }
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">{lang === 'ku' ? 'هەموو بەشداربووان' : 'All Participants'}</option>
            <option value="present_day">
              {activeDayFilter !== 'all'
                ? lang === 'ku'
                  ? 'ئامادەبووان (لەم ڕۆژەدا)'
                  : 'Present on Selected Day'
                : lang === 'ku'
                  ? 'ئامادەبووان (لانیکەم یەک ڕۆژ)'
                  : 'Attended Any Day'}
            </option>
            <option value="absent_day">
              {lang === 'ku' ? 'ئامادەنەبووان لە ڕۆژی دیاریکراودا' : 'Absent on Selected Day'}
            </option>
            <option value="completed">
              {lang === 'ku' ? 'تەواوکارانی هەموو ڕۆژەکان (100%)' : 'Completed All Days (100%)'}
            </option>
            <option value="partial">
              {lang === 'ku' ? 'بەشداری بەشەکی (نوقسان)' : 'Partial Attendance'}
            </option>
            <option value="on_time">
              {lang === 'ku' ? 'بێ دواکەوتن (لە کاتی خۆیدا)' : 'On-Time Only'}
            </option>
            <option value="late">
              {lang === 'ku' ? 'دواکەوتووەکان' : 'Late Check-in'}
            </option>
          </select>
        </div>

        {/* Report Display Toggles */}
        <div className="flex flex-wrap gap-4 pt-1 border-t border-slate-100 text-xs text-slate-600">
          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includeDayTable}
              onChange={(e) => setIncludeDayTable(e.target.checked)}
              className="h-3.5 w-3.5 accent-teal-600"
            />
            <span>{lang === 'ku' ? 'خشتەی ڕۆژەکان' : 'Daily Summary'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includeDeptTable}
              onChange={(e) => setIncludeDeptTable(e.target.checked)}
              className="h-3.5 w-3.5 accent-teal-600"
            />
            <span>{lang === 'ku' ? 'خشتەی بەشەکان' : 'Department Summary'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includePhone}
              onChange={(e) => setIncludePhone(e.target.checked)}
              className="h-3.5 w-3.5 accent-teal-600"
            />
            <span>{lang === 'ku' ? 'پیشاندانی ژمارەی مۆبایل' : 'Include Phone Column'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includeSignatures}
              onChange={(e) => setIncludeSignatures(e.target.checked)}
              className="h-3.5 w-3.5 accent-teal-600"
            />
            <span>{lang === 'ku' ? 'بەشی واژۆ و مۆر' : 'Signature Footer'}</span>
          </label>
        </div>
      </div>

      {/* PRINTABLE / LIVE PREVIEW REPORT DOCUMENT */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs print:border-0 print:shadow-none print:p-0 space-y-6">
        {/* Official Report Header */}
        <div className="border-b border-slate-200 pb-5 space-y-4">
          {(course.logos?.length ?? 0) > 0 && (
            <CourseLogoBar logos={course.logos} variant="light-card" />
          )}

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                {orgDisplay}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                {lang === 'ku'
                  ? 'ڕاپۆرتی فەرمی ئامادەبووانی خول'
                  : 'Official Training Attendance Report'}
              </h2>
              <p className="text-sm font-semibold text-slate-700 mt-1">
                {lang === 'ku' ? course.title_ku : course.title_en || course.title_ku}
              </p>
              {filterSummaryText && (
                <p className="mt-1.5 inline-block rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                  {filterSummaryText}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs space-y-1 min-w-[210px]">
              <p className="flex justify-between gap-4">
                <span className="text-slate-500">
                  {lang === 'ku' ? 'ئامادەکار:' : 'Prepared by:'}
                </span>
                <span className="font-bold text-slate-900">{adminName}</span>
              </p>
              <p className="flex justify-between gap-4">
                <span className="text-slate-500">
                  {lang === 'ku' ? 'کات و بەروار:' : 'Generated:'}
                </span>
                <span className="font-semibold text-slate-800 tabular-nums" dir="ltr">
                  {generatedAt || '—'}
                </span>
              </p>
              {course.instructor_name && (
                <p className="flex justify-between gap-4">
                  <span className="text-slate-500">{dict.instructorLabel}:</span>
                  <span className="font-semibold text-slate-800">{course.instructor_name}</span>
                </p>
              )}
              {course.location_ku && (
                <p className="flex justify-between gap-4">
                  <span className="text-slate-500">{dict.locationLabel}:</span>
                  <span className="font-semibold text-slate-800 max-w-[180px] truncate">
                    {lang === 'ku' ? course.location_ku : course.location_en || course.location_ku}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">
              {lang === 'ku' ? 'کۆی بەشداربووان' : 'Participants'}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {reportStats.participants}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="text-[11px] font-semibold text-emerald-700">
              {lang === 'ku' ? 'تەواوکردنی خول' : 'Full Attendance'}
            </p>
            <p className="mt-1 text-xl font-bold text-emerald-800 tabular-nums">
              {reportStats.completers}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">
              {lang === 'ku' ? 'کۆی تۆمارەکان' : 'Total Check-Ins'}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {reportStats.totalCheckins}
            </p>
          </div>
          <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5">
            <p className="text-[11px] font-semibold text-teal-700">{dict.kpiOnTimeRate}</p>
            <p className="mt-1 text-xl font-bold text-teal-800 tabular-nums">
              {reportStats.onTimeRate}%
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-semibold text-amber-800">{dict.statusLate}</p>
            <p className="mt-1 text-xl font-bold text-amber-900 tabular-nums">
              {reportStats.lateCount}
            </p>
          </div>
        </div>

        {/* Daily Breakdown Table */}
        {includeDayTable && sessions.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-teal-600" />
              <span>
                {lang === 'ku' ? 'پوختەی ئامادەبوون بەپێی ڕۆژەکان' : 'Attendance by Session Day'}
              </span>
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="px-3.5 py-2.5 text-start">{dict.dayPrefix}</th>
                    <th className="px-3.5 py-2.5 text-start">
                      {lang === 'ku' ? 'بەروار و کات' : 'Date & Time'}
                    </th>
                    <th className="px-3.5 py-2.5 text-center">
                      {lang === 'ku' ? 'ئامادەبوو' : 'Present'}
                    </th>
                    <th className="px-3.5 py-2.5 text-center">{dict.statusOnTime}</th>
                    <th className="px-3.5 py-2.5 text-center">{dict.statusLate}</th>
                    <th className="px-3.5 py-2.5 text-center">
                      {lang === 'ku' ? 'ئامادەنەبوو' : 'Absent'}
                    </th>
                    <th className="px-3.5 py-2.5 text-end">
                      {lang === 'ku' ? 'ڕێژەی بەشداری' : 'Rate'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dayBreakdown.map((d) => (
                    <tr key={d.sess.id}>
                      <td className="px-3.5 py-2.5 font-bold text-slate-900">
                        {lang === 'ku'
                          ? d.sess.title_ku
                          : d.sess.title_en || d.sess.title_ku}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-600">
                        {d.sess.session_date} ({formatTimeShort(d.sess.start_time)} -{' '}
                        {formatTimeShort(d.sess.end_time)})
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-bold text-slate-900 tabular-nums">
                        {d.present}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-semibold text-emerald-700 tabular-nums">
                        {d.onTime}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-semibold text-amber-700 tabular-nums">
                        {d.late}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-semibold text-slate-500 tabular-nums">
                        {d.absent}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-bold text-teal-800 tabular-nums">
                        {d.rate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Department Breakdown Table */}
        {includeDeptTable && departmentBreakdown.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-teal-600" />
              <span>
                {lang === 'ku'
                  ? 'ئاماری بەشداربوون بەپێی بەشەکان'
                  : 'Attendance by Department'}
              </span>
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="px-3.5 py-2.5 text-start">{dict.departmentLabel}</th>
                    <th className="px-3.5 py-2.5 text-center">
                      {lang === 'ku' ? 'بەشداربووان' : 'Participants'}
                    </th>
                    <th className="px-3.5 py-2.5 text-center">
                      {lang === 'ku' ? 'تەواوکردن' : 'Full Attendance'}
                    </th>
                    <th className="px-3.5 py-2.5 text-center">
                      {lang === 'ku' ? 'تۆمارەکان' : 'Check-Ins'}
                    </th>
                    <th className="px-3.5 py-2.5 text-center">{dict.statusOnTime}</th>
                    <th className="px-3.5 py-2.5 text-center">{dict.statusLate}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departmentBreakdown.map((dept) => (
                    <tr key={dept.department}>
                      <td className="px-3.5 py-2.5 font-bold text-slate-900">
                        {formatDept(dept.department)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-bold tabular-nums">
                        {dept.employees}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-bold text-emerald-700 tabular-nums">
                        {dept.completers}
                      </td>
                      <td className="px-3.5 py-2.5 text-center tabular-nums">{dept.checkins}</td>
                      <td className="px-3.5 py-2.5 text-center text-emerald-700 font-semibold tabular-nums">
                        {dept.onTime}
                      </td>
                      <td className="px-3.5 py-2.5 text-center text-amber-700 font-semibold tabular-nums">
                        {dept.late}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Participants Matrix Report Table */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-teal-600" />
            <span>
              {lang === 'ku'
                ? 'خشتەی تەواوی بەشداربووان'
                : 'Detailed Participant Attendance List'}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
              {filteredEmployees.length}
            </span>
          </h3>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-start text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-3 py-2.5 text-start w-9">#</th>
                  <th className="px-3 py-2.5 text-start">{dict.fullNameLabel}</th>
                  <th className="px-3 py-2.5 text-start">{dict.departmentLabel}</th>
                  {includePhone && (
                    <th className="px-3 py-2.5 text-start">{dict.phoneLabel}</th>
                  )}
                  {visibleSessions.map((s) => (
                    <th key={s.id} className="px-3 py-2.5 text-center whitespace-nowrap">
                      <div>
                        {dict.dayPrefix} {s.day_number}
                      </div>
                      <div className="text-[10px] font-normal text-slate-400 tabular-nums">
                        {s.session_date}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center">
                    {lang === 'ku' ? 'کۆی گشتی' : 'Total'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={(includePhone ? 5 : 4) + visibleSessions.length}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      {lang === 'ku'
                        ? 'هیچ بەشداربوویەک بەپێی ئەم فلتەرانە نەدۆزرایەوە.'
                        : 'No participants match the current filters.'}
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp, idx) => {
                    const visibleAttended = visibleSessions.filter((s) =>
                      emp.bySessionId.has(s.id)
                    ).length;
                    const completed =
                      visibleSessions.length > 0 && visibleAttended >= visibleSessions.length;
                    return (
                      <tr key={emp.employeeId} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2.5 text-slate-400 tabular-nums font-semibold">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900">{emp.fullName}</p>
                          {emp.employeeCode && (
                            <p className="text-[10px] text-slate-500 tabular-nums">
                              {emp.employeeCode}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{formatDept(emp.department)}</td>
                        {includePhone && (
                          <td className="px-3 py-2.5 tabular-nums text-slate-600" dir="ltr">
                            {emp.phone}
                          </td>
                        )}
                        {visibleSessions.map((s) => {
                          const rec = emp.bySessionId.get(s.id);
                          return (
                            <td key={s.id} className="px-2.5 py-2.5 text-center">
                              <span
                                className={`inline-flex items-center justify-center rounded-lg border px-2 py-1 text-[10px] font-bold whitespace-nowrap ${statusBadgeClass(
                                  rec?.status
                                )}`}
                              >
                                {formatRecordCell(rec)}
                              </span>
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                              completed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {completed && <CheckCircle2 className="h-3 w-3" />}
                            {visibleAttended}/{visibleSessions.length}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Official Signature Footer */}
        {includeSignatures && (
          <div className="pt-8 mt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
            <div className="space-y-8">
              <p className="font-bold text-slate-700">
                {lang === 'ku' ? 'ئامادەکردنی ڕاپۆرت' : 'Prepared By'}
              </p>
              <div className="border-t border-dashed border-slate-300 pt-2 text-slate-600 font-semibold">
                {adminName}
              </div>
            </div>
            <div className="space-y-8">
              <p className="font-bold text-slate-700">
                {lang === 'ku' ? 'ڕێکخەری خول' : 'Course Coordinator'}
              </p>
              <div className="border-t border-dashed border-slate-300 pt-2 text-slate-400">
                {lang === 'ku' ? 'ناو و واژۆ' : 'Name & Signature'}
              </div>
            </div>
            <div className="space-y-8">
              <p className="font-bold text-slate-700">
                {lang === 'ku' ? 'پەسەندکردنی کارگێڕی / مۆر' : 'Management Approval'}
              </p>
              <div className="border-t border-dashed border-slate-300 pt-2 text-slate-400">
                {lang === 'ku' ? 'واژۆ و مۆر' : 'Signature & Stamp'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

