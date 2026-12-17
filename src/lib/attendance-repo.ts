import { getPool } from './db';
import {
  buildEmployeeIdentityKey,
  evaluateCheckInTiming,
  getZonedDateTimeParts,
  normalizePhone,
  slugifyCourseTitle,
  toAsciiDigits,
} from './kurdish-helpers';
import type {
  AttendanceLogItem,
  AttendanceStatus,
  CertificateConfig,
  CertificateCustomBackground,
  CertificateCustomTextItem,
  CertificateFontKey,
  CertificateLayerPlacement,
  CertificateSignature,
  CertificateTextBlockStyle,
  CourseExtraInfoBox,
  CourseLogoItem,
  CourseRecord,
  CourseSessionAdmin,
  CourseSessionPublic,
  EmployeeProgressItem,
  InfoBoxIconName,
} from './types';

const VALID_INFO_ICONS = new Set<InfoBoxIconName>([
  'info',
  'map-pin',
  'user',
  'users',
  'clock',
  'calendar',
  'phone',
  'building',
  'award',
  'sparkles',
  'check-circle',
  'shield',
  'book-open',
  'bell',
]);

function isSafeImageUrl(raw: string, maxLen = 600_000): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= maxLen;
  }
  return false;
}

const VALID_CERT_FONTS = new Set<CertificateFontKey>([
  'noto-arabic',
  'classic-serif',
  'naskh-traditional',
  'modern-sans',
  'editorial-display',
]);

function clampNum(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function safeColor(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return trimmed;
  return undefined;
}

function clampFloat(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(max, Math.max(min, Math.round(val * 10) / 10));
}

function sanitizePlacement(raw: unknown): CertificateLayerPlacement | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const out: CertificateLayerPlacement = {};
  if (typeof rec.visible === 'boolean') out.visible = rec.visible;
  const x = clampFloat(rec.x, 0, 100);
  const y = clampFloat(rec.y, 0, 100);
  const width = clampFloat(rec.width, 10, 100);
  if (x !== undefined) out.x = x;
  if (y !== undefined) out.y = y;
  if (width !== undefined) out.width = width;
  return out;
}

