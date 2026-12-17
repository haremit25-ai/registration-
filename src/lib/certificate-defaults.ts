import type {
  CertificateConfig,
  CertificateFontKey,
  CertificateLayerKey,
  CertificateLayerPlacement,
  CertificatePaperPreset,
  CertificateTextBlockStyle,
  CourseRecord,
  CourseSessionAdmin,
} from './types';

export interface CertificateTemplatePreset {
  id: string;
  nameKu: string;
  nameEn: string;
  bgGradient: string;
  surfaceBg: string;
  defaultAccent: string;
  defaultTitleColor: string;
  defaultNameColor: string;
  defaultBodyColor: string;
  borderStyle:
    | 'double-ornate'
    | 'royal-frame'
    | 'modern-ribbon'
    | 'minimal-clean'
    | 'ivory-classic'
    | 'crimson-crest';
}

export const CERTIFICATE_TEMPLATES: CertificateTemplatePreset[] = [
  {
    id: 'classic-gold-emerald',
    nameKu: 'زێڕین و زمڕوتی کلاسیک',
    nameEn: 'Classic Gold & Emerald',
    bgGradient: 'linear-gradient(135deg, #f8faf9 0%, #ffffff 48%, #f1f7f5 100%)',
    surfaceBg: '#ffffff',
    defaultAccent: '#0f5c52',
    defaultTitleColor: '#0c3b35',
    defaultNameColor: '#9a6b16',
    defaultBodyColor: '#334155',
    borderStyle: 'double-ornate',
  },
  {
    id: 'royal-navy',
    nameKu: 'نیلی شاهانە و زێڕین',
    nameEn: 'Royal Navy & Gold',
    bgGradient: 'linear-gradient(135deg, #f7f9fc 0%, #ffffff 55%, #eef2f9 100%)',
    surfaceBg: '#ffffff',
    defaultAccent: '#1e3a5f',
    defaultTitleColor: '#13294b',
    defaultNameColor: '#b45309',
    defaultBodyColor: '#334155',
    borderStyle: 'royal-frame',
  },
  {
    id: 'modern-teal',
    nameKu: 'مۆدێرنی دامەزراوەیی (تیڵ)',
    nameEn: 'Modern Institutional Teal',
    bgGradient: 'linear-gradient(135deg, #ffffff 0%, #f0fdfa 100%)',
    surfaceBg: '#ffffff',
    defaultAccent: '#0d9488',
    defaultTitleColor: '#0f172a',
    defaultNameColor: '#0f766e',
    defaultBodyColor: '#475569',
    borderStyle: 'modern-ribbon',
  },
  {
    id: 'ivory-bronze',
    nameKu: 'پەرچەمی کلاسیک (عاج و برۆنز)',
    nameEn: 'Imperial Ivory & Bronze',
    bgGradient: 'linear-gradient(135deg, #fdfaf2 0%, #fffdf8 50%, #f8f1df 100%)',
    surfaceBg: '#fffdf7',
    defaultAccent: '#85581e',
    defaultTitleColor: '#452c0c',
    defaultNameColor: '#7c2d12',
    defaultBodyColor: '#44403c',
    borderStyle: 'ivory-classic',
  },
  {
    id: 'crimson-gold',
    nameKu: 'سووری مەرەسەمی و زێڕ',
    nameEn: 'Ceremonial Crimson & Gold',
    bgGradient: 'linear-gradient(135deg, #fffafa 0%, #ffffff 50%, #fdf2f4 100%)',
    surfaceBg: '#ffffff',
    defaultAccent: '#881337',
    defaultTitleColor: '#4c0519',
    defaultNameColor: '#a16207',
    defaultBodyColor: '#3f3f46',
    borderStyle: 'crimson-crest',
  },
  {
    id: 'minimal-slate',
    nameKu: 'سپی مینیمالیستی فەرمی',
    nameEn: 'Executive Minimalist',
    bgGradient: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
    surfaceBg: '#ffffff',
    defaultAccent: '#1e293b',
    defaultTitleColor: '#0f172a',
    defaultNameColor: '#0f766e',
    defaultBodyColor: '#475569',
    borderStyle: 'minimal-clean',
  },
];

