'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  Palette,
  PenTool,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Type,
  Upload,
  Users,
} from 'lucide-react';
import {
  A4_DIMENSIONS,
  CertificateSheet,
} from '@/components/CertificateSheet';
import { SignaturePadModal } from '@/components/SignaturePadModal';
import {
  CERTIFICATE_FONT_OPTIONS,
  CERTIFICATE_TEMPLATES,
  CERTIFICATE_VARIABLE_TOKENS,
  formatCourseDateRange,
  getCertificateTextPreset,
  mergeCertificateDefaults,
  type CertificateRenderVars,
} from '@/lib/certificate-defaults';
import { resizeImageFileToDataUrl } from '@/lib/image-utils';
import { t } from '@/lib/i18n';
import type { MatrixEmployeeRow } from '@/lib/report-export';
import type {
  CertificateConfig,
  CertificateCustomBackground,
  CertificateFontKey,
  CertificateSignature,
  CourseLogoItem,
  CourseRecord,
  CourseSessionAdmin,
  Lang,
} from '@/lib/types';

type StudioSection = 'design' | 'content' | 'style' | 'branding' | 'recipients';

const ACCENT_SWATCHES = [
  '#0f5c52',
  '#0d9488',
  '#1e3a5f',
  '#85581e',
  '#881337',
  '#1e293b',
  '#b45309',
];

interface AdminCertificatePanelProps {
  lang: Lang;
  orgDisplay: string;
  course: CourseRecord;
  sessions: CourseSessionAdmin[];
  matrixRows: MatrixEmployeeRow[];
  departments: string[];
  onCourseUpdated: (updatedCourse: CourseRecord) => void;
  showToast: (msg: string) => void;
}