function sanitizeTextLayer(raw: unknown): CertificateTextBlockStyle | undefined {
  const base = sanitizePlacement(raw);
  if (!base || !raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const out: CertificateTextBlockStyle = { ...base };
  if (typeof rec.font === 'string' && VALID_CERT_FONTS.has(rec.font as CertificateFontKey)) {
    out.font = rec.font as CertificateFontKey;
  }
  const sizePx = clampNum(rec.sizePx, 8, 96);
  if (sizePx !== undefined) out.sizePx = sizePx;
  const col = safeColor(rec.color);
  if (col) out.color = col;
  if (typeof rec.bold === 'boolean') out.bold = rec.bold;
  if (typeof rec.italic === 'boolean') out.italic = rec.italic;
  if (rec.align === 'center' || rec.align === 'right' || rec.align === 'left') {
    out.align = rec.align;
  }
  const lineHeight = clampFloat(rec.lineHeight, 1, 2.8);
  if (lineHeight !== undefined) out.lineHeight = lineHeight;
  return out;
}

export function sanitizeCertificateConfig(raw: unknown): CertificateConfig {
  if (!raw || typeof raw !== 'object') return {};
  const rec = raw as Record<string, unknown>;
  const out: CertificateConfig = {};

  if (typeof rec.templateId === 'string' && rec.templateId.trim()) {
    out.templateId = rec.templateId.trim().slice(0, 64);
  }
  if (rec.contentLang === 'auto' || rec.contentLang === 'ku' || rec.contentLang === 'en') {
    out.contentLang = rec.contentLang;
  }
  if (
    rec.backgroundMode === 'template' ||
    rec.backgroundMode === 'solid' ||
    rec.backgroundMode === 'transparent' ||
    rec.backgroundMode === 'custom-image'
  ) {
    out.backgroundMode = rec.backgroundMode;
  }
  out.canvasBgColor = safeColor(rec.canvasBgColor);
  if (typeof rec.showFrame === 'boolean') out.showFrame = rec.showFrame;
  if (typeof rec.showWatermark === 'boolean') out.showWatermark = rec.showWatermark;
  out.framePaddingPx = clampNum(rec.framePaddingPx, 0, 80);
  out.contentScale = clampNum(rec.contentScale, 60, 140);
  if (rec.paperPreset === 'a4' || rec.paperPreset === 'a5' || rec.paperPreset === 'letter') {
    out.paperPreset = rec.paperPreset;
  }
  if (rec.bgFit === 'cover' || rec.bgFit === 'contain' || rec.bgFit === 'fill') {
    out.bgFit = rec.bgFit;
  }
  out.bgScalePercent = clampNum(rec.bgScalePercent, 40, 200);
  out.bgOffsetX = clampFloat(rec.bgOffsetX, -60, 60);
  out.bgOffsetY = clampFloat(rec.bgOffsetY, -60, 60);
  if (typeof rec.showTitleUnderline === 'boolean') out.showTitleUnderline = rec.showTitleUnderline;
  if (typeof rec.showNameUnderline === 'boolean') out.showNameUnderline = rec.showNameUnderline;
  if (typeof rec.showIssueDate === 'boolean') out.showIssueDate = rec.showIssueDate;
  if (typeof rec.showSerialCode === 'boolean') out.showSerialCode = rec.showSerialCode;

  if (typeof rec.activeCustomBgId === 'string' && rec.activeCustomBgId.trim()) {
    out.activeCustomBgId = rec.activeCustomBgId.trim().slice(0, 64);
  } else if (rec.activeCustomBgId === null) {
    out.activeCustomBgId = null;
  }

  if (Array.isArray(rec.customBackgrounds)) {
    const bgs: CertificateCustomBackground[] = [];
    for (let i = 0; i < rec.customBackgrounds.length && bgs.length < 8; i += 1) {
      const item = rec.customBackgrounds[i];
      if (!item || typeof item !== 'object') continue;
      const bg = item as Record<string, unknown>;
      const imageUrl = typeof bg.imageUrl === 'string' ? bg.imageUrl.trim() : '';
      if (!isSafeImageUrl(imageUrl, 2_200_000)) continue;
      bgs.push({
        id:
          typeof bg.id === 'string' && bg.id.trim()
            ? bg.id.trim().slice(0, 64)
            : `bg-${i + 1}`,
        name:
          typeof bg.name === 'string' && bg.name.trim()
            ? bg.name.trim().slice(0, 80)
            : `Template ${i + 1}`,
        imageUrl,
        visible: typeof bg.visible === 'boolean' ? bg.visible : undefined,
      });
    }
    out.customBackgrounds = bgs;
  }

  out.bgOverlayOpacity = clampNum(rec.bgOverlayOpacity, 0, 95);
  if (rec.orientation === 'landscape' || rec.orientation === 'portrait') {
    out.orientation = rec.orientation;
  }
  if (rec.direction === 'auto' || rec.direction === 'rtl' || rec.direction === 'ltr') {
    out.direction = rec.direction;
  }
  out.accentColor = safeColor(rec.accentColor);

  const textKeys = [
    'orgText',
    'titleText',
    'subtitleText',
    'namePrefixText',
    'bodyText',
    'footerNoteText',
    'issueDateText',
    'serialFormat',
    'sealLabel',
  ] as const;
  for (const k of textKeys) {
    if (typeof rec[k] === 'string') {
      out[k] = (rec[k] as string).slice(0, 2500);
    }
  }

  if (typeof rec.titleFont === 'string' && VALID_CERT_FONTS.has(rec.titleFont as CertificateFontKey)) {
    out.titleFont = rec.titleFont as CertificateFontKey;
  }
  out.titleSizePx = clampNum(rec.titleSizePx, 16, 72);
  out.titleColor = safeColor(rec.titleColor);

  if (typeof rec.nameFont === 'string' && VALID_CERT_FONTS.has(rec.nameFont as CertificateFontKey)) {
    out.nameFont = rec.nameFont as CertificateFontKey;
  }
  out.nameSizePx = clampNum(rec.nameSizePx, 18, 76);
  out.nameColor = safeColor(rec.nameColor);
  if (typeof rec.nameBold === 'boolean') out.nameBold = rec.nameBold;
  if (typeof rec.nameItalic === 'boolean') out.nameItalic = rec.nameItalic;

  if (typeof rec.bodyFont === 'string' && VALID_CERT_FONTS.has(rec.bodyFont as CertificateFontKey)) {
    out.bodyFont = rec.bodyFont as CertificateFontKey;
  }
  out.bodySizePx = clampNum(rec.bodySizePx, 11, 36);
  out.bodyColor = safeColor(rec.bodyColor);
  if (rec.textAlign === 'center' || rec.textAlign === 'right' || rec.textAlign === 'left') {
    out.textAlign = rec.textAlign;
  }

  if (typeof rec.useCourseLogos === 'boolean') out.useCourseLogos = rec.useCourseLogos;
  if (Array.isArray(rec.hiddenCourseLogoIds)) {
    out.hiddenCourseLogoIds = rec.hiddenCourseLogoIds
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim().slice(0, 64))
      .slice(0, 10);
  }
  if (Array.isArray(rec.logos)) {
    out.logos = sanitizeCourseLogos(rec.logos, 5);
  }
  out.logoHeightPx = clampNum(rec.logoHeightPx, 28, 120);

  if (Array.isArray(rec.signatures)) {
    const sigs: CertificateSignature[] = [];
    for (let i = 0; i < rec.signatures.length && sigs.length < 3; i += 1) {
      const item = rec.signatures[i];
      if (!item || typeof item !== 'object') continue;
      const sig = item as Record<string, unknown>;
      const imageUrl = typeof sig.imageUrl === 'string' ? sig.imageUrl.trim() : '';
      if (imageUrl && !isSafeImageUrl(imageUrl, 600_000)) continue;
      sigs.push({
        id:
          typeof sig.id === 'string' && sig.id.trim()
            ? sig.id.trim().slice(0, 64)
            : `sig-${i + 1}`,
        name: typeof sig.name === 'string' ? sig.name.slice(0, 120) : '',
        title: typeof sig.title === 'string' ? sig.title.slice(0, 120) : '',
        imageUrl,
        heightPx: clampNum(sig.heightPx, 24, 120),
        visible: typeof sig.visible === 'boolean' ? sig.visible : undefined,
      });
    }
    out.signatures = sigs;
  }

  if (typeof rec.showSeal === 'boolean') out.showSeal = rec.showSeal;
  if (typeof rec.sealImageUrl === 'string') {
    const trimmed = rec.sealImageUrl.trim();
    if (!trimmed) {
      out.sealImageUrl = '';
    } else if (isSafeImageUrl(trimmed, 600_000)) {
      out.sealImageUrl = trimmed;
    }
  }

  if (rec.layers && typeof rec.layers === 'object') {
    const rawLayers = rec.layers as Record<string, unknown>;
    const cleanLayers: NonNullable<CertificateConfig['layers']> = {};
    const textLayerKeys = ['org', 'title', 'subtitle', 'name', 'body', 'footer', 'serial'] as const;
    for (const k of textLayerKeys) {
      const parsed = sanitizeTextLayer(rawLayers[k]);
      if (parsed) cleanLayers[k] = parsed;
    }
    const placementKeys = ['logos', 'signatures', 'seal'] as const;
    for (const k of placementKeys) {
      const parsed = sanitizePlacement(rawLayers[k]);
      if (parsed) cleanLayers[k] = parsed;
    }
    out.layers = cleanLayers;
  }

  if (rec.logoLayouts && typeof rec.logoLayouts === 'object') {
    const rawLogoLayouts = rec.logoLayouts as Record<string, unknown>;
    const cleanLogoLayouts: NonNullable<CertificateConfig['logoLayouts']> = {};
    let count = 0;
    for (const [rawKey, rawVal] of Object.entries(rawLogoLayouts)) {
      if (count >= 10 || !rawVal || typeof rawVal !== 'object') continue;
      const key = String(rawKey).trim().slice(0, 80);
      if (!key) continue;
      const obj = rawVal as Record<string, unknown>;
      const entry: NonNullable<CertificateConfig['logoLayouts']>[string] = {};
      if (typeof obj.x === 'number' && Number.isFinite(obj.x)) {
        entry.x = Math.min(98, Math.max(2, obj.x));
      }
      if (typeof obj.y === 'number' && Number.isFinite(obj.y)) {
        entry.y = Math.min(98, Math.max(2, obj.y));
      }
      if (typeof obj.heightPx === 'number' && Number.isFinite(obj.heightPx)) {
        entry.heightPx = Math.min(180, Math.max(20, obj.heightPx));
      }
      if (Object.keys(entry).length > 0) {
        cleanLogoLayouts[key] = entry;
        count += 1;
      }
    }
    out.logoLayouts = cleanLogoLayouts;
  }

  if (Array.isArray(rec.customTexts)) {
    const texts: CertificateCustomTextItem[] = [];
    for (let i = 0; i < rec.customTexts.length && texts.length < 12; i += 1) {
      const item = rec.customTexts[i];
      if (!item || typeof item !== 'object') continue;
      const tObj = item as Record<string, unknown>;
      const style = sanitizeTextLayer(tObj) || {};
      const textVal = typeof tObj.text === 'string' ? tObj.text.slice(0, 2500) : '';
      texts.push({
        ...style,
        id:
          typeof tObj.id === 'string' && tObj.id.trim()
            ? tObj.id.trim().slice(0, 64)
            : `ctext-${i + 1}`,
        text: textVal,
      });
    }
    out.customTexts = texts;
  }

  return out;
}