export const CERTIFICATE_FONT_OPTIONS: Array<{
  key: CertificateFontKey;
  labelKu: string;
  labelEn: string;
  cssFamily: string;
}> = [
  {
    key: 'noto-arabic',
    labelKu: 'نۆتۆ سانس عەرەبی/کوردی (ستاندارد)',
    labelEn: 'Noto Sans Arabic / Kurdish (Standard)',
    cssFamily: "'Noto Sans Arabic Variable', Tahoma, sans-serif",
  },
  {
    key: 'naskh-traditional',
    labelKu: 'نەسخی فەرمی بڕوانامە (کلاسیک)',
    labelEn: 'Traditional Certificate Serif',
    cssFamily:
      "'Traditional Arabic', 'Amiri', 'Noto Naskh Arabic', 'Noto Sans Arabic Variable', Georgia, serif",
  },
  {
    key: 'classic-serif',
    labelKu: 'سێریفی فەرمی ئینگلیزی (Georgia / Times)',
    labelEn: 'Classic Formal Serif (Georgia / Times)',
    cssFamily: "Georgia, 'Times New Roman', 'Noto Sans Arabic Variable', serif",
  },
  {
    key: 'editorial-display',
    labelKu: 'دیسپڵەی سەردێڕ (Garamond / Serif)',
    labelEn: 'Editorial Display (Palatino / Garamond)',
    cssFamily:
      "'Palatino Linotype', Garamond, Georgia, 'Noto Sans Arabic Variable', serif",
  },
  {
    key: 'modern-sans',
    labelKu: 'مۆدێرن سانس (Segoe UI / Tahoma)',
    labelEn: 'Modern Sans (Segoe UI / Clean)',
    cssFamily: "'Segoe UI', 'Noto Sans Arabic Variable', Arial, sans-serif",
  },
];

export function resolveFontFamily(key?: CertificateFontKey): string {
  const hit = CERTIFICATE_FONT_OPTIONS.find((f) => f.key === key);
  return hit ? hit.cssFamily : CERTIFICATE_FONT_OPTIONS[0].cssFamily;
}

export const PAPER_SIZE_DIMENSIONS: Record<
  CertificatePaperPreset,
  {
    landscape: {
      width: number;
      height: number;
      mmWidth: number;
      mmHeight: number;
      cssSize: string;
      label: string;
    };
    portrait: {
      width: number;
      height: number;
      mmWidth: number;
      mmHeight: number;
      cssSize: string;
      label: string;
    };
  }
> = {
  a4: {
    landscape: {
      width: 1123,
      height: 794,
      mmWidth: 297,
      mmHeight: 210,
      cssSize: 'A4 landscape',
      label: 'A4 297×210mm',
    },
    portrait: {
      width: 794,
      height: 1123,
      mmWidth: 210,
      mmHeight: 297,
      cssSize: 'A4 portrait',
      label: 'A4 210×297mm',
    },
  },
  a5: {
    landscape: {
      width: 794,
      height: 560,
      mmWidth: 210,
      mmHeight: 148,
      cssSize: 'A5 landscape',
      label: 'A5 210×148mm',
    },
    portrait: {
      width: 560,
      height: 794,
      mmWidth: 148,
      mmHeight: 210,
      cssSize: 'A5 portrait',
      label: 'A5 148×210mm',
    },
  },
  letter: {
    landscape: {
      width: 1056,
      height: 816,
      mmWidth: 279.4,
      mmHeight: 215.9,
      cssSize: 'letter landscape',
      label: 'Letter 279×216mm',
    },
    portrait: {
      width: 816,
      height: 1056,
      mmWidth: 215.9,
      mmHeight: 279.4,
      cssSize: 'letter portrait',
      label: 'Letter 216×279mm',
    },
  },
};

