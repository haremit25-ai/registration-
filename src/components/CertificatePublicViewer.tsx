'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, Globe, Loader2, Printer, ShieldAlert } from 'lucide-react';
import { CertificateSheet } from '@/components/CertificateSheet';
import {
  formatCourseDateRange,
  mergeCertificateDefaults,
  PAPER_SIZE_DIMENSIONS,
  type CertificateRenderVars,
} from '@/lib/certificate-defaults';
import { resolveDepartmentDisplay } from '@/lib/i18n';
import type { CourseRecord, CourseSessionAdmin, Lang } from '@/lib/types';

interface CertificateViewPayload {
  course: CourseRecord;
  sessions: CourseSessionAdmin[];
  organization: { organizationNameKu: string; organizationNameEn: string };
  departmentItems: Array<{ name: string; name_en: string | null }>;
  employee: {
    employeeId: string;
    fullName: string;
    department: string;
    phoneLast4: string;
    employeeCode: string | null;
    jobTitle: string | null;
  };
}

export default function CertificatePublicViewer({ token }: { token: string }) {
  const [lang, setLang] = useState<Lang>('ku');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [payload, setPayload] = useState<CertificateViewPayload | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/certificates/view?token=${encodeURIComponent(token)}`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(json.error || 'Certificate not found');
          return;
        }
        setPayload(json as CertificateViewPayload);
      } catch {
        if (active) setErrorMsg('Failed to load certificate.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  const resolvedConfig = useMemo(() => {
    if (!payload) return null;
    const orgDisplay =
      lang === 'ku'
        ? payload.organization.organizationNameKu
        : payload.organization.organizationNameEn;
    return mergeCertificateDefaults(payload.course, payload.sessions, orgDisplay, lang);
  }, [payload, lang]);

  const dim = useMemo(() => {
    const orient = resolvedConfig?.orientation || 'landscape';
    const paper = resolvedConfig?.paperPreset || 'a4';
    return PAPER_SIZE_DIMENSIONS[paper][orient];
  }, [resolvedConfig]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const avail = Math.max(260, el.clientWidth - 16);
      setScale(Math.min(1, avail / dim.width));
    };
    const raf = requestAnimationFrame(update);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [dim.width, payload]);

  const vars: CertificateRenderVars | null = useMemo(() => {
    if (!payload || !resolvedConfig) return null;
    const effectiveDataLang: 'ku' | 'en' =
      resolvedConfig.contentLang === 'en'
        ? 'en'
        : resolvedConfig.contentLang === 'ku'
          ? 'ku'
          : resolvedConfig.direction === 'ltr'
            ? 'en'
            : resolvedConfig.direction === 'rtl'
              ? 'ku'
              : lang;

    const { course, sessions, organization, departmentItems, employee } = payload;
    const orgKu = organization.organizationNameKu;
    const orgEn = organization.organizationNameEn;
    const courseKu = course.title_ku || course.title_en || '';
    const courseEn = course.title_en || course.title_ku || '';
    const locKu = course.location_ku || course.location_en || '';
    const locEn = course.location_en || course.location_ku || '';
    const instKu = course.instructor_name || course.instructor_name_en || '';
    const instEn = course.instructor_name_en || course.instructor_name || '';
    const deptKu = employee.department;
    const deptEn = resolveDepartmentDisplay(employee.department, 'en', departmentItems);

    return {
      name: employee.fullName,
      department: effectiveDataLang === 'en' ? deptEn : deptKu,
      department_ku: deptKu,
      department_en: deptEn,
      course: effectiveDataLang === 'en' ? courseEn : courseKu,
      course_ku: courseKu,
      course_en: courseEn,
      date: formatCourseDateRange(sessions),
      days: String(sessions.length || 3),
      instructor: effectiveDataLang === 'en' ? instEn : instKu,
      instructor_ku: instKu,
      instructor_en: instEn,
      location: effectiveDataLang === 'en' ? locEn : locKu,
      location_ku: locKu,
      location_en: locEn,
      code: employee.employeeCode || employee.phoneLast4 || '001',
      org: effectiveDataLang === 'en' ? orgEn : orgKu,
      org_ku: orgKu,
      org_en: orgEn,
    };
  }, [payload, resolvedConfig, lang]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 shadow-sm border border-slate-200">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm font-semibold text-slate-700">Loading Certificate...</span>
        </div>
      </div>
    );
  }

  if (errorMsg || !payload || !resolvedConfig || !vars) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white border border-rose-200 p-8 text-center space-y-3 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="text-base font-bold text-slate-900">
            {lang === 'ku' ? 'بڕوانامەکە نەدۆزرایەوە' : 'Certificate Not Found'}
          </h1>
          <p className="text-xs text-slate-500">{errorMsg}</p>
        </div>
      </div>
    );
  }

  return (
    <div dir={lang === 'ku' ? 'rtl' : 'ltr'} className="min-h-screen print:min-h-0 bg-slate-100">
      <style>{`
        @media print {
          @page {
            size: ${dim.cssSize};
            margin: 0 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: ${dim.mmWidth}mm !important;
            height: auto !important;
            background: #ffffff !important;
          }
          .cert-print-page {
            width: ${dim.mmWidth}mm !important;
            height: ${(dim.mmHeight - 0.3).toFixed(1)}mm !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .cert-print-sheet-scaler {
            transform: scale(0.996);
            transform-origin: top left;
          }
        }
      `}</style>

      {/* Top Toolbar (Hidden on Print) */}
      <header className="print:hidden sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'ku' ? 'بڕوانامەی پەسەندکراو' : 'Verified Certificate'}</span>
              </div>
              <p className="text-xs font-bold text-slate-900 truncate">
                {payload.employee.fullName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ku' ? 'en' : 'ku'))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600" />
              <span>{lang === 'ku' ? 'English' : 'کوردی'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 shadow-xs cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>
                {lang === 'ku' ? 'چاپکردن / داگرتن وەک PDF' : 'Print / Save PDF'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Screen Preview */}
      <main className="print:hidden mx-auto max-w-6xl px-3 py-6 sm:px-6">
        <div
          ref={stageRef}
          className="rounded-3xl border border-slate-200 bg-slate-200/70 p-2 sm:p-5 flex justify-center overflow-hidden"
        >
          <div
            style={{
              width: `${Math.round(dim.width * scale)}px`,
              height: `${Math.round(dim.height * scale)}px`,
            }}
            className="relative shadow-2xl rounded-sm overflow-hidden bg-white"
          >
            <div
              style={{
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
              dir="ltr"
            >
              <CertificateSheet
                config={resolvedConfig}
                courseLogos={payload.course.logos || []}
                vars={vars}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Printable Page */}
      <div className="hidden print:block print:m-0 print:p-0" dir="ltr">
        <div className="cert-print-page">
          <div className="cert-print-sheet-scaler">
            <CertificateSheet
              config={resolvedConfig}
              courseLogos={payload.course.logos || []}
              vars={vars}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

