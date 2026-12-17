import type {
  CertificateConfig,
  CertificateFontKey,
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
  borderStyle: 'double-ornate' | 'royal-frame' | 'modern-ribbon' | 'minimal-clean' | 'ivory-classic' | 'crimson-crest';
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
    cssFamily: "'Traditional Arabic', 'Amiri', 'Noto Naskh Arabic', 'Noto Sans Arabic Variable', Georgia, serif",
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
    cssFamily: "'Palatino Linotype', Garamond, Georgia, 'Noto Sans Arabic Variable', serif",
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
];

export function getCertificateTextPreset(
  presetLang: 'ku' | 'en' | 'bilingual'
): Pick<
  CertificateConfig,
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
      orgText: '{{org}}',
      titleText: 'بڕوانامەی بەشداربوون  |  CERTIFICATE OF ATTENDANCE',
      subtitleText: 'پێشکەش دەکرێت بە بەڕێز / PROUDLY PRESENTED TO',
      namePrefixText: '',
      bodyText:
        'بەهۆی بەشداریکردنی سەرکەوتووانەی لە خولی ڕاهێنانی «{{course}}» بۆ ماوەی {{days}} ڕۆژ لە بەرواری {{date}}.\nSuccessfully participated in "{{course}}" ({{department}}).',
      footerNoteText: '{{location}} • {{date}}',
      direction: 'auto',
      titleFont: 'noto-arabic',
      nameFont: 'classic-serif',
      bodyFont: 'noto-arabic',
    };
  }

  return {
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
  orgDisplay: string
): Required<
  Pick<
    CertificateConfig,
    | 'templateId'
    | 'bgOverlayOpacity'
    | 'orientation'
    | 'direction'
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
  const lastSessionDate =
    sessions.length > 0
      ? [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date)).at(-1)
          ?.session_date || ''
      : '';

  return {
    ...cfg,
    templateId: preset.id,
    customBackgrounds: cfg.customBackgrounds || [],
    activeCustomBgId: cfg.activeCustomBgId ?? null,
    bgOverlayOpacity: cfg.bgOverlayOpacity ?? 25,
    orientation: cfg.orientation || 'landscape',
    direction: cfg.direction || 'auto',
    accentColor: cfg.accentColor || preset.defaultAccent,
    orgText: cfg.orgText ?? kuDefaults.orgText ?? orgDisplay,
    titleText: cfg.titleText ?? kuDefaults.titleText ?? '',
    subtitleText: cfg.subtitleText ?? kuDefaults.subtitleText ?? '',
    namePrefixText: cfg.namePrefixText ?? kuDefaults.namePrefixText ?? '',
    bodyText: cfg.bodyText ?? kuDefaults.bodyText ?? '',
    footerNoteText: cfg.footerNoteText ?? kuDefaults.footerNoteText ?? '',
    issueDateText: cfg.issueDateText ?? lastSessionDate,
    serialFormat: cfg.serialFormat ?? 'CERT-{{code}}',
    titleFont: cfg.titleFont || 'noto-arabic',
    titleSizePx: cfg.titleSizePx ?? 36,
    titleColor: cfg.titleColor || preset.defaultTitleColor,
    nameFont: cfg.nameFont || 'noto-arabic',
    nameSizePx: cfg.nameSizePx ?? 42,
    nameColor: cfg.nameColor || preset.defaultNameColor,
    nameBold: cfg.nameBold ?? true,
    nameItalic: cfg.nameItalic ?? false,
    bodyFont: cfg.bodyFont || 'noto-arabic',
    bodySizePx: cfg.bodySizePx ?? 18,
    bodyColor: cfg.bodyColor || preset.defaultBodyColor,
    textAlign: cfg.textAlign || 'center',
    useCourseLogos: cfg.useCourseLogos ?? true,
    logos: cfg.logos ?? course.logos ?? [],
    logoHeightPx: cfg.logoHeightPx ?? 64,
    signatures: cfg.signatures || [],
    showSeal: cfg.showSeal ?? true,
    sealLabel: cfg.sealLabel ?? 'OFFICIAL CERTIFICATE',
    sealImageUrl: cfg.sealImageUrl || '',
  };
}

export interface CertificateRenderVars {
  name: string;
  department: string;
  course: string;
  date: string;
  days: string;
  instructor: string;
  location: string;
  code: string;
  org: string;
}

export function resolveCertificateText(template: string, vars: CertificateRenderVars): string {
  if (!template) return '';
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*department\s*\}\}/gi, vars.department)
    .replace(/\{\{\s*course\s*\}\}/gi, vars.course)
    .replace(/\{\{\s*date\s*\}\}/gi, vars.date)
    .replace(/\{\{\s*days\s*\}\}/gi, vars.days)
    .replace(/\{\{\s*instructor\s*\}\}/gi, vars.instructor)
    .replace(/\{\{\s*location\s*\}\}/gi, vars.location)
    .replace(/\{\{\s*code\s*\}\}/gi, vars.code)
    .replace(/\{\{\s*org\s*\}\}/gi, vars.org);
}