export const CERTIFICATE_VARIABLE_TOKENS = [
  { token: '{{name}}', labelKu: 'ناوی بەشداربوو (پاسپۆرت)', labelEn: 'Participant Name' },
  { token: '{{department}}', labelKu: 'بەش / بەڕێوەبەرایەتی', labelEn: 'Department' },
  { token: '{{course}}', labelKu: 'ناوی خول', labelEn: 'Course Title' },
  { token: '{{date}}', labelKu: 'بەرواری خول', labelEn: 'Course Dates' },
  { token: '{{days}}', labelKu: 'ژمارەی ڕۆژەکان', labelEn: 'Days Count' },
  { token: '{{instructor}}', labelKu: 'ڕاهێنەر', labelEn: 'Instructor' },
  { token: '{{location}}', labelKu: 'شوێن', labelEn: 'Location' },
  { token: '{{code}}', labelKu: 'کۆدی کارمەند', labelEn: 'Employee ID' },
  { token: '{{org}}', labelKu: 'ناوی دامەزراوە', labelEn: 'Organization' },
  { token: '{{course_en}}', labelKu: 'ناوی خول (EN)', labelEn: 'Course (EN)' },
  { token: '{{department_en}}', labelKu: 'بەش (EN)', labelEn: 'Department (EN)' },
  { token: '{{location_en}}', labelKu: 'شوێن (EN)', labelEn: 'Location (EN)' },
  { token: '{{instructor_en}}', labelKu: 'ڕاهێنەر (EN)', labelEn: 'Instructor (EN)' },
  { token: '{{org_en}}', labelKu: 'دامەزراوە (EN)', labelEn: 'Org (EN)' },
  { token: '{{course_ku}}', labelKu: 'ناوی خول (کوردی)', labelEn: 'Course (KU)' },
  { token: '{{department_ku}}', labelKu: 'بەش (کوردی)', labelEn: 'Department (KU)' },
  { token: '{{location_ku}}', labelKu: 'شوێن (کوردی)', labelEn: 'Location (KU)' },
  { token: '{{instructor_ku}}', labelKu: 'ڕاهێنەر (کوردی)', labelEn: 'Instructor (KU)' },
  { token: '{{org_ku}}', labelKu: 'دامەزراوە (کوردی)', labelEn: 'Org (KU)' },
];

export interface ResolvedLayerTextStyle {
  visible: boolean;
  x: number;
  y: number;
  width: number;
  font: CertificateFontKey;
  sizePx: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'center' | 'right' | 'left';
  lineHeight: number;
}

export interface ResolvedLayerPlacement {
  visible: boolean;
  x: number;
  y: number;
  width: number;
}