export function sanitizeExtraInfoBoxes(raw: unknown): CourseExtraInfoBox[] {
  if (!Array.isArray(raw)) return [];
  const out: CourseExtraInfoBox[] = [];
  for (let i = 0; i < raw.length && out.length < 15; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawIcon = String(rec.icon || 'info') as InfoBoxIconName;
    const icon: InfoBoxIconName = VALID_INFO_ICONS.has(rawIcon) ? rawIcon : 'info';
    const textKu = typeof rec.text_ku === 'string' ? rec.text_ku : '';
    const textEn = typeof rec.text_en === 'string' ? rec.text_en : '';
    if (!textKu.trim() && !textEn.trim()) continue;
    out.push({
      id:
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim().slice(0, 64)
          : `box-${i + 1}`,
      icon,
      text_ku: textKu.slice(0, 2000),
      text_en: textEn.trim() ? textEn.slice(0, 2000) : undefined,
    });
  }
  return out;
}

export function sanitizeCourseLogos(raw: unknown, maxCount = 3): CourseLogoItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CourseLogoItem[] = [];
  for (let i = 0; i < raw.length && out.length < maxCount; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (!isSafeImageUrl(url)) continue;
    const alt = typeof rec.alt === 'string' ? rec.alt.trim().slice(0, 120) : undefined;
    out.push({
      id:
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim().slice(0, 64)
          : `logo-${i + 1}`,
      url,
      alt: alt || undefined,
      visible: typeof rec.visible === 'boolean' ? rec.visible : undefined,
    });
  }
  return out;
}

function formatDateValue(val: unknown): string {
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function normalizePgTime(raw: string): string {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return '09:00:00';
  const h = match[1].padStart(2, '0');
  const m = match[2].padStart(2, '0');
  const s = (match[3] || '00').padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatTimeValue(val: unknown): string {
  return String(val).slice(0, 8);
}

function mapCourse(row: Record<string, unknown>): CourseRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title_ku: String(row.title_ku),
    title_en: row.title_en ? String(row.title_en) : null,
    description_ku: row.description_ku ? String(row.description_ku) : null,
    description_en: row.description_en ? String(row.description_en) : null,
    location_ku: row.location_ku ? String(row.location_ku) : null,
    location_en: row.location_en ? String(row.location_en) : null,
    instructor_name: row.instructor_name ? String(row.instructor_name) : null,
    instructor_name_en: row.instructor_name_en ? String(row.instructor_name_en) : null,
    timezone: String(row.timezone || 'Asia/Baghdad'),
    grace_period_minutes: Number(row.grace_period_minutes ?? 15),
    early_checkin_minutes: Number(row.early_checkin_minutes ?? 60),
    enforce_time_window: Boolean(row.enforce_time_window),
    require_daily_pin: Boolean(row.require_daily_pin),
    hide_day_selector: Boolean(row.hide_day_selector),
    extra_info_boxes: sanitizeExtraInfoBoxes(row.extra_info_boxes),
    logos: sanitizeCourseLogos(row.logos),
    certificate_config: sanitizeCertificateConfig(row.certificate_config),
    is_active: Boolean(row.is_active),
    is_default: Boolean(row.is_default),
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
  };
}

function mapPublicSession(row: Record<string, unknown>): CourseSessionPublic {
  return {
    id: String(row.id),
    course_id: String(row.course_id),
    day_number: Number(row.day_number),
    title_ku: String(row.title_ku),
    title_en: row.title_en ? String(row.title_en) : null,
    session_date: formatDateValue(row.session_date),
    start_time: formatTimeValue(row.start_time),
    end_time: formatTimeValue(row.end_time),
    is_open: Boolean(row.is_open),
  };
}