export default function AdminCertificatePanel({
  lang,
  orgDisplay,
  course,
  sessions,
  matrixRows,
  departments,
  onCourseUpdated,
  showToast,
}: AdminCertificatePanelProps) {
  const dict = t(lang);

  // Studio config state (per course — parent keys by course.id)
  const [config, setConfig] = useState<CertificateConfig>(() =>
    mergeCertificateDefaults(course, sessions, orgDisplay)
  );

  const resolvedConfig = useMemo(
    () => mergeCertificateDefaults({ ...course, certificate_config: config }, sessions, orgDisplay),
    [course, config, sessions, orgDisplay]
  );

  const [studioTab, setStudioTab] = useState<StudioSection>('design');
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Custom background URL / logo URL helpers
  const [bgUrlDraft, setBgUrlDraft] = useState('');
  const [bgNameDraft, setBgNameDraft] = useState('');
  const [certLogoUrlDraft, setCertLogoUrlDraft] = useState('');

  // Signature pad modal state
  const [signingSigId, setSigningSigId] = useState<string | null>(null);

  // Recipients & batch printing
  const [recipientEligibility, setRecipientEligibility] = useState<'completed' | 'all'>('all');
  const [recipientDept, setRecipientDept] = useState('all');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>(() =>
    matrixRows.map((m) => m.employeeId)
  );
  const [previewEmployeeId, setPreviewEmployeeId] = useState<string>(
    matrixRows[0]?.employeeId || '__sample__'
  );
  const [customPreviewName, setCustomPreviewName] = useState('');
  const [printMode, setPrintMode] = useState<'single' | 'batch'>('single');

  // Responsive A4 Preview scale
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(0.55);

  const orientation = resolvedConfig.orientation || 'landscape';
  const dim = A4_DIMENSIONS[orientation];

  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;

    const updateScale = () => {
      const availW = Math.max(240, el.clientWidth - 16);
      setPreviewScale(Math.min(1, availW / dim.width));
    };
    const raf = requestAnimationFrame(updateScale);
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [dim.width]);

  const totalSessions = sessions.length;
  const filteredRecipients = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return matrixRows.filter((emp) => {
      if (
        recipientEligibility === 'completed' &&
        (totalSessions === 0 || emp.attendedCount < totalSessions)
      ) {
        return false;
      }
      if (recipientDept !== 'all' && emp.department !== recipientDept) return false;
      if (q) {
        const hit =
          emp.fullName.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q) ||
          emp.phone.toLowerCase().includes(q) ||
          (emp.employeeCode || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [matrixRows, recipientEligibility, recipientDept, recipientSearch, totalSessions]);

  const selectedSet = useMemo(() => new Set(selectedEmpIds), [selectedEmpIds]);

  const buildVarsForEmployee = (emp?: MatrixEmployeeRow): CertificateRenderVars => {
    const dateRange = formatCourseDateRange(sessions);
    const courseTitle =
      resolvedConfig.direction === 'ltr'
        ? course.title_en || course.title_ku
        : lang === 'ku'
          ? course.title_ku
          : course.title_en || course.title_ku;
    const loc =
      resolvedConfig.direction === 'ltr'
        ? course.location_en || course.location_ku || ''
        : course.location_ku || course.location_en || '';

    if (!emp) {
      return {
        name: customPreviewName.trim() || 'ARAS MOHAMMED QADIR',
        department: departments[0] || (lang === 'ku' ? 'بەشی نموونە' : 'Sample Department'),
        course: courseTitle,
        date: dateRange,
        days: String(sessions.length || 3),
        instructor: course.instructor_name || '',
        location: loc,
        code: '0001',
        org: orgDisplay,
      };
    }

    return {
      name: customPreviewName.trim() && previewEmployeeId === '__sample__' ? customPreviewName.trim() : emp.fullName,
      department: emp.department,
      course: courseTitle,
      date: dateRange,
      days: String(sessions.length || 3),
      instructor: course.instructor_name || '',
      location: loc,
      code: emp.employeeCode || emp.phone.slice(-4) || '001',
      org: orgDisplay,
    };
  };

  const previewEmployee = useMemo(
    () =>
      previewEmployeeId === '__sample__'
        ? undefined
        : matrixRows.find((e) => e.employeeId === previewEmployeeId) || matrixRows[0],
    [previewEmployeeId, matrixRows]
  );

  const previewVars = buildVarsForEmployee(
    previewEmployeeId === '__sample__' ? undefined : previewEmployee
  );

  const batchEmployees = useMemo(
    () => filteredRecipients.filter((emp) => selectedSet.has(emp.employeeId)),
    [filteredRecipients, selectedSet]
  );

  const printVarsList: CertificateRenderVars[] =
    printMode === 'batch' && batchEmployees.length > 0
      ? batchEmployees.map((emp) => buildVarsForEmployee(emp))
      : [previewVars];

  const handleSaveConfig = async (nextCfg?: CertificateConfig) => {
    const payloadCfg = nextCfg || config;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/courses/${course.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          certificateOnly: true,
          certificateConfig: payloadCfg,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        course?: CourseRecord;
        error?: string;
      };
      if (!res.ok || !json.course) {
        showToast(
          json.error ||
            (lang === 'ku' ? 'پاشەکەوتکردن سەرکەوتوو نەبوو' : 'Failed to save certificate config')
        );
        return;
      }
      onCourseUpdated(json.course);
      showToast(
        lang === 'ku'
          ? 'تێمپلەیت و ڕێکخستنەکانی بڕوانامە پاشەکەوت کران'
          : 'Certificate design saved'
      );
    } catch {
      showToast(lang === 'ku' ? 'هەڵەی پەیوەندی ڕوویدا' : 'Network error');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectBuiltInTemplate = (tplId: string) => {
    const tpl = CERTIFICATE_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setConfig((prev) => ({
      ...prev,
      templateId: tpl.id,
      activeCustomBgId: null,
      accentColor: tpl.defaultAccent,
      titleColor: tpl.defaultTitleColor,
      nameColor: tpl.defaultNameColor,
      bodyColor: tpl.defaultBodyColor,
    }));
  };

  const handleUploadBackground = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAsset(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, {
        maxSide: 1600,
        preferPng: false,
        quality: 0.88,
        maxDataUrlLength: 1_900_000,
      });
      const bgItem: CertificateCustomBackground = {
        id: `bg-${Date.now()}`,
        name: bgNameDraft.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Custom Template',
        imageUrl: dataUrl,
      };
      setConfig((prev) => ({
        ...prev,
        customBackgrounds: [...(prev.customBackgrounds || []).slice(0, 7), bgItem],
        activeCustomBgId: bgItem.id,
      }));
      setBgNameDraft('');
    } catch {
      showToast(lang === 'ku' ? 'بارکردنی باکگراوند سەرکەوتوو نەبوو' : 'Failed to load background');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleAddBgUrl = () => {
    const url = bgUrlDraft.trim();
    if (!url || (!/^https?:\/\//i.test(url) && !url.startsWith('/'))) {
      showToast(lang === 'ku' ? 'بەستەرێکی دروست بە https:// بنووسە' : 'Enter valid https:// URL');
      return;
    }
    const bgItem: CertificateCustomBackground = {
      id: `bg-${Date.now()}`,
      name: bgNameDraft.trim() || `Template ${(config.customBackgrounds?.length || 0) + 1}`,
      imageUrl: url,
    };
    setConfig((prev) => ({
      ...prev,
      customBackgrounds: [...(prev.customBackgrounds || []).slice(0, 7), bgItem],
      activeCustomBgId: bgItem.id,
    }));
    setBgUrlDraft('');
    setBgNameDraft('');
  };

  const handleUploadCertLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAsset(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, {
        maxSide: 420,
        preferPng: true,
      });
      const current = resolvedConfig.useCourseLogos
        ? [...(course.logos || [])]
        : [...(resolvedConfig.logos || [])];
      const nextLogo: CourseLogoItem = {
        id: `cert-logo-${Date.now()}`,
        url: dataUrl,
        alt: file.name.replace(/\.[^.]+$/, '').slice(0, 50) || 'Logo',
      };
      setConfig((prev) => ({
        ...prev,
        useCourseLogos: false,
        logos: [...current.slice(0, 4), nextLogo],
      }));
    } catch {
      showToast(lang === 'ku' ? 'بارکردنی لۆگۆ سەرکەوتوو نەبوو' : 'Failed to load logo');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleAddCertLogoUrl = () => {
    const url = certLogoUrlDraft.trim();
    if (!url || (!/^https?:\/\//i.test(url) && !url.startsWith('/'))) {
      showToast(lang === 'ku' ? 'بەستەرێکی دروست بە https:// بنووسە' : 'Enter valid https:// URL');
      return;
    }
    const current = resolvedConfig.useCourseLogos
      ? [...(course.logos || [])]
      : [...(resolvedConfig.logos || [])];
    const nextLogo: CourseLogoItem = {
      id: `cert-logo-${Date.now()}`,
      url,
      alt: `Logo ${current.length + 1}`,
    };
    setConfig((prev) => ({
      ...prev,
      useCourseLogos: false,
      logos: [...current.slice(0, 4), nextLogo],
    }));
    setCertLogoUrlDraft('');
  };

  const addSignatureSlot = () => {
    const existing = config.signatures || [];
    if (existing.length >= 3) {
      showToast(lang === 'ku' ? 'تا ٣ ئیمزا دەتوانیت دابنێیت' : 'Maximum 3 signatures');
      return;
    }
    const newSig: CertificateSignature = {
      id: `sig-${Date.now()}`,
      name: '',
      title: lang === 'ku' ? 'بەڕێوەبەری خول' : 'Director',
      imageUrl: '',
      heightPx: 54,
    };
    setConfig((prev) => ({
      ...prev,
      signatures: [...(prev.signatures || []), newSig],
    }));
  };

  const updateSignatureSlot = (id: string, patch: Partial<CertificateSignature>) => {
    setConfig((prev) => ({
      ...prev,
      signatures: (prev.signatures || []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleUploadSignatureImage = async (
    sigId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAsset(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, {
        maxSide: 500,
        preferPng: true,
      });
      updateSignatureSlot(sigId, { imageUrl: dataUrl });
    } catch {
      showToast(lang === 'ku' ? 'بارکردنی وێنەی ئیمزا سەرکەوتوو نەبوو' : 'Failed to load signature');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleUploadSealImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAsset(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, {
        maxSide: 360,
        preferPng: true,
      });
      setConfig((prev) => ({ ...prev, showSeal: true, sealImageUrl: dataUrl }));
    } catch {
      showToast(lang === 'ku' ? 'بارکردنی وێنەی مۆر سەرکەوتوو نەبوو' : 'Failed to load stamp');
    } finally {
      setUploadingAsset(false);
    }
  };

  const triggerPrint = (mode: 'single' | 'batch') => {
    if (mode === 'batch' && batchEmployees.length === 0) {
      showToast(
        lang === 'ku'
          ? 'تکایە لانیکەم یەک بەشداربوو هەڵبژێرە بۆ چاپکردن'
          : 'Select at least one recipient to print'
      );
      return;
    }
    setPrintMode(mode);
    // Defer print slightly so React commits the selected print batch into DOM
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const activeSigningSlot = (config.signatures || []).find((s) => s.id === signingSigId);

  return (
    <div className="space-y-6">
      {/* Dynamic @page rule scoped ONLY while Certificates Studio is mounted */}
      <style>{`@media print { @page { size: A4 ${orientation}; margin: 0; } }`}</style>

      {/* Studio Workspace (Hidden when printing) */}
      <div className="print:hidden grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT CONTROLS */}
        <div className="xl:col-span-5 rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {/* Sub-tab Pills */}
          <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-2 pt-2 gap-1">
            {(
              [
                {
                  id: 'design',
                  icon: LayoutTemplate,
                  labelKu: 'تێمپلەیت',
                  labelEn: 'Templates',
                },
                {
                  id: 'content',
                  icon: Type,
                  labelKu: 'تێکستەکان',
                  labelEn: 'Texts',
                },
                {
                  id: 'style',
                  icon: Palette,
                  labelKu: 'فۆنت و ڕەنگ',
                  labelEn: 'Style',
                },
                {
                  id: 'branding',
                  icon: PenTool,
                  labelKu: 'لۆگۆ و ئیمزا',
                  labelEn: 'Logos & Sign',
                },
                {
                  id: 'recipients',
                  icon: Users,
                  labelKu: 'بەشداربووان',
                  labelEn: 'Print List',
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = studioTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStudioTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-t-xl px-3 py-2.5 text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-white text-teal-700 border border-b-0 border-slate-200'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{lang === 'ku' ? item.labelKu : item.labelEn}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
            {/* SUBTAB 1: TEMPLATES & BACKGROUNDS */}
            {studioTab === 'design' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-bold text-slate-800 mb-2">
                    {lang === 'ku'
                      ? 'تێمپلەیتە ئامادەکانی بڕوانامە'
                      : 'Built-in Certificate Templates'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {CERTIFICATE_TEMPLATES.map((tpl) => {
                      const active =
                        !resolvedConfig.activeCustomBgId &&
                        resolvedConfig.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectBuiltInTemplate(tpl.id)}
                          className={`rounded-2xl border p-3 text-start transition cursor-pointer space-y-2 ${
                            active
                              ? 'border-teal-600 ring-2 ring-teal-600/20 bg-teal-50/40'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div
                            className="h-12 w-full rounded-xl border-2 flex items-center justify-center"
                            style={{
                              background: tpl.bgGradient,
                              borderColor: tpl.defaultAccent,
                            }}
                          >
                            <Award
                              className="h-5 w-5"
                              style={{ color: tpl.defaultNameColor }}
                            />
                          </div>
                          <p className="text-[11px] font-bold text-slate-800 leading-snug">
                            {lang === 'ku' ? tpl.nameKu : tpl.nameEn}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Uploaded Backgrounds Library */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <ImagePlus className="h-3.5 w-3.5 text-teal-600" />
                      <span>
                        {lang === 'ku'
                          ? 'تێمپلەیت و باکگراوندی تایبەتی خۆت دابنێ'
                          : 'Upload Custom Background Templates'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'ku'
                        ? 'دەتوانیت چەند وێنەیەکی باکگراوند باربکەیت و هەر کامێکیان پێت خۆش بوو هەڵیبژێریت.'
                        : 'Upload multiple certificate backgrounds and switch between them anytime.'}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={bgNameDraft}
                      onChange={(e) => setBgNameDraft(e.target.value)}
                      placeholder={
                        lang === 'ku' ? 'ناوی تێمپلەیت (ئارەزوومەندانە)' : 'Template name'
                      }
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer shrink-0">
                      {uploadingAsset ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>{lang === 'ku' ? 'بارکردنی وێنە' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadBackground}
                        disabled={uploadingAsset}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={bgUrlDraft}
                      onChange={(e) => setBgUrlDraft(e.target.value)}
                      placeholder="https://... (Optional image URL)"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddBgUrl}
                      disabled={!bgUrlDraft.trim()}
                      className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      {lang === 'ku' ? 'زیادکردن' : 'Add'}
                    </button>
                  </div>

                  {(resolvedConfig.customBackgrounds?.length ?? 0) > 0 && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {(resolvedConfig.customBackgrounds || []).map((bg) => {
                        const active = resolvedConfig.activeCustomBgId === bg.id;
                        return (
                          <div
                            key={bg.id}
                            className={`relative rounded-2xl border p-2 transition space-y-1.5 ${
                              active
                                ? 'border-teal-600 ring-2 ring-teal-600/20 bg-teal-50/40'
                                : 'border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setConfig((prev) => ({
                                  ...prev,
                                  activeCustomBgId: bg.id,
                                }))
                              }
                              className="w-full cursor-pointer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={bg.imageUrl}
                                alt={bg.name}
                                className="h-14 w-full rounded-xl object-cover border border-slate-200"
                              />
                            </button>
                            <div className="flex items-center justify-between gap-1 text-[11px]">
                              <span className="truncate font-bold text-slate-700">
                                {bg.name}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfig((prev) => ({
                                    ...prev,
                                    customBackgrounds: (prev.customBackgrounds || []).filter(
                                      (item) => item.id !== bg.id
                                    ),
                                    activeCustomBgId:
                                      prev.activeCustomBgId === bg.id
                                        ? null
                                        : prev.activeCustomBgId,
                                  }))
                                }
                                className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {resolvedConfig.activeCustomBgId && (
                    <div>
                      <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
                        <span>
                          {lang === 'ku'
                            ? 'ڕوونیی سپی لەسەر باکگراوند (بۆ خوێندنەوەی تێکست)'
                            : 'Background White Wash Opacity'}
                        </span>
                        <span className="tabular-nums">{resolvedConfig.bgOverlayOpacity}%</span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        value={resolvedConfig.bgOverlayOpacity}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            bgOverlayOpacity: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                  )}
                </div>

                {/* Orientation & Accent Color */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {lang === 'ku' ? 'شێوازی کاغەز (A4)' : 'Paper Orientation (A4)'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { val: 'landscape', ku: 'پانی (Landscape)', en: 'Landscape' },
                          { val: 'portrait', ku: 'درێژی (Portrait)', en: 'Portrait' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({ ...prev, orientation: opt.val }))
                          }
                          className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                            orientation === opt.val
                              ? 'border-teal-600 bg-teal-50 text-teal-800'
                              : 'border-slate-200 text-slate-600'
                          }`}
                        >
                          {lang === 'ku' ? opt.ku : opt.en}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {lang === 'ku' ? 'ڕەنگی سەرەکی چوارچێوە' : 'Border & Accent Color'}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({ ...prev, accentColor: hex }))
                          }
                          style={{ backgroundColor: hex }}
                          className={`h-7 w-7 rounded-full border-2 cursor-pointer transition ${
                            resolvedConfig.accentColor === hex
                              ? 'border-slate-900 scale-110'
                              : 'border-white shadow-xs'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={resolvedConfig.accentColor}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, accentColor: e.target.value }))
                        }
                        className="h-7 w-9 rounded cursor-pointer border border-slate-200"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUBTAB 2: DYNAMIC TEXTS & VARIABLES */}
            {studioTab === 'content' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {lang === 'ku' ? 'نموونەی ئامادەکراوی دەق' : 'Quick Text Presets'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'ku', label: 'کوردی' },
                        { id: 'en', label: 'English' },
                        { id: 'bilingual', label: 'کوردی + EN' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const presetTexts = getCertificateTextPreset(p.id);
                          setConfig((prev) => ({ ...prev, ...presetTexts }));
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-teal-50 hover:border-teal-300 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clickable Dynamic Variables */}
                <div className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-3 space-y-2">
                  <p className="text-[11px] font-bold text-teal-900">
                    {lang === 'ku'
                      ? 'کلیلە داینامیکەکان (کلیک بکە بۆ زیادکردن بۆ ناو دەقەکە):'
                      : 'Dynamic Variables (click to append to body paragraph):'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CERTIFICATE_VARIABLE_TOKENS.map((item) => (
                      <button
                        key={item.token}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            bodyText: `${resolvedConfig.bodyText} ${item.token}`,
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                        title={item.token}
                      >
                        <Plus className="h-3 w-3" />
                        <span>{lang === 'ku' ? item.labelKu : item.labelEn}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'ناوی دامەزراوە (سەرەوە)' : 'Top Organization Line'}
                  </label>
                  <input
                    type="text"
                    value={resolvedConfig.orgText}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, orgText: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'سەردێڕی سەرەکی بڕوانامە' : 'Certificate Main Title'}
                  </label>
                  <input
                    type="text"
                    value={resolvedConfig.titleText}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, titleText: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'ژێرناونیشان' : 'Subtitle'}
                    </label>
                    <input
                      type="text"
                      value={resolvedConfig.subtitleText}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, subtitleText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'پێشگری ناو (وەک بەڕێز / Dr.)' : 'Name Prefix'}
                    </label>
                    <input
                      type="text"
                      value={resolvedConfig.namePrefixText}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, namePrefixText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku'
                      ? 'دەقی ناوەڕۆکی بڕوانامە (پشتگیری Enter و Space دەکات)'
                      : 'Body Paragraph (supports Enter & Spaces)'}
                  </label>
                  <textarea
                    rows={4}
                    value={resolvedConfig.bodyText}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, bodyText: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'ku' ? 'دێڕی کۆتایی (Footer Note)' : 'Footer Note'}
                  </label>
                  <input
                    type="text"
                    value={resolvedConfig.footerNoteText}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, footerNoteText: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'بەرواری دەرچوون' : 'Issue Date'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={resolvedConfig.issueDateText}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, issueDateText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'ژمارەی زنجیرەیی (Serial)' : 'Serial Format'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={resolvedConfig.serialFormat}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, serialFormat: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SUBTAB 3: FONTS & STYLES */}
            {studioTab === 'style' && (
              <div className="space-y-5">
                {/* Text Direction & Align */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'ئاڕاستەی دەق' : 'Text Direction'}
                    </label>
                    <select
                      value={resolvedConfig.direction}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          direction: e.target.value as 'auto' | 'rtl' | 'ltr',
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="auto">{lang === 'ku' ? 'خۆکار (Auto)' : 'Auto'}</option>
                      <option value="rtl">{lang === 'ku' ? 'ڕاست بۆ چەپ (RTL)' : 'RTL (Kurdish)'}</option>
                      <option value="ltr">{lang === 'ku' ? 'چەپ بۆ ڕاست (LTR)' : 'LTR (English)'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'ڕێکخستنی تێکست' : 'Alignment'}
                    </label>
                    <select
                      value={resolvedConfig.textAlign}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          textAlign: e.target.value as 'center' | 'right' | 'left',
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="center">{lang === 'ku' ? 'ناوەڕاست' : 'Center'}</option>
                      <option value="right">{lang === 'ku' ? 'لای ڕاست' : 'Right'}</option>
                      <option value="left">{lang === 'ku' ? 'لای چەپ' : 'Left'}</option>
                    </select>
                  </div>
                </div>

                {/* Title Typography */}
                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">
                    {lang === 'ku' ? 'ستایلی سەردێڕ (Title)' : 'Title Style'}
                  </p>
                  <select
                    value={resolvedConfig.titleFont}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        titleFont: e.target.value as CertificateFontKey,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {CERTIFICATE_FONT_OPTIONS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {lang === 'ku' ? f.labelKu : f.labelEn}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="flex justify-between text-[11px] text-slate-500">
                        <span>{lang === 'ku' ? 'قەبارە' : 'Size'}</span>
                        <span className="tabular-nums">{resolvedConfig.titleSizePx}px</span>
                      </label>
                      <input
                        type="range"
                        min={20}
                        max={64}
                        value={resolvedConfig.titleSizePx}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            titleSizePx: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <input
                      type="color"
                      value={resolvedConfig.titleColor}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, titleColor: e.target.value }))
                      }
                      className="h-8 w-10 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Recipient Name Typography */}
                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">
                    {lang === 'ku' ? 'ستایلی ناوی بەشداربوو' : 'Recipient Name Style'}
                  </p>
                  <select
                    value={resolvedConfig.nameFont}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        nameFont: e.target.value as CertificateFontKey,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {CERTIFICATE_FONT_OPTIONS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {lang === 'ku' ? f.labelKu : f.labelEn}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="flex justify-between text-[11px] text-slate-500">
                        <span>{lang === 'ku' ? 'قەبارە' : 'Size'}</span>
                        <span className="tabular-nums">{resolvedConfig.nameSizePx}px</span>
                      </label>
                      <input
                        type="range"
                        min={22}
                        max={68}
                        value={resolvedConfig.nameSizePx}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            nameSizePx: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <input
                      type="color"
                      value={resolvedConfig.nameColor}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, nameColor: e.target.value }))
                      }
                      className="h-8 w-10 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                  <div className="flex gap-3 text-xs pt-1">
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resolvedConfig.nameBold}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, nameBold: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 accent-teal-600"
                      />
                      <span>Bold</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resolvedConfig.nameItalic}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, nameItalic: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 accent-teal-600"
                      />
                      <span>Italic</span>
                    </label>
                  </div>
                </div>

                {/* Body Typography */}
                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">
                    {lang === 'ku' ? 'ستایلی دەقی ناوەڕۆک' : 'Body Paragraph Style'}
                  </p>
                  <select
                    value={resolvedConfig.bodyFont}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        bodyFont: e.target.value as CertificateFontKey,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {CERTIFICATE_FONT_OPTIONS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {lang === 'ku' ? f.labelKu : f.labelEn}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="flex justify-between text-[11px] text-slate-500">
                        <span>{lang === 'ku' ? 'قەبارە' : 'Size'}</span>
                        <span className="tabular-nums">{resolvedConfig.bodySizePx}px</span>
                      </label>
                      <input
                        type="range"
                        min={12}
                        max={30}
                        value={resolvedConfig.bodySizePx}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            bodySizePx: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <input
                      type="color"
                      value={resolvedConfig.bodyColor}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, bodyColor: e.target.value }))
                      }
                      className="h-8 w-10 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SUBTAB 4: LOGOS & ELECTRONIC SIGNATURES */}
            {studioTab === 'branding' && (
              <div className="space-y-5">
                {/* Certificate Logos Section */}
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-800">
                      {lang === 'ku' ? 'لۆگۆکانی سەر بڕوانامە' : 'Certificate Logos'}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          useCourseLogos: true,
                          logos: course.logos || [],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{lang === 'ku' ? 'هاوکاتکردن لە خولەوە' : 'Sync from Course'}</span>
                    </button>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resolvedConfig.useCourseLogos}
                      onChange={(e) => {
                        const useSystem = e.target.checked;
                        setConfig((prev) => ({
                          ...prev,
                          useCourseLogos: useSystem,
                          logos: useSystem
                            ? course.logos || []
                            : prev.logos && prev.logos.length > 0
                              ? prev.logos
                              : [...(course.logos || [])],
                        }));
                      }}
                      className="h-4 w-4 accent-teal-600"
                    />
                    <span>
                      {lang === 'ku'
                        ? 'بە شێوەی خۆکار لۆگۆکانی خول لە سیستەمەکەوە وەربگرێت'
                        : 'Automatically inherit course logos from system'}
                    </span>
                  </label>

                  <div>
                    <label className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                      <span>{lang === 'ku' ? 'بەرزی لۆگۆکان' : 'Logo Height'}</span>
                      <span className="tabular-nums">{resolvedConfig.logoHeightPx}px</span>
                    </label>
                    <input
                      type="range"
                      min={32}
                      max={110}
                      value={resolvedConfig.logoHeightPx}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          logoHeightPx: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-teal-600"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{lang === 'ku' ? 'زیادکردنی لۆگۆی تر' : 'Add Custom Logo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadCertLogo}
                        disabled={uploadingAsset}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={certLogoUrlDraft}
                      onChange={(e) => setCertLogoUrlDraft(e.target.value)}
                      placeholder="https://... (Logo URL)"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddCertLogoUrl}
                      disabled={!certLogoUrlDraft.trim()}
                      className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      {lang === 'ku' ? 'زیادکردن' : 'Add'}
                    </button>
                  </div>

                  {!resolvedConfig.useCourseLogos && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(resolvedConfig.logos || []).map((logo, idx) => (
                        <div
                          key={logo.id}
                          className="relative rounded-xl border border-slate-200 bg-slate-50 p-2 flex items-center gap-2"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={logo.url}
                            alt={logo.alt || `Logo ${idx + 1}`}
                            className="h-9 w-auto max-w-[80px] object-contain"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                useCourseLogos: false,
                                logos: (prev.logos || []).filter((l) => l.id !== logo.id),
                              }))
                            }
                            className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Electronic Signatures Section */}
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <PenTool className="h-3.5 w-3.5 text-teal-600" />
                      <span>
                        {lang === 'ku'
                          ? 'ئیمزای ئەلکترۆنی (تا ٣ ئیمزا)'
                          : 'Electronic Signatures (up to 3)'}
                      </span>
                    </h3>
                    {(config.signatures?.length ?? 0) < 3 && (
                      <button
                        type="button"
                        onClick={addSignatureSlot}
                        className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{lang === 'ku' ? 'زیادکردنی ئیمزا' : 'Add Signature'}</span>
                      </button>
                    )}
                  </div>

                  {(config.signatures?.length ?? 0) === 0 ? (
                    <p className="text-xs text-slate-400">
                      {lang === 'ku'
                        ? 'هیچ ئیمزایەک زیاد نەکراوە. کلیک لە «زیادکردنی ئیمزا» بکە بۆ کێشان یان بارکردنی ئیمزا.'
                        : 'No signatures yet. Click Add Signature to draw or upload one.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {(config.signatures || []).map((sig, idx) => (
                        <div
                          key={sig.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                            <span>
                              {lang === 'ku' ? `ئیمزای #${idx + 1}` : `Signature #${idx + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setConfig((prev) => ({
                                  ...prev,
                                  signatures: (prev.signatures || []).filter(
                                    (item) => item.id !== sig.id
                                  ),
                                }))
                              }
                              className="text-rose-600 hover:bg-rose-50 p-1 rounded cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={sig.name}
                              onChange={(e) =>
                                updateSignatureSlot(sig.id, { name: e.target.value })
                              }
                              placeholder={lang === 'ku' ? 'ناوی ئیمزاکەر' : 'Signer Name'}
                              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={sig.title}
                              onChange={(e) =>
                                updateSignatureSlot(sig.id, { title: e.target.value })
                              }
                              placeholder={lang === 'ku' ? 'ناونیشان / پلە' : 'Title / Role'}
                              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>

                          {sig.imageUrl && (
                            <div className="rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-between">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={sig.imageUrl}
                                alt={sig.name || 'Signature'}
                                className="h-12 w-auto object-contain"
                              />
                              <button
                                type="button"
                                onClick={() => updateSignatureSlot(sig.id, { imageUrl: '' })}
                                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                {lang === 'ku' ? 'لابردنی وێنە' : 'Clear Image'}
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSigningSigId(sig.id)}
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              <PenTool className="h-3 w-3 text-teal-300" />
                              <span>
                                {lang === 'ku' ? 'کێشانی ئیمزای ئەلکترۆنی' : 'Draw E-Signature'}
                              </span>
                            </button>

                            <label className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
                              <Upload className="h-3 w-3" />
                              <span>{lang === 'ku' ? 'بارکردنی وێنە' : 'Upload PNG'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleUploadSignatureImage(sig.id, e)}
                                className="hidden"
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Official Seal / Stamp */}
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resolvedConfig.showSeal}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, showSeal: e.target.checked }))
                      }
                      className="h-4 w-4 accent-teal-600"
                    />
                    <span>{lang === 'ku' ? 'پیشاندانی مۆری بڕوانامە' : 'Show Official Seal / Stamp'}</span>
                  </label>

                  {resolvedConfig.showSeal && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={resolvedConfig.sealLabel}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, sealLabel: e.target.value }))
                        }
                        placeholder="OFFICIAL CERTIFICATE"
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
                          <Upload className="h-3 w-3" />
                          <span>
                            {lang === 'ku' ? 'بارکردنی وێنەی مۆر (ئارەزوومەندانە)' : 'Upload Custom Stamp'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleUploadSealImage}
                            className="hidden"
                          />
                        </label>
                        {resolvedConfig.sealImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfig((prev) => ({ ...prev, sealImageUrl: '' }))
                            }
                            className="text-[11px] text-rose-600 font-semibold hover:underline cursor-pointer"
                          >
                            {lang === 'ku' ? 'مۆری ئامادە' : 'Use Built-in Seal'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUBTAB 5: PARTICIPANTS & BATCH PRINT */}
            {studioTab === 'recipients' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-600">
                    {lang === 'ku'
                      ? 'تاقیکردنەوە بە ناوێکی تایبەت (بێ تۆماربوونیش)'
                      : 'Custom Test / Guest Name Override'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customPreviewName}
                      onChange={(e) => {
                        setCustomPreviewName(e.target.value);
                        setPreviewEmployeeId('__sample__');
                      }}
                      placeholder="ARAS MOHAMMED QADIR"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={recipientEligibility}
                    onChange={(e) =>
                      setRecipientEligibility(e.target.value as 'completed' | 'all')
                    }
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="all">
                      {lang === 'ku' ? 'هەموو تۆمارکراوان' : 'All Participants'}
                    </option>
                    <option value="completed">
                      {lang === 'ku' ? 'تەنها تەواوکارانی هەموو ڕۆژەکان' : 'Full Completers Only'}
                    </option>
                  </select>

                  <select
                    value={recipientDept}
                    onChange={(e) => setRecipientDept(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="all">{dict.allDepts}</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute top-2.5 start-3" />
                  <input
                    type="text"
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    placeholder={dict.searchPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-8 pe-3 py-2 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600 tabular-nums">
                    {lang === 'ku'
                      ? `${batchEmployees.length} لە ${filteredRecipients.length} دیاریکراوە`
                      : `${batchEmployees.length} of ${filteredRecipients.length} selected`}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedEmpIds(filteredRecipients.map((e) => e.employeeId))
                      }
                      className="text-teal-700 font-bold hover:underline cursor-pointer"
                    >
                      {lang === 'ku' ? 'هەڵبژاردنی هەمووی' : 'Select All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedEmpIds([])}
                      className="text-slate-500 font-semibold hover:underline cursor-pointer"
                    >
                      {lang === 'ku' ? 'هیچیان' : 'Clear'}
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 max-h-64 overflow-y-auto">
                  {filteredRecipients.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-400">
                      {lang === 'ku' ? 'هیچ بەشداربوویەک نییە.' : 'No matching participants.'}
                    </p>
                  ) : (
                    filteredRecipients.map((emp) => {
                      const checked = selectedSet.has(emp.employeeId);
                      const isPreviewing = previewEmployeeId === emp.employeeId;
                      return (
                        <div
                          key={emp.employeeId}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                            isPreviewing ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const on = e.target.checked;
                                setSelectedEmpIds((prev) =>
                                  on
                                    ? prev.includes(emp.employeeId)
                                      ? prev
                                      : [...prev, emp.employeeId]
                                    : prev.filter((id) => id !== emp.employeeId)
                                );
                              }}
                              className="h-3.5 w-3.5 accent-teal-600 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">
                                {emp.fullName}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {emp.department} • {emp.attendedCount}/{totalSessions}
                              </p>
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => setPreviewEmployeeId(emp.employeeId)}
                            className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                              isPreviewing
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {lang === 'ku' ? 'پیشاندان' : 'Preview'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Persistent Save & Action Footer on Left Studio */}
          <div className="border-t border-slate-200 bg-slate-50/80 p-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveConfig()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>{lang === 'ku' ? 'پاشەکەوتکردنی دیزاین' : 'Save Design'}</span>
            </button>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => triggerPrint('single')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-teal-600" />
                <span>{lang === 'ku' ? 'پرینتی ئەم دانەیە' : 'Print One'}</span>
              </button>

              <button
                type="button"
                onClick={() => triggerPrint('batch')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-teal-700 hover:to-emerald-700 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ku'
                    ? `پرینتی هەمووی (${batchEmployees.length})`
                    : `Batch Print (${batchEmployees.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT LIVE WYSIWYG A4 PREVIEW */}
        <div className="xl:col-span-7 space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-teal-600" />
              <span className="font-bold text-slate-800">
                {lang === 'ku' ? 'پیشاندانی ڕاستەوخۆی بڕوانامە:' : 'Live A4 Preview:'}
              </span>
              <span className="font-bold text-teal-700">{previewVars.name}</span>
            </div>

            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
              A4 {orientation === 'landscape' ? '297×210mm' : '210×297mm'}
            </span>
          </div>

          <div
            ref={previewContainerRef}
            className="rounded-3xl border border-slate-200 bg-slate-200/70 p-2 sm:p-4 flex justify-center overflow-hidden"
          >
            <div
              style={{
                width: `${Math.round(dim.width * previewScale)}px`,
                height: `${Math.round(dim.height * previewScale)}px`,
              }}
              className="relative shadow-xl rounded-sm overflow-hidden bg-white"
            >
              <div
                style={{
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                }}
                dir="ltr"
              >
                <CertificateSheet
                  config={resolvedConfig}
                  courseLogos={course.logos || []}
                  vars={previewVars}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PRINTABLE A4 PAGES (Rendered cleanly ONLY for window.print()) */}
      <div className="hidden print:block" dir="ltr">
        {printVarsList.map((itemVars, idx) => (
          <div
            key={`${itemVars.name}-${idx}`}
            style={{
              breakAfter: idx < printVarsList.length - 1 ? 'page' : 'auto',
              pageBreakAfter: idx < printVarsList.length - 1 ? 'always' : 'auto',
            }}
          >
            <CertificateSheet
              config={resolvedConfig}
              courseLogos={course.logos || []}
              vars={itemVars}
            />
          </div>
        ))}
      </div>

      {/* Live Electronic Signature Canvas Modal */}
      {activeSigningSlot && (
        <SignaturePadModal
          lang={lang}
          initialName={activeSigningSlot.name}
          initialTitle={activeSigningSlot.title}
          onSave={(dataUrl) => {
            updateSignatureSlot(activeSigningSlot.id, { imageUrl: dataUrl });
            setSigningSigId(null);
          }}
          onClose={() => setSigningSigId(null)}
        />
      )}
    </div>
  );
}