export function getDefaultLayerLayouts(
  orientation: 'landscape' | 'portrait',
  preset: CertificateTemplatePreset,
  config: CertificateConfig
): {
  org: ResolvedLayerTextStyle;
  title: ResolvedLayerTextStyle;
  subtitle: ResolvedLayerTextStyle;
  name: ResolvedLayerTextStyle;
  body: ResolvedLayerTextStyle;
  footer: ResolvedLayerTextStyle;
  serial: ResolvedLayerTextStyle;
  logos: ResolvedLayerPlacement;
  signatures: ResolvedLayerPlacement;
  seal: ResolvedLayerPlacement;
} {
  const accent = config.accentColor || preset.defaultAccent;
  const globalAlign = config.textAlign || 'center';
  const isPortrait = orientation === 'portrait';

  const makeTextLayer = (
    key: 'org' | 'title' | 'subtitle' | 'name' | 'body' | 'footer' | 'serial',
    fallback: ResolvedLayerTextStyle
  ): ResolvedLayerTextStyle => {
    const custom: CertificateTextBlockStyle | undefined = config.layers?.[key];
    return {
      visible: custom?.visible ?? fallback.visible,
      x: custom?.x ?? fallback.x,
      y: custom?.y ?? fallback.y,
      width: custom?.width ?? fallback.width,
      font: custom?.font ?? fallback.font,
      sizePx: custom?.sizePx ?? fallback.sizePx,
      color: custom?.color ?? fallback.color,
      bold: custom?.bold ?? fallback.bold,
      italic: custom?.italic ?? fallback.italic,
      align: custom?.align ?? fallback.align,
      lineHeight: custom?.lineHeight ?? fallback.lineHeight,
    };
  };

  const makePlaceLayer = (
    key: 'logos' | 'signatures' | 'seal',
    fallback: ResolvedLayerPlacement
  ): ResolvedLayerPlacement => {
    const custom: CertificateLayerPlacement | undefined = config.layers?.[key];
    return {
      visible: custom?.visible ?? fallback.visible,
      x: custom?.x ?? fallback.x,
      y: custom?.y ?? fallback.y,
      width: custom?.width ?? fallback.width,
    };
  };

  return {
    logos: makePlaceLayer('logos', {
      visible: true,
      x: 50,
      y: isPortrait ? 10 : 12,
      width: 84,
    }),
    org: makeTextLayer('org', {
      visible: true,
      x: 50,
      y: isPortrait ? 18 : 21,
      width: 82,
      font: config.bodyFont || 'noto-arabic',
      sizePx: 14,
      color: accent,
      bold: true,
      italic: false,
      align: globalAlign,
      lineHeight: 1.4,
    }),
    title: makeTextLayer('title', {
      visible: true,
      x: 50,
      y: isPortrait ? 27 : 31,
      width: 84,
      font: config.titleFont || 'noto-arabic',
      sizePx: config.titleSizePx ?? 36,
      color: config.titleColor || preset.defaultTitleColor,
      bold: true,
      italic: false,
      align: globalAlign,
      lineHeight: 1.25,
    }),
    subtitle: makeTextLayer('subtitle', {
      visible: true,
      x: 50,
      y: isPortrait ? 35 : 41,
      width: 78,
      font: config.bodyFont || 'noto-arabic',
      sizePx: 16,
      color: config.bodyColor || preset.defaultBodyColor,
      bold: false,
      italic: false,
      align: globalAlign,
      lineHeight: 1.4,
    }),
    name: makeTextLayer('name', {
      visible: true,
      x: 50,
      y: isPortrait ? 44 : 50,
      width: 82,
      font: config.nameFont || 'noto-arabic',
      sizePx: config.nameSizePx ?? 42,
      color: config.nameColor || preset.defaultNameColor,
      bold: config.nameBold ?? true,
      italic: config.nameItalic ?? false,
      align: globalAlign,
      lineHeight: 1.25,
    }),
    body: makeTextLayer('body', {
      visible: true,
      x: 50,
      y: isPortrait ? 58 : 64,
      width: 78,
      font: config.bodyFont || 'noto-arabic',
      sizePx: config.bodySizePx ?? 18,
      color: config.bodyColor || preset.defaultBodyColor,
      bold: false,
      italic: false,
      align: globalAlign,
      lineHeight: 1.7,
    }),
    footer: makeTextLayer('footer', {
      visible: true,
      x: 50,
      y: isPortrait ? 69 : 75,
      width: 76,
      font: config.bodyFont || 'noto-arabic',
      sizePx: 13,
      color: config.bodyColor || preset.defaultBodyColor,
      bold: false,
      italic: false,
      align: globalAlign,
      lineHeight: 1.45,
    }),
    signatures: makePlaceLayer('signatures', {
      visible: true,
      x: 42,
      y: isPortrait ? 84 : 87,
      width: 64,
    }),
    seal: makePlaceLayer('seal', {
      visible: config.showSeal ?? true,
      x: 84,
      y: isPortrait ? 83 : 85,
      width: 15,
    }),
    serial: makeTextLayer('serial', {
      visible: true,
      x: 84,
      y: isPortrait ? 92 : 94,
      width: 24,
      font: 'modern-sans',
      sizePx: 11,
      color: '#475569',
      bold: false,
      italic: false,
      align: 'center',
      lineHeight: 1.35,
    }),
  };
}

export const LAYER_LABELS: Record<
  CertificateLayerKey,
  { ku: string; en: string; isText: boolean }
> = {
  logos: { ku: 'لۆگۆکان', en: 'Logos', isText: false },
  org: { ku: 'ناوی دامەزراوە', en: 'Organization', isText: true },
  title: { ku: 'سەردێڕی بڕوانامە', en: 'Main Title', isText: true },
  subtitle: { ku: 'ژێرناونیشان', en: 'Subtitle', isText: true },
  name: { ku: 'ناوی بەشداربوو', en: 'Recipient Name', isText: true },
  body: { ku: 'دەقی ناوەڕۆک', en: 'Body Text', isText: true },
  footer: { ku: 'دێڕی کۆتایی', en: 'Footer Note', isText: true },
  signatures: { ku: 'ئیمزا ئەلکترۆنییەکان', en: 'Signatures', isText: false },
  seal: { ku: 'مۆری فەرمی', en: 'Official Seal', isText: false },
  serial: { ku: 'بەروار و زنجیرە', en: 'Date & Serial', isText: true },
};

export function getCertificateTextPreset(
  presetLang: 'ku' | 'en' | 'bilingual'
): Pick<
  CertificateConfig,
  | 'contentLang'
  | 'orgText'
  | 'titleText'
  | 'subtitleText'
  | 'namePrefixText'
  | 'bodyText'
  | 'footerNoteText'
  | 'direction'
  | 'titleFont'
  | 'nameFont'
  | 'bodyFont'