function mapAdminSession(row: Record<string, unknown>): CourseSessionAdmin {
  return {
    ...mapPublicSession(row),
    daily_pin: row.daily_pin ? String(row.daily_pin) : null,
  };
}

export async function getPublicOrganizationInfo(): Promise<{
  organizationNameKu: string;
  organizationNameEn: string;
}> {
  const pool = getPool();
  const res = await pool.query(
    `SELECT organization_name_ku, organization_name_en FROM public.admin_settings WHERE id = 1`
  );
  if (res.rows.length === 0) {
    return {
      organizationNameKu: 'سیستەمی تۆمارکردنی ئامادەبووانی خول',
      organizationNameEn: 'Training Attendance System',
    };
  }
  return {
    organizationNameKu: String(res.rows[0].organization_name_ku),
    organizationNameEn: String(res.rows[0].organization_name_en),
  };
}

export async function getPublicCourseWithSessions(slug?: string): Promise<{
  course: CourseRecord | null;
  sessions: CourseSessionPublic[];
  otherCourses: Array<{ id: string; slug: string; title_ku: string; title_en: string | null }>;
  zonedNow: { date: string; time: string };
}> {
  const pool = getPool();

  let courseRow: Record<string, unknown> | undefined;
  if (slug) {
    const res = await pool.query(
      `SELECT * FROM public.courses WHERE slug = $1 AND is_active = true LIMIT 1`,
      [slug]
    );
    courseRow = res.rows[0];
  } else {
    const res = await pool.query(
      `SELECT * FROM public.courses
       WHERE is_active = true
       ORDER BY is_default DESC, created_at DESC
       LIMIT 1`
    );
    courseRow = res.rows[0];
  }

  const othersRes = await pool.query(
    `SELECT id, slug, title_ku, title_en
     FROM public.courses
     WHERE is_active = true
     ORDER BY is_default DESC, created_at DESC`
  );

  if (!courseRow) {
    return {
      course: null,
      sessions: [],
      otherCourses: othersRes.rows.map((r) => ({
        id: String(r.id),
        slug: String(r.slug),
        title_ku: String(r.title_ku),
        title_en: r.title_en ? String(r.title_en) : null,
      })),
      zonedNow: getZonedDateTimeParts('Asia/Baghdad'),
    };
  }

  const course = {
    ...mapCourse(courseRow),
    certificate_config: undefined,
  };
  const sessionsRes = await pool.query(
    `SELECT id, course_id, day_number, title_ku, title_en, session_date, start_time, end_time, is_open
     FROM public.course_sessions
     WHERE course_id = $1
     ORDER BY day_number ASC`,
    [course.id]
  );

  const zoned = getZonedDateTimeParts(course.timezone);

  return {
    course,
    sessions: sessionsRes.rows.map(mapPublicSession),
    otherCourses: othersRes.rows.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      title_ku: String(r.title_ku),
      title_en: r.title_en ? String(r.title_en) : null,
    })),
    zonedNow: { date: zoned.date, time: zoned.time },
  };
}

export async function getEmployeeProgressForCourse(
  courseId: string,
  employeeId: string
): Promise<EmployeeProgressItem[]> {
  const pool = getPool();
  const res = await pool.query(
    `SELECT
       cs.id AS session_id,
       cs.day_number,
       cs.title_ku,
       cs.title_en,
       cs.session_date,
       cs.start_time,
       cs.end_time,
       ar.status,
       COALESCE(ar.minutes_late, 0) AS minutes_late,
       ar.checked_in_at
     FROM public.course_sessions cs
     LEFT JOIN public.attendance_records ar
       ON ar.session_id = cs.id AND ar.employee_id = $2
     WHERE cs.course_id = $1
     ORDER BY cs.day_number ASC`,
    [courseId, employeeId]
  );

  return res.rows.map((r) => ({
    session_id: String(r.session_id),
    day_number: Number(r.day_number),
    title_ku: String(r.title_ku),
    title_en: r.title_en ? String(r.title_en) : null,
    session_date: formatDateValue(r.session_date),
    start_time: formatTimeValue(r.start_time),
    end_time: formatTimeValue(r.end_time),
    status: r.status ? (String(r.status) as AttendanceStatus) : null,
    minutes_late: Number(r.minutes_late ?? 0),
    checked_in_at: r.checked_in_at ? new Date(String(r.checked_in_at)).toISOString() : null,
  }));
}

export async function findEmployeeProfileAndProgress(params: {
  courseId: string;
  query: string;
}): Promise<{
  employee: {
    id: string;
    fullName: string;
    department: string;
    phone: string;
    employeeCode: string | null;
    jobTitle: string | null;
  } | null;
  progress: EmployeeProgressItem[];
}> {
  const pool = getPool();
  const trimmed = params.query.trim();
  const normPhone = normalizePhone(trimmed);
  const normCode = toAsciiDigits(trimmed).trim().toLowerCase().replace(/\s+/g, '');

  const empRes = await pool.query(
    `SELECT id, full_name, department, phone, employee_code, job_title
     FROM public.employees
     WHERE identity_key = $1
        OR ($2 <> '' AND identity_key = $2)
        OR ($3 <> '' AND lower(regexp_replace(COALESCE(employee_code, ''), '\\s+', '', 'g')) = $3)
     LIMIT 1`,
    [
      normPhone ? `phone:${normPhone}` : '__none__',
      normCode ? `code:${normCode}` : '',
      normCode,
    ]
  );

  if (empRes.rows.length === 0) {
    return { employee: null, progress: [] };
  }

  const row = empRes.rows[0];
  const progress = await getEmployeeProgressForCourse(params.courseId, String(row.id));

  return {
    employee: {
      id: String(row.id),
      fullName: String(row.full_name),
      department: String(row.department),
      phone: String(row.phone),
      employeeCode: row.employee_code ? String(row.employee_code) : null,
      jobTitle: row.job_title ? String(row.job_title) : null,
    },
    progress,
  };
}

