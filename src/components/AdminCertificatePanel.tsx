'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Award,
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Loader2,
  Minus,
  Move,
  Palette,
  PenTool,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Type,
  Upload,
  Users,
} from 'lucide-react';
import { CertificateSheet } from '@/components/CertificateSheet';
import { SignaturePadModal } from '@/components/SignaturePadModal';
import {
  CERTIFICATE_FONT_OPTIONS,
  CERTIFICATE_TEMPLATES,
  CERTIFICATE_VARIABLE_TOKENS,
  formatCourseDateRange,
  getCertificateTextPreset,
  getDefaultLayerLayouts,
  getEffectiveLogoPlacement,
  LAYER_LABELS,
  mergeCertificateDefaults,
  PAPER_SIZE_DIMENSIONS,
  resolveCertificateText,
  type CertificateRenderVars,
} from '@/lib/certificate-defaults';
import { resizeImageFileToDataUrl } from '@/lib/image-utils';
import { resolveDepartmentDisplay, t } from '@/lib/i18n';
import type { MatrixEmployeeRow } from '@/lib/report-export';
import type {
  CertificateBackgroundMode,
  CertificateConfig,
  CertificateCustomBackground,
  CertificateCustomTextItem,
  CertificateFontKey,
  CertificateLayerKey,
  CertificateLayerPlacement,
  CertificatePaperPreset,
  CertificateSignature,
  CertificateTextBlockStyle,
  CourseLogoItem,
  CourseRecord,
  CourseSessionAdmin,
  DepartmentItem,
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

const CANVAS_BG_SWATCHES = [
  '#ffffff',
  '#fdfaf2',
  '#f0fdfa',
  '#f8fafc',
  '#eff6ff',
  '#fef2f2',
  '#0f172a',
];

const ALL_LAYER_KEYS: CertificateLayerKey[] = [
  'logos',
  'org',
  'title',
  'subtitle',
  'name',
  'body',
  'footer',
  'signatures',
  'seal',
  'serial',
];

interface DragState {
  layer: string;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
}

interface TextStyleBarValue {
  font: CertificateFontKey;
  sizePx: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'center' | 'right' | 'left';
  lineHeight: number;
}

function InlineTextStyleStrip({
  lang,
  styleValue,
  onChange,
}: {
  lang: Lang;
  styleValue: TextStyleBarValue;
  onChange: (patch: Partial<CertificateTextBlockStyle>) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={styleValue.font}
          onChange={(e) => onChange({ font: e.target.value as CertificateFontKey })}
          className="flex-1 min-w-[150px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold"
        >
          {CERTIFICATE_FONT_OPTIONS.map((f) => (
            <option key={f.key} value={f.key}>
              {lang === 'ku' ? f.labelKu : f.labelEn}
            </option>
          ))}
        </select>

        {/* Quick Font Size Stepper */}
        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => onChange({ sizePx: Math.max(10, styleValue.sizePx - 1) })}
            className="px-2 py-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
            title={lang === 'ku' ? 'بچووککردنەوە' : 'Decrease size'}
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="px-2 text-[11px] font-bold text-slate-800 tabular-nums">
            {styleValue.sizePx}px
          </span>
          <button
            type="button"
            onClick={() => onChange({ sizePx: Math.min(72, styleValue.sizePx + 1) })}
            className="px-2 py-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
            title={lang === 'ku' ? 'گەورەکردن' : 'Increase size'}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        <input
          type="color"
          value={styleValue.color}
          onChange={(e) => onChange({ color: e.target.value })}
          title={lang === 'ku' ? 'ڕەنگی تێکست' : 'Text color'}
          className="h-7 w-8 rounded border border-slate-300 cursor-pointer bg-white"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange({ bold: !styleValue.bold })}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
              styleValue.bold
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            B
          </button>
          <button
            type="button"
            onClick={() => onChange({ italic: !styleValue.italic })}
            className={`rounded-lg border px-2.5 py-1 text-[11px] italic font-serif cursor-pointer ${
              styleValue.italic
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            I
          </button>
          {(
            [
              { v: 'right', Icon: AlignRight },
              { v: 'center', Icon: AlignCenter },
              { v: 'left', Icon: AlignLeft },
            ] as const
          ).map(({ v, Icon }) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange({ align: v })}
              className={`rounded-lg border p-1.5 cursor-pointer ${
                styleValue.align === v
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-300 bg-white text-slate-600'
              }`}
            >
              <Icon className="h-3 w-3" />
            </button>
          ))}
        </div>

        {/* Line Height Stepper */}
        <div className="inline-flex items-center gap-1 text-[11px] text-slate-600">
          <span className="font-semibold">
            {lang === 'ku' ? 'بۆشایی دێڕ:' : 'Line:'}
          </span>
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() =>
                onChange({
                  lineHeight: Math.max(1.0, Math.round((styleValue.lineHeight - 0.1) * 10) / 10),
                })
              }
              className="px-1.5 py-1 hover:bg-slate-100 cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="px-1.5 font-bold tabular-nums">{styleValue.lineHeight}</span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  lineHeight: Math.min(2.6, Math.round((styleValue.lineHeight + 0.1) * 10) / 10),
                })
              }
              className="px-1.5 py-1 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AdminCertificatePanelProps {
  lang: Lang;
  orgDisplay: string;
  organizationNameKu?: string;
  organizationNameEn?: string;
  course: CourseRecord;
  sessions: CourseSessionAdmin[];
  matrixRows: MatrixEmployeeRow[];
  departments: string[];
  departmentItems?: DepartmentItem[];
  onCourseUpdated: (updatedCourse: CourseRecord) => void;
  showToast: (msg: string) => void;
}

export default function AdminCertificatePanel({
  lang,
  orgDisplay,
  organizationNameKu,
  organizationNameEn,
  course,
  sessions,
  matrixRows,
  departments,
  departmentItems,
  onCourseUpdated,
  showToast,
}: AdminCertificatePanelProps) {
  const dict = t(lang);

  const [config, setConfig] = useState<CertificateConfig>(() =>
    mergeCertificateDefaults(course, sessions, orgDisplay, lang)
  );

  const resolvedConfig = useMemo(
    () =>
      mergeCertificateDefaults(
        { ...course, certificate_config: config },
        sessions,
        orgDisplay,
        lang
      ),
    [course, config, sessions, orgDisplay, lang]
  );

  const preset = useMemo(
    () =>
      CERTIFICATE_TEMPLATES.find((tpl) => tpl.id === resolvedConfig.templateId) ||
      CERTIFICATE_TEMPLATES[0],
    [resolvedConfig.templateId]
  );

  const orientation = resolvedConfig.orientation || 'landscape';
  const paperPreset = resolvedConfig.paperPreset || 'a4';
  const dim = PAPER_SIZE_DIMENSIONS[paperPreset][orientation];

  const layouts = useMemo(
    () => getDefaultLayerLayouts(orientation, preset, resolvedConfig),
    [orientation, preset, resolvedConfig]
  );

  const [studioTab, setStudioTab] = useState<StudioSection>('design');
  const [selectedLayer, setSelectedLayer] = useState<string>('body');
  const [expandedInlineStyle, setExpandedInlineStyle] = useState<string | null>(null);
  const [activeTextTarget, setActiveTextTarget] = useState<string>('body');
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const customTextRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const quickTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const [showPreviewBorders, setShowPreviewBorders] = useState(false);
  const [quickControlOpen, setQuickControlOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Dragging state
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [snapCenterActive, setSnapCenterActive] = useState(false);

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

  const activeEffectiveLogos = useMemo(() => {
    const hiddenSet = new Set(resolvedConfig.hiddenCourseLogoIds || []);
    const base =
      resolvedConfig.useCourseLogos !== false
        ? (course.logos || []).filter((l) => l.visible !== false && !hiddenSet.has(l.id))
        : (resolvedConfig.logos || []).filter((l) => l.visible !== false);
    return base.slice(0, 5);
  }, [
    resolvedConfig.useCourseLogos,
    resolvedConfig.hiddenCourseLogoIds,
    resolvedConfig.logos,
    course.logos,
  ]);

  const getLayerPlacement = (
    key: string
  ): { visible: boolean; x: number; y: number; width: number } => {
    if (key.startsWith('logo:')) {
      const logoId = key.slice(5);
      const idx = activeEffectiveLogos.findIndex((l) => l.id === logoId);
      const pos = getEffectiveLogoPlacement(
        logoId,
        idx >= 0 ? idx : 0,
        Math.max(1, activeEffectiveLogos.length),
        resolvedConfig,
        layouts.logos
      );
      const allLogoItems =
        resolvedConfig.useCourseLogos !== false
          ? course.logos || []
          : resolvedConfig.logos || [];
      const rawLogo = allLogoItems.find((l) => l.id === logoId);
      const logoVisible = rawLogo
        ? resolvedConfig.useCourseLogos !== false
          ? rawLogo.visible !== false && !(resolvedConfig.hiddenCourseLogoIds || []).includes(logoId)
          : rawLogo.visible !== false
        : true;
      return {
        visible: layouts.logos.visible && logoVisible,
        x: pos.x,
        y: pos.y,
        width: 24,
      };
    }
    if (key.startsWith('custom:')) {
      const id = key.slice(7);
      const found = (resolvedConfig.customTexts || []).find((c) => c.id === id);
      return {
        visible: found?.visible ?? true,
        x: found?.x ?? 50,
        y: found?.y ?? 70,
        width: found?.width ?? 76,
      };
    }
    return layouts[key as CertificateLayerKey] || { visible: true, x: 50, y: 50, width: 80 };
  };

  const getLayerTextStyle = (key: string): TextStyleBarValue | null => {
    if (key.startsWith('custom:')) {
      const id = key.slice(7);
      const found = (resolvedConfig.customTexts || []).find((c) => c.id === id);
      if (!found) return null;
      return {
        font: found.font || layouts.body.font,
        sizePx: found.sizePx ?? layouts.body.sizePx,
        color: found.color || layouts.body.color,
        bold: found.bold ?? false,
        italic: found.italic ?? false,
        align: found.align || layouts.body.align,
        lineHeight: found.lineHeight ?? 1.65,
      };
    }
    const meta = LAYER_LABELS[key as CertificateLayerKey];
    if (!meta?.isText) return null;
    return layouts[key as CertificateLayerKey] as TextStyleBarValue;
  };

  const getLayerDisplayName = (key: string): string => {
    if (key.startsWith('logo:')) {
      const logoId = key.slice(5);
      const list =
        resolvedConfig.useCourseLogos !== false
          ? course.logos || []
          : resolvedConfig.logos || [];
      const idx = list.findIndex((l) => l.id === logoId);
      return lang === 'ku'
        ? `لۆگۆ #${idx >= 0 ? idx + 1 : 1}`
        : `Logo #${idx >= 0 ? idx + 1 : 1}`;
    }
    if (key.startsWith('custom:')) {
      const id = key.slice(7);
      const idx = (resolvedConfig.customTexts || []).findIndex((c) => c.id === id);
      return lang === 'ku'
        ? `تێکستی زیادە #${idx >= 0 ? idx + 1 : 1}`
        : `Custom Text #${idx >= 0 ? idx + 1 : 1}`;
    }
    const meta = LAYER_LABELS[key as CertificateLayerKey];
    return meta ? (lang === 'ku' ? meta.ku : meta.en) : key;
  };

  const updateLayer = (
    layer: string,
    patch: Partial<CertificateTextBlockStyle & CertificateLayerPlacement> & { heightPx?: number }
  ) => {
    if (layer.startsWith('logo:')) {
      const logoId = layer.slice(5);
      setConfig((prev) => ({
        ...prev,
        logoLayouts: {
          ...(prev.logoLayouts || {}),
          [logoId]: {
            ...(prev.logoLayouts?.[logoId] || {}),
            ...(typeof patch.x === 'number' ? { x: patch.x } : {}),
            ...(typeof patch.y === 'number' ? { y: patch.y } : {}),
            ...(typeof patch.heightPx === 'number' ? { heightPx: patch.heightPx } : {}),
          },
        },
      }));
      return;
    }
    if (layer.startsWith('custom:')) {
      const customId = layer.slice(7);
      setConfig((prev) => ({
        ...prev,
        customTexts: (prev.customTexts || []).map((item) =>
          item.id === customId ? { ...item, ...patch } : item
        ),
      }));
      return;
    }
    const builtIn = layer as CertificateLayerKey;
    setConfig((prev) => ({
      ...prev,
      layers: {
        ...(prev.layers || {}),
        [builtIn]: {
          ...((prev.layers?.[builtIn] as Record<string, unknown> | undefined) || {}),
          ...patch,
        },
      },
    }));
  };

  const addCustomTextBlock = () => {
    const newId = `ct-${Date.now()}`;
    const existingCount = (config.customTexts || []).length;
    const newItem: CertificateCustomTextItem = {
      id: newId,
      text:
        lang === 'ku'
          ? 'دەقی نوێ بنووسە... {{name}}'
          : 'Enter custom text... {{name}}',
      visible: true,
      x: 50,
      y: Math.min(82, 68 + existingCount * 6),
      width: 76,
      font: resolvedConfig.bodyFont,
      sizePx: 16,
      color: resolvedConfig.bodyColor,
      bold: false,
      italic: false,
      align: resolvedConfig.textAlign || 'center',
      lineHeight: 1.65,
    };
    setConfig((prev) => ({
      ...prev,
      customTexts: [...(prev.customTexts || []), newItem],
    }));
    const key = `custom:${newId}`;
    setSelectedLayer(key);
    setActiveTextTarget(key);
  };

  const updateCustomTextBlock = (id: string, patch: Partial<CertificateCustomTextItem>) => {
    setConfig((prev) => ({
      ...prev,
      customTexts: (prev.customTexts || []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const removeCustomTextBlock = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      customTexts: (prev.customTexts || []).filter((item) => item.id !== id),
    }));
    if (selectedLayer === `custom:${id}`) {
      setSelectedLayer('body');
    }
    if (activeTextTarget === `custom:${id}`) {
      setActiveTextTarget('body');
    }
  };

  const insertTokenAtCursor = (token: string) => {
    if (activeTextTarget.startsWith('custom:')) {
      const id = activeTextTarget.slice(7);
      const el = customTextRefs.current[id];
      const currentItem = (config.customTexts || []).find((c) => c.id === id);
      if (currentItem) {
        if (el && typeof el.selectionStart === 'number') {
          const start = el.selectionStart;
          const end = el.selectionEnd ?? start;
          const updated =
            currentItem.text.slice(0, start) + token + currentItem.text.slice(end);
          updateCustomTextBlock(id, { text: updated });
          requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + token.length, start + token.length);
          });
        } else {
          updateCustomTextBlock(id, { text: `${currentItem.text} ${token}` });
        }
        return;
      }
    }

    const el = bodyTextareaRef.current;
    const baseText = resolvedConfig.bodyText;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const updated = baseText.slice(0, start) + token + baseText.slice(end);
      setConfig((prev) => ({ ...prev, bodyText: updated }));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      });
    } else {
      setConfig((prev) => ({ ...prev, bodyText: `${baseText} ${token}` }));
    }
  };

  // Dragging mouse/touch listeners
  useEffect(() => {
    if (!dragState) return;
    const scaleFactor = Math.max(0.1, previewScale * ((resolvedConfig.contentScale ?? 100) / 100));

    const handleMove = (e: PointerEvent) => {
      const dxPx = (e.clientX - dragState.startClientX) / scaleFactor;
      const dyPx = (e.clientY - dragState.startClientY) / scaleFactor;
      let nextX = Math.round((dragState.origX + (dxPx / dim.width) * 100) * 10) / 10;
      let nextY = Math.round((dragState.origY + (dyPx / dim.height) * 100) * 10) / 10;
      nextX = Math.min(98, Math.max(2, nextX));
      nextY = Math.min(98, Math.max(2, nextY));

      if (Math.abs(nextX - 50) <= 1.6) {
        nextX = 50;
        setSnapCenterActive(true);
      } else {
        setSnapCenterActive(false);
      }

      updateLayer(dragState.layer, { x: nextX, y: nextY });
    };

    const handleUp = () => {
      setDragState(null);
      setSnapCenterActive(false);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragState, previewScale, dim.width, dim.height, resolvedConfig.contentScale]);

  const handleLayerPointerDown = (
    layer: string,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedLayer(layer);
    const currentLayout = getLayerPlacement(layer);
    setDragState({
      layer,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: currentLayout.x,
      origY: currentLayout.y,
    });
  };

  const handleLayerDoubleClick = (
    layer: string,
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedLayer(layer);
    setQuickControlOpen(true);
    requestAnimationFrame(() => {
      if (layer === 'body' || layer.startsWith('custom:')) {
        quickTextareaRef.current?.focus();
      } else if (!layer.startsWith('logo:') && layer !== 'signatures' && layer !== 'seal') {
        quickInputRef.current?.focus();
      }
    });
  };

  const insertQuickToken = (token: string) => {
    if (selectedLayer.startsWith('custom:')) {
      const id = selectedLayer.slice(7);
      const currentItem = (config.customTexts || []).find((c) => c.id === id);
      if (!currentItem) return;
      const el = quickTextareaRef.current;
      if (el && typeof el.selectionStart === 'number') {
        const start = el.selectionStart;
        const end = el.selectionEnd ?? start;
        const updated =
          currentItem.text.slice(0, start) + token + currentItem.text.slice(end);
        updateCustomTextBlock(id, { text: updated });
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(start + token.length, start + token.length);
        });
      } else {
        updateCustomTextBlock(id, { text: `${currentItem.text} ${token}` });
      }
      return;
    }

    const el = quickTextareaRef.current;
    const baseText = resolvedConfig.bodyText;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const updated = baseText.slice(0, start) + token + baseText.slice(end);
      setConfig((prev) => ({ ...prev, bodyText: updated }));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      });
    } else {
      setConfig((prev) => ({ ...prev, bodyText: `${baseText} ${token}` }));
    }
  };

  const resetAllLayerPositions = () => {
    setConfig((prev) => {
      const nextLayers: NonNullable<CertificateConfig['layers']> = {};
      if (prev.layers) {
        for (const k of ALL_LAYER_KEYS) {
          const entry = prev.layers[k];
          if (!entry) continue;
          const rest = { ...entry };
          delete rest.x;
          delete rest.y;
          delete rest.width;
          nextLayers[k] = rest;
        }
      }
      const nextCustom = (prev.customTexts || []).map((c, i) => ({
        ...c,
        x: 50,
        y: Math.min(82, 68 + i * 6),
        width: 76,
      }));
      return { ...prev, layers: nextLayers, customTexts: nextCustom, logoLayouts: {} };
    });
    showToast(
      lang === 'ku' ? 'شوێنی هەموو بەشەکان گەڕایەوە سەر دۆخی سەرەتایی' : 'All positions reset'
    );
  };

  const toggleLayerVisibility = (layer: string) => {
    if (layer.startsWith('logo:')) {
      toggleSingleLogoVisibility(layer.slice(5));
      return;
    }
    const currentlyVisible = getLayerPlacement(layer).visible;
    updateLayer(layer, { visible: !currentlyVisible });
    if (layer === 'seal') {
      setConfig((prev) => ({ ...prev, showSeal: !currentlyVisible }));
    }
  };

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

  const formatDeptDisplay = (rawDept: string) =>
    resolveDepartmentDisplay(rawDept, lang, departmentItems);

  const buildVarsForEmployee = (emp?: MatrixEmployeeRow): CertificateRenderVars => {
    const dateRange = formatCourseDateRange(sessions);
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

    const orgKu = organizationNameKu || orgDisplay;
    const orgEn = organizationNameEn || orgDisplay;
    const courseKu = course.title_ku || course.title_en || '';
    const courseEn = course.title_en || course.title_ku || '';
    const locKu = course.location_ku || course.location_en || '';
    const locEn = course.location_en || course.location_ku || '';
    const instKu = course.instructor_name || course.instructor_name_en || '';
    const instEn = course.instructor_name_en || course.instructor_name || '';

    const rawSampleDept = departments[0] || departmentItems?.[0]?.name || '';
    const deptKu = emp ? emp.department : rawSampleDept || 'بەشی نموونە';
    const deptEn = emp
      ? resolveDepartmentDisplay(emp.department, 'en', departmentItems)
      : rawSampleDept
        ? resolveDepartmentDisplay(rawSampleDept, 'en', departmentItems)
        : 'Sample Department';

    return {
      name: emp
        ? customPreviewName.trim() && previewEmployeeId === '__sample__'
          ? customPreviewName.trim()
          : emp.fullName
        : customPreviewName.trim() || 'ARAS MOHAMMED QADIR',
      department: effectiveDataLang === 'en' ? deptEn : deptKu,
      department_ku: deptKu,
      department_en: deptEn,
      course: effectiveDataLang === 'en' ? courseEn : courseKu,
      course_ku: courseKu,
      course_en: courseEn,
      date: dateRange,
      days: String(sessions.length || 3),
      instructor: effectiveDataLang === 'en' ? instEn : instKu,
      instructor_ku: instKu,
      instructor_en: instEn,
      location: effectiveDataLang === 'en' ? locEn : locKu,
      location_ku: locKu,
      location_en: locEn,
      code: emp ? emp.employeeCode || emp.phone.slice(-4) || '001' : '0001',
      org: effectiveDataLang === 'en' ? orgEn : orgKu,
      org_ku: orgKu,
      org_en: orgEn,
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
    const tpl = CERTIFICATE_TEMPLATES.find((item) => item.id === tplId);
    if (!tpl) return;
    setConfig((prev) => ({
      ...prev,
      templateId: tpl.id,
      backgroundMode: 'template',
      activeCustomBgId: null,
      showWatermark: true,
      accentColor: tpl.defaultAccent,
      canvasBgColor: tpl.surfaceBg,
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
        name: bgNameDraft.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Template',
        imageUrl: dataUrl,
        visible: true,
      };
      setConfig((prev) => ({
        ...prev,
        backgroundMode: 'custom-image',
        customBackgrounds: [...(prev.customBackgrounds || []).slice(0, 7), bgItem],
        activeCustomBgId: bgItem.id,
        showFrame: false,
        showWatermark: false,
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
      visible: true,
    };
    setConfig((prev) => ({
      ...prev,
      backgroundMode: 'custom-image',
      customBackgrounds: [...(prev.customBackgrounds || []).slice(0, 7), bgItem],
      activeCustomBgId: bgItem.id,
      showFrame: false,
      showWatermark: false,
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
        visible: true,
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
      visible: true,
    };
    setConfig((prev) => ({
      ...prev,
      useCourseLogos: false,
      logos: [...current.slice(0, 4), nextLogo],
    }));
    setCertLogoUrlDraft('');
  };

  const toggleSingleLogoVisibility = (logoId: string) => {
    if (resolvedConfig.useCourseLogos) {
      setConfig((prev) => {
        const list = prev.hiddenCourseLogoIds || [];
        return {
          ...prev,
          hiddenCourseLogoIds: list.includes(logoId)
            ? list.filter((id) => id !== logoId)
            : [...list, logoId],
        };
      });
    } else {
      setConfig((prev) => ({
        ...prev,
        logos: (prev.logos || []).map((l) =>
          l.id === logoId ? { ...l, visible: l.visible === false ? true : false } : l
        ),
      }));
    }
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
      visible: true,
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
      updateLayer('seal', { visible: true });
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
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const activeSigningSlot = (config.signatures || []).find((s) => s.id === signingSigId);
  const selectedLayout = getLayerPlacement(selectedLayer);
  const selectedTextLayout = getLayerTextStyle(selectedLayer);
  const selectedLayerLabel = getLayerDisplayName(selectedLayer);
  const selectedCustomItem = selectedLayer.startsWith('custom:')
    ? (resolvedConfig.customTexts || []).find((c) => c.id === selectedLayer.slice(7))
    : undefined;
  const selectedLogoInfo = selectedLayer.startsWith('logo:')
    ? (() => {
        const logoId = selectedLayer.slice(5);
        const idx = activeEffectiveLogos.findIndex((l) => l.id === logoId);
        const pos = getEffectiveLogoPlacement(
          logoId,
          idx >= 0 ? idx : 0,
          Math.max(1, activeEffectiveLogos.length),
          resolvedConfig,
          layouts.logos
        );
        return { logoId, ...pos };
      })()
    : undefined;

  return (
    <div className="space-y-6">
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
            min-height: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .cert-print-page {
            width: ${dim.mmWidth}mm !important;
            height: ${(dim.mmHeight - 0.3).toFixed(1)}mm !important;
            overflow: hidden !important;
            position: relative !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .cert-print-sheet-scaler {
            transform: scale(0.996);
            transform-origin: top left;
          }
        }
      `}</style>

      {/* Studio Workspace */}
      <div className="print:hidden grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT STUDIO CONTROLS */}
        <div className="xl:col-span-5 rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-2 pt-2 gap-1">
            {(
              [
                { id: 'design', icon: LayoutTemplate, labelKu: 'باکگراوند و قەبارە', labelEn: 'Template' },
                { id: 'content', icon: Type, labelKu: 'تێکستەکان', labelEn: 'Texts' },
                { id: 'style', icon: Layers, labelKu: 'شوێن و ستایل', labelEn: 'Layers & Style' },
                { id: 'branding', icon: PenTool, labelKu: 'لۆگۆ و ئیمزا', labelEn: 'Logos & Sign' },
                { id: 'recipients', icon: Users, labelKu: 'بەشداربووان', labelEn: 'Print List' },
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
            {/* SUBTAB 1: TEMPLATES, BACKGROUNDS, SIZE & SCALE */}
            {studioTab === 'design' && (
              <div className="space-y-5">
                {/* Background Mode Switcher */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Palette className="h-3.5 w-3.5 text-teal-600" />
                    <span>
                      {lang === 'ku'
                        ? 'جۆری باکگراوندی گشتی بڕوانامە'
                        : 'Overall Background Mode'}
                    </span>
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'template', ku: 'تێمپلەیتی ئامادە', en: 'Built-in Theme' },
                        { id: 'solid', ku: 'ڕەنگی یەکپارچە', en: 'Solid Color' },
                        { id: 'transparent', ku: 'بێ باکگراوند (شەفاف)', en: 'Remove Background' },
                        { id: 'custom-image', ku: 'وێنەی تایبەت', en: 'Custom Image' },
                      ] as Array<{ id: CertificateBackgroundMode; ku: string; en: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            backgroundMode: m.id,
                            activeCustomBgId:
                              m.id === 'custom-image'
                                ? prev.activeCustomBgId || prev.customBackgrounds?.[0]?.id || null
                                : prev.activeCustomBgId,
                          }))
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                          resolvedConfig.backgroundMode === m.id
                            ? 'border-teal-600 bg-teal-50 text-teal-800'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {lang === 'ku' ? m.ku : m.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Overall Background Color Picker (for Solid / Custom backdrop) */}
                {resolvedConfig.backgroundMode !== 'transparent' && (
                  <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
                    <label className="block text-xs font-bold text-slate-800">
                      {lang === 'ku'
                        ? 'ڕەنگی باکگراوند بە گشتی'
                        : 'Overall Background Color'}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {CANVAS_BG_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              backgroundMode:
                                prev.backgroundMode === 'custom-image' ? 'custom-image' : 'solid',
                              canvasBgColor: hex,
                            }))
                          }
                          style={{ backgroundColor: hex }}
                          className={`h-7 w-7 rounded-full border-2 cursor-pointer transition ${
                            resolvedConfig.canvasBgColor === hex
                              ? 'border-teal-600 scale-110'
                              : 'border-slate-300'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={resolvedConfig.canvasBgColor}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            backgroundMode:
                              prev.backgroundMode === 'custom-image' ? 'custom-image' : 'solid',
                            canvasBgColor: e.target.value,
                          }))
                        }
                        className="h-7 w-9 rounded border border-slate-200 cursor-pointer"
                      />
                    </div>
                  </div>
                )}

                {/* Built-in Templates */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xs font-bold text-slate-800">
                      {lang === 'ku' ? 'تێمپلەیتە ئامادەکانی سیستەم' : 'Built-in System Templates'}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          backgroundMode:
                            resolvedConfig.backgroundMode === 'template' ? 'solid' : 'template',
                          showWatermark:
                            resolvedConfig.backgroundMode === 'template' ? false : true,
                        }))
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                        resolvedConfig.backgroundMode === 'template'
                          ? 'border-teal-200 bg-teal-50 text-teal-800'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {resolvedConfig.backgroundMode === 'template' ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'ku' ? 'تێمپلەیتی سیستەم دیارە' : 'System Template On'}
                          </span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'ku' ? 'تێمپلەیتی سیستەم شاردراوەتەوە' : 'System Template Hidden'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {CERTIFICATE_TEMPLATES.map((tpl) => {
                      const active =
                        resolvedConfig.backgroundMode === 'template' &&
                        resolvedConfig.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectBuiltInTemplate(tpl.id)}
                          className={`rounded-2xl border p-2.5 text-start transition cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-teal-600 ring-2 ring-teal-600/20 bg-teal-50/40'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div
                            className="h-10 w-full rounded-xl border-2 flex items-center justify-center"
                            style={{
                              background: tpl.bgGradient,
                              borderColor: tpl.defaultAccent,
                            }}
                          >
                            <Award className="h-4 w-4" style={{ color: tpl.defaultNameColor }} />
                          </div>
                          <p className="text-[11px] font-bold text-slate-800 leading-snug">
                            {lang === 'ku' ? tpl.nameKu : tpl.nameEn}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Background Library + Resize/Zoom Controls */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <ImagePlus className="h-3.5 w-3.5 text-teal-600" />
                      <span>
                        {lang === 'ku'
                          ? 'باکگراوند و تێمپلەیتی وێنەی تایبەت'
                          : 'Custom Background Image Library'}
                      </span>
                    </h3>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={bgNameDraft}
                      onChange={(e) => setBgNameDraft(e.target.value)}
                      placeholder={lang === 'ku' ? 'ناوی تێمپلەیت' : 'Template name'}
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer shrink-0">
                      {uploadingAsset ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>{lang === 'ku' ? 'بارکردن' : 'Upload'}</span>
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
                        const active =
                          resolvedConfig.backgroundMode === 'custom-image' &&
                          resolvedConfig.activeCustomBgId === bg.id;
                        const bgVisible = bg.visible !== false;
                        return (
                          <div
                            key={bg.id}
                            className={`rounded-2xl border p-2 transition space-y-1.5 ${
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
                                  backgroundMode: 'custom-image',
                                  activeCustomBgId: bg.id,
                                  showFrame: false,
                                  showWatermark: false,
                                  customBackgrounds: (prev.customBackgrounds || []).map((item) =>
                                    item.id === bg.id ? { ...item, visible: true } : item
                                  ),
                                }))
                              }
                              className="relative w-full cursor-pointer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={bg.imageUrl}
                                alt={bg.name}
                                className={`h-14 w-full rounded-xl object-cover border border-slate-200 transition ${
                                  bgVisible ? '' : 'opacity-35 grayscale'
                                }`}
                              />
                              {!bgVisible && (
                                <span className="absolute inset-0 flex items-center justify-center">
                                  <span className="rounded-md bg-rose-700/90 px-2 py-0.5 text-[10px] font-bold text-white">
                                    {lang === 'ku' ? 'شاراوە' : 'Hidden'}
                                  </span>
                                </span>
                              )}
                            </button>
                            <div className="flex items-center justify-between gap-1 text-[11px]">
                              <span className="truncate font-bold text-slate-700">{bg.name}</span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      backgroundMode:
                                        !bgVisible && prev.activeCustomBgId === bg.id
                                          ? 'custom-image'
                                          : prev.backgroundMode,
                                      customBackgrounds: (prev.customBackgrounds || []).map(
                                        (item) =>
                                          item.id === bg.id
                                            ? { ...item, visible: !bgVisible }
                                            : item
                                      ),
                                    }))
                                  }
                                  title={
                                    bgVisible
                                      ? lang === 'ku'
                                        ? 'شاردنەوەی ئەم وێنەیە'
                                        : 'Hide this background image'
                                      : lang === 'ku'
                                        ? 'پیشاندانەوەی ئەم وێنەیە'
                                        : 'Show this background image'
                                  }
                                  className="p-0.5 rounded hover:bg-slate-100 cursor-pointer"
                                >
                                  {bgVisible ? (
                                    <Eye className="h-3.5 w-3.5 text-teal-600" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                                  )}
                                </button>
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
                                      backgroundMode:
                                        prev.activeCustomBgId === bg.id
                                          ? 'template'
                                          : prev.backgroundMode,
                                    }))
                                  }
                                  className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {resolvedConfig.backgroundMode === 'custom-image' &&
                    resolvedConfig.activeCustomBgId && (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-700">
                            {lang === 'ku' ? 'شێوازی گونجاندن:' : 'Fit:'}
                          </span>
                          <div className="flex gap-1">
                            {(['cover', 'contain', 'fill'] as const).map((fit) => (
                              <button
                                key={fit}
                                type="button"
                                onClick={() => setConfig((prev) => ({ ...prev, bgFit: fit }))}
                                className={`rounded-lg border px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                                  resolvedConfig.bgFit === fit
                                    ? 'border-teal-600 bg-teal-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                {fit}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="flex justify-between text-[11px] font-bold text-slate-600 mb-0.5">
                            <span>
                              {lang === 'ku' ? 'قەبارە / زوومی باکگراوند' : 'Background Image Scale'}
                            </span>
                            <span className="tabular-nums">{resolvedConfig.bgScalePercent}%</span>
                          </label>
                          <input
                            type="range"
                            min={40}
                            max={190}
                            value={resolvedConfig.bgScalePercent}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                bgScalePercent: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-teal-600"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="flex justify-between text-[10px] text-slate-500">
                              <span>X Offset</span>
                              <span className="tabular-nums">{resolvedConfig.bgOffsetX}%</span>
                            </label>
                            <input
                              type="range"
                              min={-40}
                              max={40}
                              value={resolvedConfig.bgOffsetX}
                              onChange={(e) =>
                                setConfig((prev) => ({
                                  ...prev,
                                  bgOffsetX: Number(e.target.value),
                                }))
                              }
                              className="w-full accent-teal-600"
                            />
                          </div>
                          <div>
                            <label className="flex justify-between text-[10px] text-slate-500">
                              <span>Y Offset</span>
                              <span className="tabular-nums">{resolvedConfig.bgOffsetY}%</span>
                            </label>
                            <input
                              type="range"
                              min={-40}
                              max={40}
                              value={resolvedConfig.bgOffsetY}
                              onChange={(e) =>
                                setConfig((prev) => ({
                                  ...prev,
                                  bgOffsetY: Number(e.target.value),
                                }))
                              }
                              className="w-full accent-teal-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="flex justify-between text-[11px] font-bold text-slate-600 mb-0.5">
                            <span>
                              {lang === 'ku'
                                ? 'ڕوونی سپیی سەر باکگراوند'
                                : 'White Overlay Wash'}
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
                      </div>
                    )}
                </div>

                {/* Paper Size, Orientation, Frame & Global Content Scale */}
                <div className="pt-4 border-t border-slate-200 space-y-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {lang === 'ku' ? 'قەبارەی کاغەز' : 'Paper Size'}
                      </label>
                      <select
                        value={paperPreset}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            paperPreset: e.target.value as CertificatePaperPreset,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                      >
                        <option value="a4">A4</option>
                        <option value="a5">A5</option>
                        <option value="letter">Letter</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {lang === 'ku' ? 'ئاڕاستە' : 'Orientation'}
                      </label>
                      <select
                        value={orientation}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            orientation: e.target.value as 'landscape' | 'portrait',
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                      >
                        <option value="landscape">{lang === 'ku' ? 'پانی (Landscape)' : 'Landscape'}</option>
                        <option value="portrait">{lang === 'ku' ? 'درێژی (Portrait)' : 'Portrait'}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                      <span>
                        {lang === 'ku'
                          ? 'گەورە و بچووککردنی ناوەڕۆکی تێمپلەیت'
                          : 'Overall Content Scale'}
                      </span>
                      <span className="tabular-nums">{resolvedConfig.contentScale}%</span>
                    </label>
                    <input
                      type="range"
                      min={65}
                      max={135}
                      value={resolvedConfig.contentScale}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          contentScale: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-teal-600"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, showFrame: !resolvedConfig.showFrame }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        resolvedConfig.showFrame
                          ? 'border-teal-200 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {resolvedConfig.showFrame ? (
                        <Eye className="h-3.5 w-3.5 text-teal-600" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                      )}
                      <span>
                        {lang === 'ku' ? 'چوارچێوەی بڕوانامە' : 'Decorative Frame'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          showWatermark: !resolvedConfig.showWatermark,
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        resolvedConfig.showWatermark
                          ? 'border-teal-200 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {resolvedConfig.showWatermark ? (
                        <Eye className="h-3.5 w-3.5 text-teal-600" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                      )}
                      <span>
                        {lang === 'ku' ? 'نیشانەی ئاوی باکگراوند' : 'Background Watermark'}
                      </span>
                    </button>
                  </div>

                  {resolvedConfig.showFrame && (
                    <div>
                      <label className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                        <span>{lang === 'ku' ? 'دووری چوارچێوە لە لێوارەکان' : 'Frame Inset Padding'}</span>
                        <span className="tabular-nums">{resolvedConfig.framePaddingPx}px</span>
                      </label>
                      <input
                        type="range"
                        min={4}
                        max={72}
                        value={resolvedConfig.framePaddingPx}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            framePaddingPx: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {lang === 'ku' ? 'ڕەنگی سەرەکی چوارچێوە و هێڵەکان' : 'Accent Color'}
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

            {/* SUBTAB 2: DYNAMIC TEXTS & VISIBILITY TOGGLES */}
            {studioTab === 'content' && (
              <div className="space-y-4">
                {/* Certificate Dynamic Data Language */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Globe className="h-3.5 w-3.5 text-teal-600" />
                    <span>
                      {lang === 'ku'
                        ? 'زمانی داتای سەر بڕوانامە (خول، بەش، دامەزراوە، شوێن، ڕاهێنەر)'
                        : 'Certificate Dynamic Data Language'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'auto', ku: 'خۆکار', en: 'Auto' },
                        { id: 'ku', ku: 'کوردی', en: 'Kurdish' },
                        { id: 'en', ku: 'English', en: 'English' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const kuP = getCertificateTextPreset('ku');
                          const enP = getCertificateTextPreset('en');
                          const tgt =
                            opt.id === 'en'
                              ? enP
                              : opt.id === 'ku'
                                ? kuP
                                : lang === 'en'
                                  ? enP
                                  : kuP;
                          const opp =
                            opt.id === 'en' || (opt.id === 'auto' && lang === 'en') ? kuP : enP;
                          setConfig((prev) => ({
                            ...prev,
                            contentLang: opt.id,
                            direction:
                              opt.id === 'en' ? 'ltr' : opt.id === 'ku' ? 'rtl' : prev.direction,
                            titleText:
                              prev.titleText === undefined || prev.titleText === opp.titleText
                                ? tgt.titleText
                                : prev.titleText,
                            subtitleText:
                              prev.subtitleText === undefined ||
                              prev.subtitleText === opp.subtitleText
                                ? tgt.subtitleText
                                : prev.subtitleText,
                            namePrefixText:
                              prev.namePrefixText === undefined ||
                              prev.namePrefixText === opp.namePrefixText
                                ? tgt.namePrefixText
                                : prev.namePrefixText,
                            bodyText:
                              prev.bodyText === undefined || prev.bodyText === opp.bodyText
                                ? tgt.bodyText
                                : prev.bodyText,
                            footerNoteText:
                              prev.footerNoteText === undefined ||
                              prev.footerNoteText === opp.footerNoteText
                                ? tgt.footerNoteText
                                : prev.footerNoteText,
                          }));
                        }}
                        className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                          resolvedConfig.contentLang === opt.id
                            ? 'border-teal-600 bg-teal-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {lang === 'ku' ? opt.ku : opt.en}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {lang === 'ku'
                      ? 'کاتێک English هەڵدەبژێریت، هەموو ناونیشانی خول، بەش، شوێن، ڕاهێنەر و دامەزراوە لە ناوە ئینگلیزییەکانەوە وەردەگیرێن.'
                      : 'When English is selected, course, department, org, location, and instructor use English values.'}
                  </p>
                </div>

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
                      ? 'کلیلە داینامیکەکان (لە شوێنی نیشانەگرەکەدا زیادیان دەکات):'
                      : 'Dynamic Variables (inserts at cursor inside active text box):'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CERTIFICATE_VARIABLE_TOKENS.map((item) => (
                      <button
                        key={item.token}
                        type="button"
                        onClick={() => insertTokenAtCursor(item.token)}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                        title={item.token}
                      >
                        <Plus className="h-3 w-3" />
                        <span>{lang === 'ku' ? item.labelKu : item.labelEn}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Each Text Field with Direct Hide/Show + Inline Style Toggle */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700">
                        {lang === 'ku' ? 'ناوی دامەزراوە (سەرەوەی بڕوانامە)' : 'Top Organization Line'}
                      </label>
                      <div className="flex items-center gap-1.5">
                        {resolvedConfig.orgText ? (
                          <button
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, orgText: '' }))}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            title={lang === 'ku' ? 'لابردن / سڕینەوەی تێکست' : 'Remove text'}
                          >
                            {lang === 'ku' ? 'لابردن' : 'Clear'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, orgText: '{{org}}' }))}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            {lang === 'ku' ? 'گەڕاندنەوەی {{org}}' : 'Restore {{org}}'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedInlineStyle((v) => (v === 'org' ? null : 'org'))
                          }
                          className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                        >
                          {lang === 'ku' ? 'ستایل/فۆنت' : 'Style'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility('org')}
                          title={
                            layouts.org.visible
                              ? lang === 'ku'
                                ? 'شاردنەوەی ئەم تێکستە لەسەر بڕوانامە'
                                : 'Hide organization text on certificate'
                              : lang === 'ku'
                                ? 'پیشاندانەوەی ئەم تێکستە'
                                : 'Show organization text'
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 cursor-pointer"
                        >
                          {layouts.org.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={resolvedConfig.orgText}
                      onFocus={() => setSelectedLayer('org')}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, orgText: e.target.value }))
                      }
                      placeholder={
                        lang === 'ku'
                          ? 'بەتاڵی جێبهێڵە بۆ لابردن، یان تێکستێکی نوێ بنووسە...'
                          : 'Leave blank to remove, or enter custom text...'
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <p className="text-[10px] text-slate-500">
                      {lang === 'ku'
                        ? `ئێستا پیشان دەدرێت: "${resolveCertificateText(resolvedConfig.orgText, previewVars) || '— لابراوە / Empty —'}" • ئەگەر بتەوێت تەواو لایببەیت کلیک لە «لابردن» یان ئایکۆنی چاو بکە.`
                        : `Preview: "${resolveCertificateText(resolvedConfig.orgText, previewVars) || '— Removed / Empty —'}" • Click Clear or the Eye icon to hide it completely.`}
                    </p>
                    {expandedInlineStyle === 'org' && (
                      <InlineTextStyleStrip
                        lang={lang}
                        styleValue={layouts.org}
                        onChange={(patch) => updateLayer('org', patch)}
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        {lang === 'ku' ? 'سەردێڕی سەرەکی بڕوانامە' : 'Certificate Main Title'}
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedInlineStyle((v) => (v === 'title' ? null : 'title'))
                          }
                          className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                        >
                          {lang === 'ku' ? 'ستایل/فۆنت' : 'Style'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility('title')}
                          className="cursor-pointer"
                        >
                          {layouts.title.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={resolvedConfig.titleText}
                      onFocus={() => setSelectedLayer('title')}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, titleText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                    />
                    {expandedInlineStyle === 'title' && (
                      <InlineTextStyleStrip
                        lang={lang}
                        styleValue={layouts.title}
                        onChange={(patch) => updateLayer('title', patch)}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          {lang === 'ku' ? 'ژێرناونیشان' : 'Subtitle'}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedInlineStyle((v) =>
                                v === 'subtitle' ? null : 'subtitle'
                              )
                            }
                            className="text-[10px] font-bold text-teal-700 hover:underline cursor-pointer"
                          >
                            {lang === 'ku' ? 'فۆنت' : 'Font'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLayerVisibility('subtitle')}
                            className="cursor-pointer"
                          >
                            {layouts.subtitle.visible ? (
                              <Eye className="h-3.5 w-3.5 text-teal-600" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                            )}
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={resolvedConfig.subtitleText}
                        onFocus={() => setSelectedLayer('subtitle')}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, subtitleText: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          {lang === 'ku' ? 'پێشگری ناو' : 'Name Prefix'}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedInlineStyle((v) => (v === 'name' ? null : 'name'))
                            }
                            className="text-[10px] font-bold text-teal-700 hover:underline cursor-pointer"
                          >
                            {lang === 'ku' ? 'فۆنت' : 'Font'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLayerVisibility('name')}
                            className="cursor-pointer"
                          >
                            {layouts.name.visible ? (
                              <Eye className="h-3.5 w-3.5 text-teal-600" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                            )}
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={resolvedConfig.namePrefixText}
                        onFocus={() => setSelectedLayer('name')}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, namePrefixText: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  {expandedInlineStyle === 'subtitle' && (
                    <InlineTextStyleStrip
                      lang={lang}
                      styleValue={layouts.subtitle}
                      onChange={(patch) => updateLayer('subtitle', patch)}
                    />
                  )}
                  {expandedInlineStyle === 'name' && (
                    <InlineTextStyleStrip
                      lang={lang}
                      styleValue={layouts.name}
                      onChange={(patch) => updateLayer('name', patch)}
                    />
                  )}

                  {/* Featured Body Paragraph Card with Inline Font/Style/Add/Remove */}
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/25 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-900">
                        {lang === 'ku'
                          ? 'دەقی ناوەڕۆکی بڕوانامە (پشتگیری Enter و Space دەکات)'
                          : 'Body Paragraph (supports Enter & Spaces)'}
                      </label>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              bodyText:
                                getCertificateTextPreset(
                                  resolvedConfig.contentLang === 'en'
                                    ? 'en'
                                    : resolvedConfig.contentLang === 'ku'
                                      ? 'ku'
                                      : lang
                                ).bodyText || '',
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title={lang === 'ku' ? 'گەڕاندنەوەی دەقی بنەڕەتی' : 'Reset default text'}
                        >
                          {lang === 'ku' ? 'بنەڕەت' : 'Default'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfig((prev) => ({ ...prev, bodyText: '' }))}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          title={lang === 'ku' ? 'بەتاڵکردن / لابردنی دەق' : 'Clear text'}
                        >
                          {lang === 'ku' ? 'لابردنی دەق' : 'Clear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility('body')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 cursor-pointer"
                        >
                          {layouts.body.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                          <span>
                            {layouts.body.visible
                              ? lang === 'ku'
                                ? 'دیارە'
                                : 'Shown'
                              : lang === 'ku'
                                ? 'شاراوە'
                                : 'Hidden'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <textarea
                      ref={bodyTextareaRef}
                      rows={4}
                      value={resolvedConfig.bodyText}
                      onFocus={() => {
                        setSelectedLayer('body');
                        setActiveTextTarget('body');
                      }}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, bodyText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed focus:border-teal-600 focus:outline-none"
                    />

                    {/* Always-visible Inline Font, Size (-/+), Color & Style Bar for Body */}
                    <InlineTextStyleStrip
                      lang={lang}
                      styleValue={layouts.body}
                      onChange={(patch) => updateLayer('body', patch)}
                    />
                  </div>

                  {/* Unlimited Add / Remove Extra Custom Text Blocks */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          {lang === 'ku'
                            ? 'تێکست و پەرەگرافی تر (زیادکردن / لابردن)'
                            : 'Extra Custom Texts (Add / Remove)'}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {lang === 'ku'
                            ? 'هەر تێکستێکی تر بتەوێت زیادی بکە، شوێنەکەی ڕابکێشە، و فۆنتەکەی بگۆڕە.'
                            : 'Add extra draggable text boxes anywhere on the certificate.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={addCustomTextBlock}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-teal-800 cursor-pointer shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{lang === 'ku' ? 'زیادکردنی تێکست' : 'Add Text'}</span>
                      </button>
                    </div>

                    {(resolvedConfig.customTexts || []).map((cItem, idx) => {
                      const layerKey = `custom:${cItem.id}`;
                      const cVis = cItem.visible !== false;
                      const cStyle: TextStyleBarValue = {
                        font: cItem.font || layouts.body.font,
                        sizePx: cItem.sizePx ?? layouts.body.sizePx,
                        color: cItem.color || layouts.body.color,
                        bold: cItem.bold ?? false,
                        italic: cItem.italic ?? false,
                        align: cItem.align || layouts.body.align,
                        lineHeight: cItem.lineHeight ?? 1.65,
                      };
                      return (
                        <div
                          key={cItem.id}
                          className={`rounded-xl border p-2.5 space-y-2 ${
                            selectedLayer === layerKey
                              ? 'border-teal-500 bg-teal-50/30'
                              : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLayer(layerKey);
                                setActiveTextTarget(layerKey);
                              }}
                              className="font-bold text-slate-800 hover:text-teal-700 cursor-pointer"
                            >
                              {lang === 'ku' ? `تێکستی زیادە #${idx + 1}` : `Custom Text #${idx + 1}`}{' '}
                              <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                                ({cItem.x ?? 50}%, {cItem.y ?? 70}%)
                              </span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleLayerVisibility(layerKey)}
                                className="p-1 rounded hover:bg-white cursor-pointer"
                              >
                                {cVis ? (
                                  <Eye className="h-3.5 w-3.5 text-teal-600" />
                                ) : (
                                  <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeCustomTextBlock(cItem.id)}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{lang === 'ku' ? 'لابردن' : 'Remove'}</span>
                              </button>
                            </div>
                          </div>

                          <textarea
                            ref={(el) => {
                              customTextRefs.current[cItem.id] = el;
                            }}
                            rows={2}
                            value={cItem.text}
                            onFocus={() => {
                              setSelectedLayer(layerKey);
                              setActiveTextTarget(layerKey);
                            }}
                            onChange={(e) =>
                              updateCustomTextBlock(cItem.id, { text: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs leading-relaxed"
                          />

                          <InlineTextStyleStrip
                            lang={lang}
                            styleValue={cStyle}
                            onChange={(patch) => updateCustomTextBlock(cItem.id, patch)}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        {lang === 'ku' ? 'دێڕی کۆتایی' : 'Footer Note'}
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedInlineStyle((v) => (v === 'footer' ? null : 'footer'))
                          }
                          className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                        >
                          {lang === 'ku' ? 'ستایل/فۆنت' : 'Style'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility('footer')}
                          className="cursor-pointer"
                        >
                          {layouts.footer.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={resolvedConfig.footerNoteText}
                      onFocus={() => setSelectedLayer('footer')}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, footerNoteText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    {expandedInlineStyle === 'footer' && (
                      <InlineTextStyleStrip
                        lang={lang}
                        styleValue={layouts.footer}
                        onChange={(patch) => updateLayer('footer', patch)}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          {lang === 'ku' ? 'بەرواری دەرچوون' : 'Issue Date'}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              showIssueDate: !resolvedConfig.showIssueDate,
                            }))
                          }
                          title={
                            resolvedConfig.showIssueDate
                              ? lang === 'ku'
                                ? 'شاردنەوەی بەروار'
                                : 'Hide issue date'
                              : lang === 'ku'
                                ? 'پیشاندانی بەروار'
                                : 'Show issue date'
                          }
                          className="cursor-pointer"
                        >
                          {resolvedConfig.showIssueDate && layouts.serial.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </button>
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={resolvedConfig.issueDateText}
                        onFocus={() => setSelectedLayer('serial')}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, issueDateText: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          {lang === 'ku' ? 'ژمارەی زنجیرەیی' : 'Serial Format'}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              showSerialCode: !resolvedConfig.showSerialCode,
                            }))
                          }
                          title={
                            resolvedConfig.showSerialCode
                              ? lang === 'ku'
                                ? 'شاردنەوەی کۆدی زنجیرەیی'
                                : 'Hide serial number'
                              : lang === 'ku'
                                ? 'پیشاندانی کۆدی زنجیرەیی'
                                : 'Show serial number'
                          }
                          className="cursor-pointer"
                        >
                          {resolvedConfig.showSerialCode && layouts.serial.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </button>
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={resolvedConfig.serialFormat}
                        onFocus={() => setSelectedLayer('serial')}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, serialFormat: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUBTAB 3: LAYERS, POSITIONING, INDIVIDUAL FONT/STYLE & HIDE/SHOW */}
            {studioTab === 'style' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">
                    {lang === 'ku'
                      ? 'هەر بەشێک هەڵبژێرە یان کلیک لەسەر پێشاندان بکە بۆ گۆڕینی شوێن و فۆنت:'
                      : 'Select any layer below or on preview to move, style, or hide/show:'}
                  </p>
                  <button
                    type="button"
                    onClick={resetAllLayerPositions}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{lang === 'ku' ? 'ڕێکخستنەوە' : 'Reset'}</span>
                  </button>
                </div>

                {/* All Layers List (Built-in + Custom Texts) with Visibility Toggle */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ...ALL_LAYER_KEYS,
                    ...(resolvedConfig.customTexts || []).map((c) => `custom:${c.id}`),
                  ].map((key) => {
                    const isSelected = selectedLayer === key;
                    const isVis = getLayerPlacement(key).visible;
                    return (
                      <div
                        key={key}
                        className={`inline-flex items-center rounded-xl border text-[11px] font-bold overflow-hidden ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50 text-teal-900'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedLayer(key)}
                          className="px-2.5 py-1.5 cursor-pointer hover:bg-slate-50"
                        >
                          {getLayerDisplayName(key)}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility(key)}
                          title={isVis ? 'Hide' : 'Show'}
                          className="px-2 py-1.5 border-s border-slate-200/80 hover:bg-slate-100 cursor-pointer"
                        >
                          {isVis ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Inspector for Currently Selected Layer */}
                <div className="rounded-2xl border border-teal-200 bg-teal-50/30 p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <Move className="h-4 w-4 text-teal-600" />
                      <span>{selectedLayerLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility(selectedLayer)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        selectedLayout.visible
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {selectedLayout.visible ? (
                        <>
                          <Eye className="h-3 w-3" />
                          <span>{lang === 'ku' ? 'پیشان دەدرێت' : 'Visible'}</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>{lang === 'ku' ? 'شاراوەیە' : 'Hidden'}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Position X / Y / Width */}
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="flex justify-between text-[10px] font-bold text-slate-600">
                        <span>X (%)</span>
                        <span className="tabular-nums">{selectedLayout.x}%</span>
                      </label>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        step={0.5}
                        value={selectedLayout.x}
                        onChange={(e) =>
                          updateLayer(selectedLayer, { x: Number(e.target.value) })
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <div>
                      <label className="flex justify-between text-[10px] font-bold text-slate-600">
                        <span>Y (%)</span>
                        <span className="tabular-nums">{selectedLayout.y}%</span>
                      </label>
                      <input
                        type="range"
                        min={4}
                        max={96}
                        step={0.5}
                        value={selectedLayout.y}
                        onChange={(e) =>
                          updateLayer(selectedLayer, { y: Number(e.target.value) })
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <div>
                      <label className="flex justify-between text-[10px] font-bold text-slate-600">
                        <span>{lang === 'ku' ? 'پانی (%)' : 'Width (%)'}</span>
                        <span className="tabular-nums">{selectedLayout.width}%</span>
                      </label>
                      <input
                        type="range"
                        min={12}
                        max={96}
                        step={1}
                        value={selectedLayout.width}
                        onChange={(e) =>
                          updateLayer(selectedLayer, { width: Number(e.target.value) })
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateLayer(selectedLayer, { x: 50 })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Crosshair className="h-3 w-3 text-teal-600" />
                      <span>{lang === 'ku' ? 'ناوەڕاستی ئاسۆیی (X=50%)' : 'Center Horizontally'}</span>
                    </button>
                  </div>

                  {/* Per-Text Typography & Style Controls */}
                  {selectedTextLayout && (
                    <div className="pt-3 border-t border-teal-200/60 space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          {lang === 'ku' ? 'جۆری فۆنتی ئەم تێکستە' : 'Font Family'}
                        </label>
                        <select
                          value={selectedTextLayout.font}
                          onChange={(e) =>
                            updateLayer(selectedLayer, {
                              font: e.target.value as CertificateFontKey,
                            })
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          {CERTIFICATE_FONT_OPTIONS.map((f) => (
                            <option key={f.key} value={f.key}>
                              {lang === 'ku' ? f.labelKu : f.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <label className="flex justify-between text-[11px] font-bold text-slate-600">
                            <span>{lang === 'ku' ? 'قەبارەی فۆنت' : 'Font Size'}</span>
                            <span className="tabular-nums">{selectedTextLayout.sizePx}px</span>
                          </label>
                          <input
                            type="range"
                            min={10}
                            max={72}
                            value={selectedTextLayout.sizePx}
                            onChange={(e) =>
                              updateLayer(selectedLayer, {
                                sizePx: Number(e.target.value),
                              })
                            }
                            className="w-full accent-teal-600"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5 text-center">
                            {lang === 'ku' ? 'ڕەنگ' : 'Color'}
                          </label>
                          <input
                            type="color"
                            value={selectedTextLayout.color}
                            onChange={(e) =>
                              updateLayer(selectedLayer, { color: e.target.value })
                            }
                            className="h-8 w-10 rounded border border-slate-300 cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateLayer(selectedLayer, { bold: !selectedTextLayout.bold })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold cursor-pointer ${
                              selectedTextLayout.bold
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateLayer(selectedLayer, { italic: !selectedTextLayout.italic })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs italic font-serif cursor-pointer ${
                              selectedTextLayout.italic
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            I
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {(
                            [
                              { v: 'right', Icon: AlignRight },
                              { v: 'center', Icon: AlignCenter },
                              { v: 'left', Icon: AlignLeft },
                            ] as const
                          ).map(({ v, Icon }) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => updateLayer(selectedLayer, { align: v })}
                              className={`rounded-lg border p-1.5 cursor-pointer ${
                                selectedTextLayout.align === v
                                  ? 'border-teal-600 bg-teal-600 text-white'
                                  : 'border-slate-300 bg-white text-slate-600'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="flex justify-between text-[11px] font-bold text-slate-600">
                          <span>{lang === 'ku' ? 'بۆشایی نێوان دێڕەکان' : 'Line Height'}</span>
                          <span className="tabular-nums">{selectedTextLayout.lineHeight}</span>
                        </label>
                        <input
                          type="range"
                          min={1.0}
                          max={2.5}
                          step={0.05}
                          value={selectedTextLayout.lineHeight}
                          onChange={(e) =>
                            updateLayer(selectedLayer, {
                              lineHeight: Number(e.target.value),
                            })
                          }
                          className="w-full accent-teal-600"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Global Direction & Complete Element Hide/Show Toggles */}
                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {lang === 'ku' ? 'ئاڕاستەی نووسین' : 'Text Direction'}
                    </label>
                    <select
                      value={resolvedConfig.direction}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          direction: e.target.value as 'auto' | 'rtl' | 'ltr',
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="auto">{lang === 'ku' ? 'خۆکار (Auto)' : 'Auto'}</option>
                      <option value="rtl">{lang === 'ku' ? 'ڕاست بۆ چەپ (RTL)' : 'RTL'}</option>
                      <option value="ltr">{lang === 'ku' ? 'چەپ بۆ ڕاست (LTR)' : 'LTR'}</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-bold text-slate-700">
                      {lang === 'ku'
                        ? 'پیشاندان و شاردنەوەی هەموو توخمە لاوەکییەکان:'
                        : 'Hide / Show Extra Certificate Elements:'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          {
                            label: lang === 'ku' ? 'تێمپلەیتی سیستەم' : 'System Template',
                            visible: resolvedConfig.backgroundMode === 'template',
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                backgroundMode:
                                  resolvedConfig.backgroundMode === 'template' ? 'solid' : 'template',
                                showWatermark:
                                  resolvedConfig.backgroundMode === 'template' ? false : true,
                              })),
                          },
                          ...(resolvedConfig.activeCustomBgId
                            ? [
                                {
                                  label:
                                    lang === 'ku' ? 'وێنەی باکگراوندی تایبەت' : 'Custom Bg Image',
                                  visible:
                                    resolvedConfig.backgroundMode === 'custom-image' &&
                                    (resolvedConfig.customBackgrounds || []).find(
                                      (b) => b.id === resolvedConfig.activeCustomBgId
                                    )?.visible !== false,
                                  toggle: () =>
                                    setConfig((prev) => {
                                      const curBg = (prev.customBackgrounds || []).find(
                                        (b) => b.id === prev.activeCustomBgId
                                      );
                                      const curVis =
                                        resolvedConfig.backgroundMode === 'custom-image' &&
                                        curBg?.visible !== false;
                                      return {
                                        ...prev,
                                        backgroundMode: !curVis ? 'custom-image' : prev.backgroundMode,
                                        customBackgrounds: (prev.customBackgrounds || []).map((b) =>
                                          b.id === prev.activeCustomBgId
                                            ? { ...b, visible: !curVis }
                                            : b
                                        ),
                                      };
                                    }),
                                },
                              ]
                            : []),
                          {
                            label: lang === 'ku' ? 'چوارچێوە' : 'Frame',
                            visible: resolvedConfig.showFrame,
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                showFrame: !resolvedConfig.showFrame,
                              })),
                          },
                          {
                            label: lang === 'ku' ? 'نیشانەی ئاوی' : 'Watermark',
                            visible: resolvedConfig.showWatermark,
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                showWatermark: !resolvedConfig.showWatermark,
                              })),
                          },
                          {
                            label: lang === 'ku' ? 'هێڵی ژێر سەردێڕ' : 'Title Line',
                            visible: resolvedConfig.showTitleUnderline,
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                showTitleUnderline: !resolvedConfig.showTitleUnderline,
                              })),
                          },
                          {
                            label: lang === 'ku' ? 'هێڵی ژێر ناو' : 'Name Line',
                            visible: resolvedConfig.showNameUnderline,
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                showNameUnderline: !resolvedConfig.showNameUnderline,
                              })),
                          },
                          {
                            label: lang === 'ku' ? 'بەرواری دەرچوون' : 'Issue Date',
                            visible: resolvedConfig.showIssueDate,
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                showIssueDate: !resolvedConfig.showIssueDate,
                              })),
                          },
                          {
                            label: lang === 'ku' ? 'کۆدی زنجیرەیی' : 'Serial Code',
                            visible: resolvedConfig.showSerialCode,
                            toggle: () =>
                              setConfig((prev) => ({
                                ...prev,
                                showSerialCode: !resolvedConfig.showSerialCode,
                              })),
                          },
                          {
                            label: lang === 'ku' ? 'مۆری فەرمی' : 'Official Seal',
                            visible: layouts.seal.visible,
                            toggle: () => toggleLayerVisibility('seal'),
                          },
                        ] as Array<{ label: string; visible: boolean; toggle: () => void }>
                      ).map((el) => (
                        <button
                          key={el.label}
                          type="button"
                          onClick={el.toggle}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                            el.visible
                              ? 'border-teal-200 bg-teal-50/70 text-teal-900'
                              : 'border-rose-200 bg-rose-50/70 text-rose-700'
                          }`}
                        >
                          {el.visible ? (
                            <Eye className="h-3.5 w-3.5 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                          )}
                          <span>{el.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUBTAB 4: LOGOS, ELECTRONIC SIGNATURES & INDIVIDUAL HIDE/SHOW */}
            {studioTab === 'branding' && (
              <div className="space-y-5">
                {/* Certificate Logos Section */}
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-800">
                      {lang === 'ku' ? 'لۆگۆکانی سەر بڕوانامە (جوڵاندنی سەربەخۆ)' : 'Certificate Logos (Free Individual Drag)'}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, logoLayouts: {} }))}
                        title={
                          lang === 'ku'
                            ? 'ڕێکخستنەوەی شوێنی هەموو لۆگۆکان'
                            : 'Reset individual logo positions'
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{lang === 'ku' ? 'ڕێکخستنەوە' : 'Reset'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLayerVisibility('logos')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-600 cursor-pointer"
                      >
                        {layouts.logos.visible ? (
                          <Eye className="h-3.5 w-3.5 text-teal-600" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            useCourseLogos: true,
                            hiddenCourseLogoIds: [],
                            logos: course.logos || [],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>{lang === 'ku' ? 'لە خولەوە' : 'Sync Course'}</span>
                      </button>
                    </div>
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
                        ? 'بە شێوەی خۆکار لۆگۆکانی خول وەربگرێت'
                        : 'Inherit logos from course'}
                    </span>
                  </label>

                  <div>
                    <label className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                      <span>{lang === 'ku' ? 'بەرزی / قەبارەی لۆگۆکان' : 'Logo Size'}</span>
                      <span className="tabular-nums">{resolvedConfig.logoHeightPx}px</span>
                    </label>
                    <input
                      type="range"
                      min={28}
                      max={115}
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
                      <span>{lang === 'ku' ? 'زیادکردنی لۆگۆی نوێ' : 'Add Logo'}</span>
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

                  {/* Per-Logo Show / Hide, Select & Remove Controls */}
                  {(resolvedConfig.useCourseLogos ? course.logos || [] : resolvedConfig.logos || []).length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(resolvedConfig.useCourseLogos ? course.logos || [] : resolvedConfig.logos || []).map(
                        (logo, idx) => {
                          const isHidden = resolvedConfig.useCourseLogos
                            ? (resolvedConfig.hiddenCourseLogoIds || []).includes(logo.id)
                            : logo.visible === false;
                          const isSel = selectedLayer === `logo:${logo.id}`;

                          return (
                            <div
                              key={logo.id}
                              className={`rounded-xl border p-2 flex items-center gap-2 ${
                                isHidden
                                  ? 'border-rose-200 bg-rose-50/40 opacity-60'
                                  : isSel
                                    ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-500/30'
                                    : 'border-slate-200 bg-slate-50'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedLayer(`logo:${logo.id}`)}
                                title={
                                  lang === 'ku'
                                    ? 'هەڵبژاردنی ئەم لۆگۆیە بۆ گۆڕینی قەبارە و شوێن'
                                    : 'Select logo to move/resize'
                                }
                                className="cursor-pointer"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={logo.url}
                                  alt={logo.alt || `Logo ${idx + 1}`}
                                  className="h-9 w-auto max-w-[80px] object-contain"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSingleLogoVisibility(logo.id)}
                                title={isHidden ? 'Show Logo' : 'Hide Logo'}
                                className="p-1 rounded hover:bg-white cursor-pointer"
                              >
                                {isHidden ? (
                                  <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5 text-teal-600" />
                                )}
                              </button>
                              {!resolvedConfig.useCourseLogos && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      logos: (prev.logos || []).filter((l) => l.id !== logo.id),
                                    }))
                                  }
                                  className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        }
                      )}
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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleLayerVisibility('signatures')}
                        className="rounded-lg border border-slate-200 p-1.5 cursor-pointer"
                        title={layouts.signatures.visible ? 'Hide All Signatures' : 'Show Signatures'}
                      >
                        {layouts.signatures.visible ? (
                          <Eye className="h-3.5 w-3.5 text-teal-600" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                        )}
                      </button>
                      {(config.signatures?.length ?? 0) < 3 && (
                        <button
                          type="button"
                          onClick={addSignatureSlot}
                          className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{lang === 'ku' ? 'زیادکردنی ئیمزا' : 'Add'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {(config.signatures?.length ?? 0) === 0 ? (
                    <p className="text-xs text-slate-400">
                      {lang === 'ku'
                        ? 'هیچ ئیمزایەک زیاد نەکراوە.'
                        : 'No signatures added yet.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {(config.signatures || []).map((sig, idx) => {
                        const sigVisible = sig.visible !== false;
                        return (
                          <div
                            key={sig.id}
                            className={`rounded-2xl border p-3 space-y-2.5 ${
                              sigVisible
                                ? 'border-slate-200 bg-slate-50/70'
                                : 'border-rose-200 bg-rose-50/40 opacity-70'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                              <span>
                                {lang === 'ku' ? `ئیمزای #${idx + 1}` : `Signature #${idx + 1}`}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSignatureSlot(sig.id, { visible: !sigVisible })
                                  }
                                  className="p-1 rounded hover:bg-white cursor-pointer"
                                >
                                  {sigVisible ? (
                                    <Eye className="h-3.5 w-3.5 text-teal-600" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                                  )}
                                </button>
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
                              <div className="rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-between gap-2">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={sig.imageUrl}
                                  alt={sig.name || 'Signature'}
                                  className="h-12 w-auto object-contain"
                                />
                                <input
                                  type="range"
                                  min={28}
                                  max={96}
                                  value={sig.heightPx || 52}
                                  onChange={(e) =>
                                    updateSignatureSlot(sig.id, {
                                      heightPx: Number(e.target.value),
                                    })
                                  }
                                  title="Signature Size"
                                  className="w-24 accent-teal-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => updateSignatureSlot(sig.id, { imageUrl: '' })}
                                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer shrink-0"
                                >
                                  {lang === 'ku' ? 'سڕینەوە' : 'Clear'}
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
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Official Seal / Stamp */}
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      {lang === 'ku' ? 'مۆری بڕوانامە' : 'Official Seal / Stamp'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility('seal')}
                      className="rounded-lg border border-slate-200 p-1.5 cursor-pointer"
                    >
                      {layouts.seal.visible ? (
                        <Eye className="h-3.5 w-3.5 text-teal-600" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                      )}
                    </button>
                  </div>

                  {layouts.seal.visible && (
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
                            {lang === 'ku' ? 'بارکردنی وێنەی مۆر' : 'Upload Custom Stamp'}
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
                  <input
                    type="text"
                    value={customPreviewName}
                    onChange={(e) => {
                      setCustomPreviewName(e.target.value);
                      setPreviewEmployeeId('__sample__');
                    }}
                    placeholder="ARAS MOHAMMED QADIR"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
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
                        {formatDeptDisplay(d)}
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
                              <p className="font-bold text-slate-900 truncate">{emp.fullName}</p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {formatDeptDisplay(emp.department)} • {emp.attendedCount}/
                                {totalSessions}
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

          {/* Save & Print Action Bar */}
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

        {/* RIGHT INTERACTIVE LIVE PREVIEW (Borderless Drag & Direct Text/Logo Control!) */}
        <div className="xl:col-span-7 space-y-3">
          {/* Active Selected Layer Direct Control Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Move className="h-4 w-4 text-teal-600" />
                <span className="font-bold text-slate-700">
                  {lang === 'ku'
                    ? 'کلیک و ڕاکێشان بۆ جوڵاندن (هەموو لۆگۆ و تێکستێک سەربەخۆیە) • هەڵبژێردراو:'
                    : 'Drag any text or logo independently • Selected:'}
                </span>
                <span className="rounded-lg bg-teal-50 border border-teal-200 px-2 py-0.5 font-bold text-teal-800">
                  {selectedLayerLabel}
                </span>
                <span
                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600 tabular-nums"
                  dir="ltr"
                >
                  X:{selectedLayout.x}% Y:{selectedLayout.y}%
                  {selectedLogoInfo ? ` H:${selectedLogoInfo.heightPx}px` : ` W:${selectedLayout.width}%`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateLayer(selectedLayer, { x: 50 })}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="Center X=50%"
                >
                  {lang === 'ku' ? 'ناوەڕاست' : 'Center'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewBorders((v) => !v)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                    showPreviewBorders
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'ku'
                    ? showPreviewBorders
                      ? 'بۆردەر: دیارە'
                      : 'بۆردەر: لابراوە'
                    : showPreviewBorders
                      ? 'Outline: On'
                      : 'Outline: Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuickControlOpen((v) => !v)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                    quickControlOpen
                      ? 'border-teal-600 bg-teal-700 text-white'
                      : 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  }`}
                >
                  {lang === 'ku' ? 'تەحەکوم بە تێکست' : 'Edit & Style'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleLayerVisibility(selectedLayer)}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Hide / Show Selected"
                >
                  {selectedLayout.visible ? (
                    <Eye className="h-3.5 w-3.5 text-teal-600" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                  )}
                </button>
              </div>
            </div>

            {quickControlOpen && (
              <div className="border-t border-slate-100 pt-3 space-y-3">
                {selectedLogoInfo && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        {lang === 'ku'
                          ? `${selectedLayerLabel}: قەبارە و شوێنی سەربەخۆ`
                          : `${selectedLayerLabel}: Independent Size & Position`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => {
                            const nextMap = { ...(prev.logoLayouts || {}) };
                            delete nextMap[selectedLogoInfo.logoId];
                            return { ...prev, logoLayouts: nextMap };
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        {lang === 'ku' ? 'گەڕاندنەوەی ئەم لۆگۆیە' : 'Reset Logo'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px]">
                      <div>
                        <label className="flex justify-between font-bold text-slate-600">
                          <span>{lang === 'ku' ? 'قەبارە (px)' : 'Size (px)'}</span>
                          <span className="tabular-nums">{selectedLogoInfo.heightPx}px</span>
                        </label>
                        <input
                          type="range"
                          min={24}
                          max={160}
                          value={selectedLogoInfo.heightPx}
                          onChange={(e) =>
                            updateLayer(selectedLayer, { heightPx: Number(e.target.value) })
                          }
                          className="w-full accent-teal-600"
                        />
                      </div>
                      <div>
                        <label className="flex justify-between font-bold text-slate-600">
                          <span>{lang === 'ku' ? 'چەپ/ڕاست (X)' : 'Pos X'}</span>
                          <span className="tabular-nums">{selectedLogoInfo.x}%</span>
                        </label>
                        <input
                          type="range"
                          min={2}
                          max={98}
                          step={0.5}
                          value={selectedLogoInfo.x}
                          onChange={(e) =>
                            updateLayer(selectedLayer, { x: Number(e.target.value) })
                          }
                          className="w-full accent-teal-600"
                        />
                      </div>
                      <div>
                        <label className="flex justify-between font-bold text-slate-600">
                          <span>{lang === 'ku' ? 'سەر/خوار (Y)' : 'Pos Y'}</span>
                          <span className="tabular-nums">{selectedLogoInfo.y}%</span>
                        </label>
                        <input
                          type="range"
                          min={2}
                          max={98}
                          step={0.5}
                          value={selectedLogoInfo.y}
                          onChange={(e) =>
                            updateLayer(selectedLayer, { y: Number(e.target.value) })
                          }
                          className="w-full accent-teal-600"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {selectedLayer === 'body' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        {lang === 'ku'
                          ? 'دەقی ناوەڕۆک (Enter و Space و گۆڕانکاری ڕاستەوخۆ):'
                          : 'Body Text (edit directly):'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              bodyText:
                                getCertificateTextPreset(
                                  resolvedConfig.contentLang === 'en'
                                    ? 'en'
                                    : resolvedConfig.contentLang === 'ku'
                                      ? 'ku'
                                      : lang
                                ).bodyText || '',
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          {lang === 'ku' ? 'بنەڕەت' : 'Default'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfig((prev) => ({ ...prev, bodyText: '' }))}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          {lang === 'ku' ? 'لابردنی دەق' : 'Clear'}
                        </button>
                      </div>
                    </div>
                    <textarea
                      ref={quickTextareaRef}
                      rows={3}
                      value={resolvedConfig.bodyText}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, bodyText: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {CERTIFICATE_VARIABLE_TOKENS.slice(0, 9).map((item) => (
                        <button
                          key={item.token}
                          type="button"
                          onClick={() => insertQuickToken(item.token)}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-teal-200 bg-teal-50/60 px-2 py-0.5 text-[10px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                          title={item.token}
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>{lang === 'ku' ? item.labelKu : item.labelEn}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedCustomItem && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        {selectedLayerLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCustomTextBlock(selectedCustomItem.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{lang === 'ku' ? 'سڕینەوە' : 'Remove'}</span>
                      </button>
                    </div>
                    <textarea
                      ref={quickTextareaRef}
                      rows={2}
                      value={selectedCustomItem.text}
                      onChange={(e) =>
                        updateCustomTextBlock(selectedCustomItem.id, { text: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {CERTIFICATE_VARIABLE_TOKENS.slice(0, 9).map((item) => (
                        <button
                          key={item.token}
                          type="button"
                          onClick={() => insertQuickToken(item.token)}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-teal-200 bg-teal-50/60 px-2 py-0.5 text-[10px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                          title={item.token}
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>{lang === 'ku' ? item.labelKu : item.labelEn}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(selectedLayer === 'org' ||
                  selectedLayer === 'title' ||
                  selectedLayer === 'subtitle' ||
                  selectedLayer === 'footer') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        {selectedLayerLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedLayer === 'org') setConfig((p) => ({ ...p, orgText: '' }));
                          if (selectedLayer === 'title') setConfig((p) => ({ ...p, titleText: '' }));
                          if (selectedLayer === 'subtitle')
                            setConfig((p) => ({ ...p, subtitleText: '' }));
                          if (selectedLayer === 'footer')
                            setConfig((p) => ({ ...p, footerNoteText: '' }));
                        }}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        {lang === 'ku' ? 'لابردنی دەق' : 'Clear'}
                      </button>
                    </div>
                    <input
                      ref={quickInputRef}
                      type="text"
                      value={
                        selectedLayer === 'org'
                          ? resolvedConfig.orgText
                          : selectedLayer === 'title'
                            ? resolvedConfig.titleText
                            : selectedLayer === 'subtitle'
                              ? resolvedConfig.subtitleText
                              : resolvedConfig.footerNoteText
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (selectedLayer === 'org') setConfig((p) => ({ ...p, orgText: val }));
                        if (selectedLayer === 'title') setConfig((p) => ({ ...p, titleText: val }));
                        if (selectedLayer === 'subtitle')
                          setConfig((p) => ({ ...p, subtitleText: val }));
                        if (selectedLayer === 'footer')
                          setConfig((p) => ({ ...p, footerNoteText: val }));
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-1.5 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                {selectedLayer === 'name' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        {lang === 'ku' ? 'پێشگری ناو (وەک: بەڕێز /)' : 'Name Prefix'}
                      </label>
                      <input
                        ref={quickInputRef}
                        type="text"
                        value={resolvedConfig.namePrefixText}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, namePrefixText: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        {lang === 'ku' ? 'ناوی تاقیکردنەوە (پێشبینین)' : 'Sample Name Override'}
                      </label>
                      <input
                        type="text"
                        value={customPreviewName}
                        onChange={(e) => {
                          setCustomPreviewName(e.target.value);
                          setPreviewEmployeeId('__sample__');
                        }}
                        placeholder={previewVars.name}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                {selectedLayer === 'serial' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-bold text-slate-600">
                          {lang === 'ku' ? 'بەرواری دەرچوون' : 'Issue Date'}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((p) => ({ ...p, showIssueDate: !resolvedConfig.showIssueDate }))
                          }
                          className="cursor-pointer"
                        >
                          {resolvedConfig.showIssueDate ? (
                            <Eye className="h-3 w-3 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3 w-3 text-rose-500" />
                          )}
                        </button>
                      </div>
                      <input
                        ref={quickInputRef}
                        type="text"
                        dir="ltr"
                        value={resolvedConfig.issueDateText}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, issueDateText: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-bold text-slate-600">
                          {lang === 'ku' ? 'ژمارەی زنجیرەیی' : 'Serial Format'}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((p) => ({
                              ...p,
                              showSerialCode: !resolvedConfig.showSerialCode,
                            }))
                          }
                          className="cursor-pointer"
                        >
                          {resolvedConfig.showSerialCode ? (
                            <Eye className="h-3 w-3 text-teal-600" />
                          ) : (
                            <EyeOff className="h-3 w-3 text-rose-500" />
                          )}
                        </button>
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={resolvedConfig.serialFormat}
                        onChange={(e) =>
                          setConfig((p) => ({ ...p, serialFormat: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}

                {selectedTextLayout && (
                  <InlineTextStyleStrip
                    lang={lang}
                    styleValue={selectedTextLayout}
                    onChange={(patch) => updateLayer(selectedLayer, patch)}
                  />
                )}

                {!selectedLogoInfo && (
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[10px]">
                    <div>
                      <label className="flex justify-between font-bold text-slate-600">
                        <span>{lang === 'ku' ? 'پانی تێکست (%)' : 'Width (%)'}</span>
                        <span className="tabular-nums">{selectedLayout.width}%</span>
                      </label>
                      <input
                        type="range"
                        min={16}
                        max={96}
                        step={1}
                        value={selectedLayout.width}
                        onChange={(e) =>
                          updateLayer(selectedLayer, { width: Number(e.target.value) })
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <div>
                      <label className="flex justify-between font-bold text-slate-600">
                        <span>{lang === 'ku' ? 'چەپ/ڕاست (X)' : 'Pos X'}</span>
                        <span className="tabular-nums">{selectedLayout.x}%</span>
                      </label>
                      <input
                        type="range"
                        min={4}
                        max={96}
                        step={0.5}
                        value={selectedLayout.x}
                        onChange={(e) =>
                          updateLayer(selectedLayer, { x: Number(e.target.value) })
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                    <div>
                      <label className="flex justify-between font-bold text-slate-600">
                        <span>{lang === 'ku' ? 'سەر/خوار (Y)' : 'Pos Y'}</span>
                        <span className="tabular-nums">{selectedLayout.y}%</span>
                      </label>
                      <input
                        type="range"
                        min={4}
                        max={96}
                        step={0.5}
                        value={selectedLayout.y}
                        onChange={(e) =>
                          updateLayer(selectedLayer, { y: Number(e.target.value) })
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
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
              className="relative shadow-xl rounded-sm overflow-hidden bg-white touch-none"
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
                  interactive
                  selectedLayer={selectedLayer}
                  showCenterGuide={snapCenterActive}
                  showSelectionGuides={showPreviewBorders}
                  onLayerPointerDown={handleLayerPointerDown}
                  onLayerDoubleClick={handleLayerDoubleClick}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PRINTABLE PAGES — Guaranteed 1 Certificate = Exact 1 A4/A5/Letter Page */}
      <div className="hidden print:block print:m-0 print:p-0" dir="ltr">
        {printVarsList.map((itemVars, idx) => (
          <div
            key={`${itemVars.name}-${idx}`}
            className="cert-print-page"
            style={{
              breakAfter: idx < printVarsList.length - 1 ? 'page' : 'auto',
              pageBreakAfter: idx < printVarsList.length - 1 ? 'always' : 'auto',
            }}
          >
            <div className="cert-print-sheet-scaler">
              <CertificateSheet
                config={resolvedConfig}
                courseLogos={course.logos || []}
                vars={itemVars}
              />
            </div>
          </div>
        ))}
      </div>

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