> {
  if (presetLang === 'en') {
    return {
      contentLang: 'en',
      orgText: '{{org}}',
      titleText: 'CERTIFICATE OF PARTICIPATION',
      subtitleText: 'THIS CERTIFICATE IS PROUDLY PRESENTED TO',
      namePrefixText: '',
      bodyText:
        'For successfully attending and completing the training program "{{course}}" ({{days}} days) held from {{date}} at {{location}}.\nDepartment: {{department}}',
      footerNoteText: 'Issued in recognition of active participation and commitment.',
      direction: 'ltr',
      titleFont: 'classic-serif',
      nameFont: 'editorial-display',
      bodyFont: 'classic-serif',
    };
  }

  if (presetLang === 'bilingual') {
    return {
      contentLang: 'auto',
      orgText: '{{org_ku}}  |  {{org_en}}',
      titleText: 'بڕوانامەی بەشداربوون  |  CERTIFICATE OF ATTENDANCE',
      subtitleText: 'پێشکەش دەکرێت بە بەڕێز / PROUDLY PRESENTED TO',
      namePrefixText: '',
      bodyText:
        'بەهۆی بەشداریکردنی سەرکەوتووانەی لە خولی ڕاهێنانی «{{course_ku}}» بۆ ماوەی {{days}} ڕۆژ لە بەرواری {{date}}.\nSuccessfully participated in "{{course_en}}" ({{department_en}}).',
      footerNoteText: '{{location_ku}} / {{location_en}} • {{date}}',
      direction: 'auto',
      titleFont: 'noto-arabic',
      nameFont: 'classic-serif',
      bodyFont: 'noto-arabic',
    };
  }

  return {
    contentLang: 'ku',
    orgText: '{{org}}',
    titleText: 'بڕوانامەی ڕێزلێنان و بەشداربوون',
    subtitleText: 'پێشکەش دەکرێت بە',
    namePrefixText: 'بەڕێز /',
    bodyText:
      'بە پێزانینەوە ئەم بڕوانامەیە دەبەخشرێت بە بەڕێزیان لە بەشی «{{department}}» بەهۆی بەشداریکردنی چالاکانەی لە خولی ڕاهێنانی «{{course}}» کە بۆ ماوەی {{days}} ڕۆژ لە بەرواری {{date}} ئەنجام درا.',
    footerNoteText: 'هیوای سەرکەوتن و بەردەوامی لە کارەکانیدا بۆ دەخوازین.',
    direction: 'rtl',
    titleFont: 'noto-arabic',
    nameFont: 'noto-arabic',
    bodyFont: 'noto-arabic',
  };
}