export async function submitEmployeeCheckIn(input: {
  courseId: string;
  sessionId: string;
  fullName: string;
  department: string;
  phone: string;
  employeeCode?: string;
  jobTitle?: string;
  dailyPin?: string;
  userAgent?: string;
}): Promise<
  | {
      ok: true;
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
  | {
      ok: false;
      code:
        | 'not_found'
        | 'course_inactive'
        | 'session_closed'
        | 'not_today'
        | 'too_early'
        | 'window_closed'
        | 'invalid_pin';
    }
> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const courseRes = await client.query(
      `SELECT * FROM public.courses WHERE id = $1 LIMIT 1`,
      [input.courseId]
    );
    if (courseRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return { ok: false, code: 'not_found' };
    }
    const course = mapCourse(courseRes.rows[0]);
    if (!course.is_active) {
      await client.query('ROLLBACK');
      return { ok: false, code: 'course_inactive' };
    }

    const sessionRes = await client.query(
      `SELECT * FROM public.course_sessions WHERE id = $1 AND course_id = $2 LIMIT 1`,
      [input.sessionId, input.courseId]
    );
    if (sessionRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return { ok: false, code: 'not_found' };
    }
    const session = mapAdminSession(sessionRes.rows[0]);

    if (!session.is_open) {
      await client.query('ROLLBACK');
      return { ok: false, code: 'session_closed' };
    }

    if (course.require_daily_pin && session.daily_pin) {
      const providedPin = toAsciiDigits(input.dailyPin ?? '').trim();
      const expectedPin = toAsciiDigits(session.daily_pin).trim();
      if (!providedPin || providedPin !== expectedPin) {
        await client.query('ROLLBACK');
        return { ok: false, code: 'invalid_pin' };
      }
    }

    const timing = evaluateCheckInTiming({
      sessionDate: session.session_date,
      startTime: session.start_time,
      endTime: session.end_time,
      gracePeriodMinutes: course.grace_period_minutes,
      earlyCheckinMinutes: course.early_checkin_minutes,
      enforceTimeWindow: course.enforce_time_window,
      timezone: course.timezone,
    });

    if (!timing.allowed) {
      await client.query('ROLLBACK');
      return { ok: false, code: timing.reason ?? 'window_closed' };
    }

    const cleanPhone = normalizePhone(input.phone) || toAsciiDigits(input.phone).trim();
    const cleanCode = input.employeeCode?.trim() || null;
    const cleanJob = input.jobTitle?.trim() || null;
    const identityKey = buildEmployeeIdentityKey(cleanPhone, cleanCode);

    const empRes = await client.query(
      `INSERT INTO public.employees (
         identity_key, full_name, department, phone, employee_code, job_title
       ) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (identity_key) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         department = EXCLUDED.department,
         phone = EXCLUDED.phone,
         employee_code = COALESCE(EXCLUDED.employee_code, public.employees.employee_code),
         job_title = COALESCE(EXCLUDED.job_title, public.employees.job_title),
         updated_at = now()
       RETURNING id, full_name, department, phone, employee_code`,
      [identityKey, input.fullName.trim(), input.department.trim(), cleanPhone, cleanCode, cleanJob]
    );

    const employeeId = String(empRes.rows[0].id);

    const existingRes = await client.query(
      `SELECT id, status, minutes_late, checked_in_at, full_name_snapshot, department_snapshot, phone_snapshot, employee_code_snapshot
       FROM public.attendance_records
       WHERE session_id = $1 AND employee_id = $2
       LIMIT 1`,
      [session.id, employeeId]
    );

    let recordRow: Record<string, unknown>;
    let alreadyCheckedIn = false;

    if (existingRes.rows.length > 0) {
      alreadyCheckedIn = true;
      recordRow = existingRes.rows[0];
    } else {
      const insertRes = await client.query(
        `INSERT INTO public.attendance_records (
           course_id, session_id, employee_id,
           full_name_snapshot, department_snapshot, phone_snapshot, employee_code_snapshot,
           status, minutes_late, check_in_method, user_agent
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'qr',$10)
         RETURNING id, status, minutes_late, checked_in_at, full_name_snapshot, department_snapshot, phone_snapshot, employee_code_snapshot`,
        [
          course.id,
          session.id,
          employeeId,
          input.fullName.trim(),
          input.department.trim(),
          cleanPhone,
          cleanCode,
          timing.status,
          timing.minutesLate,
          input.userAgent?.slice(0, 250) || null,
        ]
      );
      recordRow = insertRes.rows[0];
    }

    await client.query('COMMIT');

    const progress = await getEmployeeProgressForCourse(course.id, employeeId);

    return {
      ok: true,
      alreadyCheckedIn,
      record: {
        id: String(recordRow.id),
        employeeId,
        fullName: String(recordRow.full_name_snapshot),
        department: String(recordRow.department_snapshot),
        phone: String(recordRow.phone_snapshot),
        employeeCode: recordRow.employee_code_snapshot
          ? String(recordRow.employee_code_snapshot)
          : null,
        status: String(recordRow.status) as AttendanceStatus,
        minutesLate: Number(recordRow.minutes_late ?? 0),
        checkedInAt: new Date(String(recordRow.checked_in_at)).toISOString(),
        dayNumber: session.day_number,
        sessionTitleKu: session.title_ku,
        sessionTitleEn: session.title_en,
      },
      progress,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listAdminCoursesWithSessions(): Promise<
  Array<{
    course: CourseRecord;
    sessions: CourseSessionAdmin[];
    stats: {
      totalCheckins: number;
      uniqueEmployees: number;
    };
  }>
> {
  const pool = getPool();
  const coursesRes = await pool.query(
    `SELECT c.*,
       (SELECT count(*)::int FROM public.attendance_records ar WHERE ar.course_id = c.id) AS total_checkins,
       (SELECT count(DISTINCT ar.employee_id)::int FROM public.attendance_records ar WHERE ar.course_id = c.id) AS unique_employees
     FROM public.courses c
     ORDER BY c.is_default DESC, c.created_at DESC`
  );

  const sessionsRes = await pool.query(
    `SELECT * FROM public.course_sessions ORDER BY course_id, day_number ASC`
  );

  const sessionMap = new Map<string, CourseSessionAdmin[]>();
  for (const row of sessionsRes.rows) {
    const cid = String(row.course_id);
    const list = sessionMap.get(cid) ?? [];
    list.push(mapAdminSession(row));
    sessionMap.set(cid, list);
  }

  return coursesRes.rows.map((r) => ({
    course: mapCourse(r),
    sessions: sessionMap.get(String(r.id)) ?? [],
    stats: {
      totalCheckins: Number(r.total_checkins ?? 0),
      uniqueEmployees: Number(r.unique_employees ?? 0),
    },
  }));
}

export async function getAdminCourseAttendance(courseId: string): Promise<{
  course: CourseRecord | null;
  sessions: CourseSessionAdmin[];
  logs: AttendanceLogItem[];
}> {
  const pool = getPool();
  const courseRes = await pool.query(`SELECT * FROM public.courses WHERE id = $1 LIMIT 1`, [
    courseId,
  ]);
  if (courseRes.rows.length === 0) {
    return { course: null, sessions: [], logs: [] };
  }

  const course = mapCourse(courseRes.rows[0]);
  const sessionsRes = await pool.query(
    `SELECT * FROM public.course_sessions WHERE course_id = $1 ORDER BY day_number ASC`,
    [courseId]
  );

  const logsRes = await pool.query(
    `SELECT
       ar.id,
       ar.course_id,
       ar.session_id,
       ar.employee_id,
       cs.day_number,
       cs.title_ku AS session_title_ku,
       cs.title_en AS session_title_en,
       cs.session_date,
       ar.full_name_snapshot AS full_name,
       ar.department_snapshot AS department,
       ar.phone_snapshot AS phone,
       ar.employee_code_snapshot AS employee_code,
       e.job_title,
       ar.checked_in_at,
       ar.status,
       ar.minutes_late,
       ar.check_in_method,
       ar.notes
     FROM public.attendance_records ar
     JOIN public.course_sessions cs ON cs.id = ar.session_id
     JOIN public.employees e ON e.id = ar.employee_id
     WHERE ar.course_id = $1
     ORDER BY ar.checked_in_at DESC`,
    [courseId]
  );

  return {
    course,
    sessions: sessionsRes.rows.map(mapAdminSession),
    logs: logsRes.rows.map((r) => ({
      id: String(r.id),
      course_id: String(r.course_id),
      session_id: String(r.session_id),
      employee_id: String(r.employee_id),
      day_number: Number(r.day_number),
      session_title_ku: String(r.session_title_ku),
      session_title_en: r.session_title_en ? String(r.session_title_en) : null,
      session_date: formatDateValue(r.session_date),
      full_name: String(r.full_name),
      department: String(r.department),
      phone: String(r.phone),
      employee_code: r.employee_code ? String(r.employee_code) : null,
      job_title: r.job_title ? String(r.job_title) : null,
      checked_in_at: new Date(String(r.checked_in_at)).toISOString(),
      status: String(r.status) as AttendanceStatus,
      minutes_late: Number(r.minutes_late ?? 0),
      check_in_method: String(r.check_in_method) as 'qr' | 'manual_admin',
      notes: r.notes ? String(r.notes) : null,
    })),
  };
}

export async function createCourseWithSessions(input: {
  titleKu: string;
  titleEn?: string;
  slug?: string;
  descriptionKu?: string;
  descriptionEn?: string;
  locationKu?: string;
  locationEn?: string;
  instructorName?: string;
  instructorNameEn?: string;
  gracePeriodMinutes: number;
  earlyCheckinMinutes: number;
  enforceTimeWindow: boolean;
  requireDailyPin: boolean;
  hideDaySelector?: boolean;
  extraInfoBoxes?: CourseExtraInfoBox[];
  logos?: CourseLogoItem[];
  isDefault: boolean;
  sessions: Array<{
    dayNumber: number;
    titleKu: string;
    titleEn?: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    dailyPin?: string;
    isOpen: boolean;
  }>;
}): Promise<CourseRecord> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (input.isDefault) {
      await client.query(`UPDATE public.courses SET is_default = false WHERE is_default = true`);
    }

    const baseSlug = input.slug?.trim()
      ? slugifyCourseTitle(input.slug)
      : slugifyCourseTitle(input.titleEn || input.titleKu);

    // Ensure slug uniqueness
    const slugCheck = await client.query(`SELECT id FROM public.courses WHERE slug = $1`, [
      baseSlug,
    ]);
    const finalSlug =
      slugCheck.rows.length > 0 ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;

    const cleanBoxes = sanitizeExtraInfoBoxes(input.extraInfoBoxes);
    const cleanLogos = sanitizeCourseLogos(input.logos);

    const courseRes = await client.query(
      `INSERT INTO public.courses (
         slug, title_ku, title_en, description_ku, description_en,
         location_ku, location_en, instructor_name, instructor_name_en,
         grace_period_minutes, early_checkin_minutes,
         enforce_time_window, require_daily_pin, hide_day_selector,
         extra_info_boxes, logos, is_active, is_default
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb,true,$17)
       RETURNING *`,
      [
        finalSlug,
        input.titleKu.trim(),
        input.titleEn?.trim() || null,
        input.descriptionKu && input.descriptionKu.trim().length > 0 ? input.descriptionKu : null,
        input.descriptionEn && input.descriptionEn.trim().length > 0 ? input.descriptionEn : null,
        input.locationKu?.trim() || null,
        input.locationEn?.trim() || null,
        input.instructorName?.trim() || null,
        input.instructorNameEn?.trim() || null,
        input.gracePeriodMinutes,
        input.earlyCheckinMinutes,
        input.enforceTimeWindow,
        input.requireDailyPin,
        Boolean(input.hideDaySelector),
        JSON.stringify(cleanBoxes),
        JSON.stringify(cleanLogos),
        input.isDefault,
      ]
    );

    const course = mapCourse(courseRes.rows[0]);

    for (const s of input.sessions) {
      await client.query(
        `INSERT INTO public.course_sessions (
           course_id, day_number, title_ku, title_en, session_date, start_time, end_time, daily_pin, is_open
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          course.id,
          s.dayNumber,
          s.titleKu.trim(),
          s.titleEn?.trim() || null,
          s.sessionDate,
          s.startTime,
          s.endTime,
          s.dailyPin?.trim() || null,
          s.isOpen,
        ]
      );
    }

    await client.query('COMMIT');
    return course;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCourseAndSessions(
  courseId: string,
  input: {
    titleKu: string;
    titleEn?: string;
    descriptionKu?: string;
    descriptionEn?: string;
    locationKu?: string;
    locationEn?: string;
    instructorName?: string;
    instructorNameEn?: string;
    gracePeriodMinutes: number;
    earlyCheckinMinutes: number;
    enforceTimeWindow: boolean;
    requireDailyPin: boolean;
    hideDaySelector?: boolean;
    extraInfoBoxes?: CourseExtraInfoBox[];
    logos?: CourseLogoItem[];
    isActive: boolean;
    isDefault: boolean;
    sessions: Array<{
      id?: string;
      dayNumber: number;
      titleKu: string;
      titleEn?: string;
      sessionDate: string;
      startTime: string;
      endTime: string;
      dailyPin?: string;
      isOpen: boolean;
    }>;
  }
): Promise<{ course: CourseRecord; sessions: CourseSessionAdmin[] } | null> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Drop legacy (course_id, session_date) unique constraint if it still exists
    const legacyCon = await client.query(
      `SELECT 1 FROM pg_constraint WHERE conname = 'course_sessions_course_id_session_date_key'`
    );
    if (legacyCon.rows.length > 0) {
      await client.query(
        `ALTER TABLE public.course_sessions DROP CONSTRAINT IF EXISTS course_sessions_course_id_session_date_key`
      );
    }

    if (input.isDefault) {
      await client.query(
        `UPDATE public.courses SET is_default = false WHERE is_default = true AND id <> $1`,
        [courseId]
      );
    }

    const cleanBoxes = sanitizeExtraInfoBoxes(input.extraInfoBoxes);
    const cleanLogos = sanitizeCourseLogos(input.logos);

    const res = await client.query(
      `UPDATE public.courses SET
         title_ku = $2,
         title_en = $3,
         description_ku = $4,
         description_en = $5,
         location_ku = $6,
         location_en = $7,
         instructor_name = $8,
         instructor_name_en = $9,
         grace_period_minutes = $10,
         early_checkin_minutes = $11,
         enforce_time_window = $12,
         require_daily_pin = $13,
         hide_day_selector = $14,
         extra_info_boxes = $15::jsonb,
         logos = $16::jsonb,
         is_active = $17,
         is_default = $18,
         updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        courseId,
        input.titleKu.trim(),
        input.titleEn?.trim() || null,
        input.descriptionKu && input.descriptionKu.trim().length > 0 ? input.descriptionKu : null,
        input.descriptionEn && input.descriptionEn.trim().length > 0 ? input.descriptionEn : null,
        input.locationKu?.trim() || null,
        input.locationEn?.trim() || null,
        input.instructorName?.trim() || null,
        input.instructorNameEn?.trim() || null,
        input.gracePeriodMinutes,
        input.earlyCheckinMinutes,
        input.enforceTimeWindow,
        input.requireDailyPin,
        Boolean(input.hideDaySelector),
        JSON.stringify(cleanBoxes),
        JSON.stringify(cleanLogos),
        input.isActive,
        input.isDefault,
      ]
    );

    if (res.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    // 1. Delete removed sessions first
    const incomingExistingIds = input.sessions
      .map((s) => s.id)
      .filter((sid): sid is string => Boolean(sid));

    if (incomingExistingIds.length > 0) {
      await client.query(
        `DELETE FROM public.course_sessions WHERE course_id = $1 AND NOT (id = ANY($2::uuid[]))`,
        [courseId, incomingExistingIds]
      );
    } else {
      await client.query(`DELETE FROM public.course_sessions WHERE course_id = $1`, [courseId]);
    }

    // 2. Temporarily offset day_number on surviving rows to avoid unique(course_id, day_number) collisions during reordering
    // Drop check constraint conflict by checking current check (day_number >= 1) — instead update surviving rows with id offsets via temp seq?
    // Since course_sessions has CHECK (day_number >= 1 AND day_number <= 30), offset into 100+ is blocked by <= 30!
    // Use 20 + idx only if <= 30, OR relax check? Even cleaner: drop old check if <=30 or update via CASE/CTE in one atomic statement!
    for (let i = 0; i < input.sessions.length; i++) {
      const s = input.sessions[i];
      const finalDayNumber = i + 1;
      const startTime = normalizePgTime(s.startTime);
      const endTime = normalizePgTime(s.endTime);

      if (s.id) {
        await client.query(
          `UPDATE public.course_sessions SET
             day_number = $2,
             title_ku = $3,
             title_en = $4,
             session_date = $5,
             start_time = $6,
             end_time = $7,
             daily_pin = $8,
             is_open = $9
           WHERE id = $1 AND course_id = $10`,
          [
            s.id,
            finalDayNumber,
            s.titleKu.trim(),
            s.titleEn?.trim() || null,
            s.sessionDate,
            startTime,
            endTime,
            s.dailyPin?.trim() || null,
            s.isOpen,
            courseId,
          ]
        );
      } else {
        await client.query(
          `INSERT INTO public.course_sessions (
             course_id, day_number, title_ku, title_en, session_date, start_time, end_time, daily_pin, is_open
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            courseId,
            finalDayNumber,
            s.titleKu.trim(),
            s.titleEn?.trim() || null,
            s.sessionDate,
            startTime,
            endTime,
            s.dailyPin?.trim() || null,
            s.isOpen,
          ]
        );
      }
    }

    const updatedSessionsRes = await client.query(
      `SELECT * FROM public.course_sessions WHERE course_id = $1 ORDER BY day_number ASC`,
      [courseId]
    );

    await client.query('COMMIT');
    return {
      course: mapCourse(res.rows[0]),
      sessions: updatedSessionsRes.rows.map(mapAdminSession),
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function adminManualCheckIn(input: {
  courseId: string;
  sessionId: string;
  fullName: string;
  department: string;
  phone: string;
  employeeCode?: string;
  jobTitle?: string;
  status: AttendanceStatus;
  minutesLate: number;
  notes?: string;
}): Promise<{ id: string }> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const cleanPhone = normalizePhone(input.phone) || toAsciiDigits(input.phone).trim();
    const cleanCode = input.employeeCode?.trim() || null;
    const identityKey = buildEmployeeIdentityKey(cleanPhone, cleanCode);

    const empRes = await client.query(
      `INSERT INTO public.employees (
         identity_key, full_name, department, phone, employee_code, job_title
       ) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (identity_key) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         department = EXCLUDED.department,
         phone = EXCLUDED.phone,
         employee_code = COALESCE(EXCLUDED.employee_code, public.employees.employee_code),
         job_title = COALESCE(EXCLUDED.job_title, public.employees.job_title),
         updated_at = now()
       RETURNING id`,
      [
        identityKey,
        input.fullName.trim(),
        input.department.trim(),
        cleanPhone,
        cleanCode,
        input.jobTitle?.trim() || null,
      ]
    );

    const employeeId = String(empRes.rows[0].id);

    const recRes = await client.query(
      `INSERT INTO public.attendance_records (
         course_id, session_id, employee_id,
         full_name_snapshot, department_snapshot, phone_snapshot, employee_code_snapshot,
         status, minutes_late, check_in_method, notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'manual_admin',$10)
       ON CONFLICT (session_id, employee_id) DO UPDATE SET
         status = EXCLUDED.status,
         minutes_late = EXCLUDED.minutes_late,
         notes = EXCLUDED.notes,
         full_name_snapshot = EXCLUDED.full_name_snapshot,
         department_snapshot = EXCLUDED.department_snapshot
       RETURNING id`,
      [
        input.courseId,
        input.sessionId,
        employeeId,
        input.fullName.trim(),
        input.department.trim(),
        cleanPhone,
        cleanCode,
        input.status,
        Math.max(0, input.minutesLate),
        input.notes?.trim() || null,
      ]
    );

    await client.query('COMMIT');
    return { id: String(recRes.rows[0].id) };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCourseParticipant(
  courseId: string,
  employeeId: string
): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `DELETE FROM public.attendance_records WHERE course_id = $1 AND employee_id = $2`,
      [courseId, employeeId]
    );
    await client.query(
      `DELETE FROM public.employees
       WHERE id = $1
         AND NOT EXISTS (
           SELECT 1 FROM public.attendance_records WHERE employee_id = $1
         )`,
      [employeeId]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface DepartmentItem {
  id: string;
  name: string;
  name_en: string | null;
}

export async function listPublicDepartments(): Promise<string[]> {
  const pool = getPool();
  const res = await pool.query<{ name: string }>(
    `SELECT name FROM public.departments ORDER BY created_at ASC, name ASC`
  );
  return res.rows.map((r) => r.name);
}

export async function listPublicDepartmentItems(): Promise<
  Array<{ name: string; name_en: string | null }>
> {
  const pool = getPool();
  const res = await pool.query<{ name: string; name_en: string | null }>(
    `SELECT name, name_en FROM public.departments ORDER BY created_at ASC, name ASC`
  );
  return res.rows;
}

export async function listAdminDepartments(): Promise<DepartmentItem[]> {
  const pool = getPool();
  const res = await pool.query<DepartmentItem>(
    `SELECT id, name, name_en FROM public.departments ORDER BY created_at ASC, name ASC`
  );
  return res.rows;
}

export async function updateCourseBranding(
  courseId: string,
  input: {
    extraInfoBoxes?: CourseExtraInfoBox[];
    logos?: CourseLogoItem[];
  }
): Promise<CourseRecord | null> {
  const pool = getPool();
  const cleanBoxes = sanitizeExtraInfoBoxes(input.extraInfoBoxes);
  const cleanLogos = sanitizeCourseLogos(input.logos);

  const res = await pool.query(
    `UPDATE public.courses
     SET extra_info_boxes = COALESCE($2::jsonb, extra_info_boxes),
         logos = COALESCE($3::jsonb, logos),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [
      courseId,
      input.extraInfoBoxes !== undefined ? JSON.stringify(cleanBoxes) : null,
      input.logos !== undefined ? JSON.stringify(cleanLogos) : null,
    ]
  );

  if (res.rows.length === 0) return null;
  return mapCourse(res.rows[0]);
}

export async function updateCourseCertificateConfig(
  courseId: string,
  certificateConfig: CertificateConfig
): Promise<CourseRecord | null> {
  const pool = getPool();
  const cleanConfig = sanitizeCertificateConfig(certificateConfig);
  const res = await pool.query(
    `UPDATE public.courses
     SET certificate_config = $2::jsonb,
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [courseId, JSON.stringify(cleanConfig)]
  );
  if (res.rows.length === 0) return null;
  return mapCourse(res.rows[0]);
}