export function formatCourseDateRange(sessions: CourseSessionAdmin[]): string {
  if (!sessions.length) return '';
  const sorted = [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  const first = sorted[0].session_date;
  const last = sorted[sorted.length - 1].session_date;
  return first === last ? first : `${first} — ${last}`;
}

export function mergeCertificateDefaults(
  course: CourseRecord,
  sessions: CourseSessionAdmin[],
  orgDisplay: string,
  uiLang: 'ku' | 'en' = 'ku'
): Required<
  Pick<
    CertificateConfig,
    | 'templateId'
    | 'backgroundMode'
    | 'canvasBgColor'
    | 'showFrame'
    | 'showWatermark'
    | 'framePaddingPx'
    | 'contentScale'
    | 'paperPreset'
    | 'bgFit'
    | 'bgScalePercent'
    | 'bgOffsetX'
    | 'bgOffsetY'
    | 'showTitleUnderline'
    | 'showNameUnderline'
    | 'showIssueDate'
    | 'showSerialCode'
    | 'bgOverlayOpacity'
    | 'orientation'
    | 'direction'
    | 'contentLang'
    | 'accentColor'
    | 'orgText'
    | 'titleText'
    | 'subtitleText'
    | 'namePrefixText'
    | 'bodyText'
    | 'footerNoteText'
    | 'issueDateText'
    | 'serialFormat'
    | 'titleFont'
    | 'titleSizePx'
    | 'titleColor'
    | 'nameFont'
    | 'nameSizePx'
    | 'nameColor'
    | 'nameBold'
    | 'nameItalic'
    | 'bodyFont'
    | 'bodySizePx'
    | 'bodyColor'
    | 'textAlign'
    | 'useCourseLogos'
    | 'hiddenCourseLogoIds'
    | 'logoHeightPx'
    | 'showSeal'
    | 'sealLabel'
  >
> &
  CertificateConfig {
  const cfg = course.certificate_config || {};
  const preset =
    CERTIFICATE_TEMPLATES.find((t) => t.id === cfg.templateId) || CERTIFICATE_TEMPLATES[0];
  const kuDefaults = getCertificateTextPreset('ku');
  const enDefaults = getCertificateTextPreset('en');
  const targetPresetLang: 'ku' | 'en' =
    cfg.contentLang === 'en'
      ? 'en'
      : cfg.contentLang === 'ku'
        ? 'ku'
        : cfg.direction === 'ltr'
          ? 'en'
          : cfg.direction === 'rtl'
            ? 'ku'
            : uiLang;
  const activeDefaults = targetPresetLang === 'en' ? enDefaults : kuDefaults;

  const resolveDefaultText = (
    savedVal: string | undefined,
    kuDef: string | undefined,
    enDef: string | undefined,
    fallback: string
  ): string => {
    if (savedVal === undefined) return fallback;
    if (targetPresetLang === 'en' && savedVal === kuDef) {
      return enDef ?? fallback;
    }
    if (targetPresetLang === 'ku' && savedVal === enDef) {
      return kuDef ?? fallback;
    }
    return savedVal;
  };

  const lastSessionDate =
    sessions.length > 0
      ? [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date)).at(-1)
          ?.session_date || ''
      : '';

  const derivedBgMode =
    cfg.backgroundMode ||
    (cfg.activeCustomBgId ? 'custom-image' : 'template');

  return {
    ...cfg,
    templateId: preset.id,
    backgroundMode: derivedBgMode,
    canvasBgColor: cfg.canvasBgColor || preset.surfaceBg,
    showFrame: cfg.showFrame ?? true,
    showWatermark: cfg.showWatermark ?? derivedBgMode !== 'custom-image',
    framePaddingPx: cfg.framePaddingPx ?? 16,
    contentScale: cfg.contentScale ?? 100,
    paperPreset: cfg.paperPreset || 'a4',
    bgFit: cfg.bgFit || 'cover',
    bgScalePercent: cfg.bgScalePercent ?? 100,
    bgOffsetX: cfg.bgOffsetX ?? 0,
    bgOffsetY: cfg.bgOffsetY ?? 0,
    showTitleUnderline: cfg.showTitleUnderline ?? true,
    showNameUnderline: cfg.showNameUnderline ?? true,
    showIssueDate: cfg.showIssueDate ?? true,
    showSerialCode: cfg.showSerialCode ?? true,
    customBackgrounds: cfg.customBackgrounds || [],
    activeCustomBgId: cfg.activeCustomBgId ?? null,
    bgOverlayOpacity: cfg.bgOverlayOpacity ?? 15,
    orientation: cfg.orientation || 'landscape',
    direction: cfg.direction || 'auto',
    contentLang: cfg.contentLang || 'auto',
    accentColor: cfg.accentColor || preset.defaultAccent,
    orgText: cfg.orgText ?? activeDefaults.orgText ?? orgDisplay,
    titleText: resolveDefaultText(
      cfg.titleText,
      kuDefaults.titleText,
      enDefaults.titleText,
      activeDefaults.titleText ?? ''
    ),
    subtitleText: resolveDefaultText(
      cfg.subtitleText,
      kuDefaults.subtitleText,
      enDefaults.subtitleText,
      activeDefaults.subtitleText ?? ''
    ),
    namePrefixText: resolveDefaultText(
      cfg.namePrefixText,
      kuDefaults.namePrefixText,
      enDefaults.namePrefixText,
      activeDefaults.namePrefixText ?? ''
    ),
    bodyText: resolveDefaultText(
      cfg.bodyText,
      kuDefaults.bodyText,
      enDefaults.bodyText,
      activeDefaults.bodyText ?? ''
    ),
    footerNoteText: resolveDefaultText(
      cfg.footerNoteText,
      kuDefaults.footerNoteText,
      enDefaults.footerNoteText,
      activeDefaults.footerNoteText ?? ''
    ),
    issueDateText: cfg.issueDateText ?? lastSessionDate,
    serialFormat: cfg.serialFormat ?? 'CERT-{{code}}',
    titleFont: cfg.titleFont || activeDefaults.titleFont || 'noto-arabic',
    titleSizePx: cfg.titleSizePx ?? 36,
    titleColor: cfg.titleColor || preset.defaultTitleColor,
    nameFont: cfg.nameFont || activeDefaults.nameFont || 'noto-arabic',
    nameSizePx: cfg.nameSizePx ?? 42,
    nameColor: cfg.nameColor || preset.defaultNameColor,
    nameBold: cfg.nameBold ?? true,
    nameItalic: cfg.nameItalic ?? false,
    bodyFont: cfg.bodyFont || activeDefaults.bodyFont || 'noto-arabic',
    bodySizePx: cfg.bodySizePx ?? 18,
    bodyColor: cfg.bodyColor || preset.defaultBodyColor,
    textAlign: cfg.textAlign || 'center',
    useCourseLogos: cfg.useCourseLogos ?? true,
    hiddenCourseLogoIds: cfg.hiddenCourseLogoIds || [],
    logos: cfg.logos ?? course.logos ?? [],
    logoHeightPx: cfg.logoHeightPx ?? 64,
    signatures: cfg.signatures || [],
    showSeal: cfg.showSeal ?? true,
    sealLabel: cfg.sealLabel ?? 'OFFICIAL CERTIFICATE',
    sealImageUrl: cfg.sealImageUrl || '',
    layers: cfg.layers || {},
  };
}

export function getEffectiveLogoPlacement(
  logoId: string,
  index: number,
  totalCount: number,
  config: CertificateConfig,
  logosGroupPlacement: ResolvedLayerPlacement
): { visible: boolean; x: number; y: number; heightPx: number } {
  const custom = config.logoLayouts?.[logoId];
  let defaultX = logosGroupPlacement.x;
  if (totalCount === 2) {
    defaultX = index === 0 ? 82 : 18;
  } else if (totalCount >= 3) {
    defaultX = Math.round((84 - index * (68 / (totalCount - 1))) * 10) / 10;
  }
  return {
    visible: logosGroupPlacement.visible,
    x: custom?.x ?? defaultX,
    y: custom?.y ?? logosGroupPlacement.y,
    heightPx: custom?.heightPx ?? (config.logoHeightPx || 64),
  };
}

export interface CertificateRenderVars {
  name: string;
  department: string;
  department_ku?: string;
  department_en?: string;
  course: string;
  course_ku?: string;
  course_en?: string;
  date: string;
  days: string;
  instructor: string;
  instructor_ku?: string;
  instructor_en?: string;
  location: string;
  location_ku?: string;
  location_en?: string;
  code: string;
  org: string;
  org_ku?: string;
  org_en?: string;
}

export function resolveCertificateText(template: string, vars: CertificateRenderVars): string {
  if (!template) return '';
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*department_ku\s*\}\}/gi, vars.department_ku ?? vars.department)
    .replace(/\{\{\s*department_en\s*\}\}/gi, vars.department_en ?? vars.department)
    .replace(/\{\{\s*department\s*\}\}/gi, vars.department)
    .replace(/\{\{\s*course_ku\s*\}\}/gi, vars.course_ku ?? vars.course)
    .replace(/\{\{\s*course_en\s*\}\}/gi, vars.course_en ?? vars.course)
    .replace(/\{\{\s*course\s*\}\}/gi, vars.course)
    .replace(/\{\{\s*date\s*\}\}/gi, vars.date)
    .replace(/\{\{\s*days\s*\}\}/gi, vars.days)
    .replace(/\{\{\s*instructor_ku\s*\}\}/gi, vars.instructor_ku ?? vars.instructor)
    .replace(/\{\{\s*instructor_en\s*\}\}/gi, vars.instructor_en ?? vars.instructor)
    .replace(/\{\{\s*instructor\s*\}\}/gi, vars.instructor)
    .replace(/\{\{\s*location_ku\s*\}\}/gi, vars.location_ku ?? vars.location)
    .replace(/\{\{\s*location_en\s*\}\}/gi, vars.location_en ?? vars.location)
    .replace(/\{\{\s*location\s*\}\}/gi, vars.location)
    .replace(/\{\{\s*code\s*\}\}/gi, vars.code)
    .replace(/\{\{\s*org_ku\s*\}\}/gi, vars.org_ku ?? vars.org)
    .replace(/\{\{\s*org_en\s*\}\}/gi, vars.org_en ?? vars.org)
    .replace(/\{\{\s*org\s*\}\}/gi, vars.org);
}
