export type Lang = 'ku' | 'en';

export type AttendanceStatus = 'on_time' | 'late' | 'excused';
export type CheckInMethod = 'qr' | 'manual_admin';

export type InfoBoxIconName =
  | 'info'
  | 'map-pin'
  | 'user'
  | 'users'
  | 'clock'
  | 'calendar'
  | 'phone'
  | 'building'
  | 'award'
  | 'sparkles'
  | 'check-circle'
  | 'shield'
  | 'book-open'
  | 'bell';

export interface CourseExtraInfoBox {
  id: string;
  icon: InfoBoxIconName;
  text_ku: string;
  text_en?: string;
}

export interface CourseLogoItem {
  id: string;
  url: string;
  alt?: string;
  visible?: boolean;
}

export type CertificateFontKey =
  | 'noto-arabic'
  | 'classic-serif'
  | 'naskh-traditional'
  | 'modern-sans'
  | 'editorial-display';

export type CertificateLayerKey =
  | 'logos'
  | 'org'
  | 'title'
  | 'subtitle'
  | 'name'
  | 'body'
  | 'footer'
  | 'signatures'
  | 'seal'
  | 'serial';

export interface CertificateLayerPlacement {
  visible?: boolean;
  x?: number;
  y?: number;
  width?: number;
}

export interface CertificateTextBlockStyle extends CertificateLayerPlacement {
  font?: CertificateFontKey;
  sizePx?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'center' | 'right' | 'left';
  lineHeight?: number;
}

export interface CertificateCustomTextItem extends CertificateTextBlockStyle {
  id: string;
  text: string;
}

export type CertificateBackgroundMode =
  | 'template'
  | 'solid'
  | 'transparent'
  | 'custom-image';

export type CertificatePaperPreset = 'a4' | 'a5' | 'letter';

export interface CertificateCustomBackground {
  id: string;
  name: string;
  imageUrl: string;
  visible?: boolean;
}

export interface CertificateSignature {
  id: string;
  name: string;
  title: string;
  imageUrl: string;
  heightPx?: number;
  visible?: boolean;
}

export interface CertificateLogoPlacement {
  x?: number;
  y?: number;
  heightPx?: number;
}

export interface CertificateConfig {
  templateId?: string;
  contentLang?: 'auto' | 'ku' | 'en';
  backgroundMode?: CertificateBackgroundMode;
  canvasBgColor?: string;
  showFrame?: boolean;
  showWatermark?: boolean;
  framePaddingPx?: number;
  contentScale?: number;
  paperPreset?: CertificatePaperPreset;
  bgFit?: 'cover' | 'contain' | 'fill';
  bgScalePercent?: number;
  bgOffsetX?: number;
  bgOffsetY?: number;
  showTitleUnderline?: boolean;
  showNameUnderline?: boolean;
  showIssueDate?: boolean;
  showSerialCode?: boolean;
  customBackgrounds?: CertificateCustomBackground[];
  activeCustomBgId?: string | null;
  bgOverlayOpacity?: number;
  orientation?: 'landscape' | 'portrait';
  direction?: 'auto' | 'rtl' | 'ltr';
  accentColor?: string;
  orgText?: string;
  titleText?: string;
  subtitleText?: string;
  namePrefixText?: string;
  bodyText?: string;
  footerNoteText?: string;
  issueDateText?: string;
  serialFormat?: string;
  titleFont?: CertificateFontKey;
  titleSizePx?: number;
  titleColor?: string;
  nameFont?: CertificateFontKey;
  nameSizePx?: number;
  nameColor?: string;
  nameBold?: boolean;
  nameItalic?: boolean;
  bodyFont?: CertificateFontKey;
  bodySizePx?: number;
  bodyColor?: string;
  textAlign?: 'center' | 'right' | 'left';
  useCourseLogos?: boolean;
  hiddenCourseLogoIds?: string[];
  logos?: CourseLogoItem[];
  logoHeightPx?: number;
  logoLayouts?: Record<string, CertificateLogoPlacement>;
  signatures?: CertificateSignature[];
  showSeal?: boolean;
  sealLabel?: string;
  sealImageUrl?: string;
  layers?: {
    org?: CertificateTextBlockStyle;
    title?: CertificateTextBlockStyle;
    subtitle?: CertificateTextBlockStyle;
    name?: CertificateTextBlockStyle;
    body?: CertificateTextBlockStyle;
    footer?: CertificateTextBlockStyle;
    serial?: CertificateTextBlockStyle;
    logos?: CertificateLayerPlacement;
    signatures?: CertificateLayerPlacement;
    seal?: CertificateLayerPlacement;
  };
  customTexts?: CertificateCustomTextItem[];
}

export interface DepartmentItem {
  id: string;
  name: string;
  name_en: string | null;
}

export interface CourseRecord {
  id: string;
  slug: string;
  title_ku: string;
  title_en: string | null;
  description_ku: string | null;
  description_en: string | null;
  location_ku: string | null;
  location_en: string | null;
  instructor_name: string | null;
  instructor_name_en: string | null;
  timezone: string;
  grace_period_minutes: number;
  early_checkin_minutes: number;
  enforce_time_window: boolean;
  require_daily_pin: boolean;
  hide_day_selector: boolean;
  extra_info_boxes: CourseExtraInfoBox[];
  logos: CourseLogoItem[];
  certificate_config?: CertificateConfig;
  is_active: boolean;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface CourseSessionPublic {
  id: string;
  course_id: string;
  day_number: number;
  title_ku: string;
  title_en: string | null;
  session_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM:SS
  end_time: string; // HH:MM:SS
  is_open: boolean;
}

export interface CourseSessionAdmin extends CourseSessionPublic {
  daily_pin: string | null;
}

export interface AttendanceLogItem {
  id: string;
  course_id: string;
  session_id: string;
  employee_id: string;
  day_number: number;
  session_title_ku: string;
  session_title_en: string | null;
  session_date: string;
  full_name: string;
  department: string;
  phone: string;
  employee_code: string | null;
  job_title: string | null;
  checked_in_at: string;
  status: AttendanceStatus;
  minutes_late: number;
  check_in_method: CheckInMethod;
  notes: string | null;
}

export interface EmployeeProgressItem {
  session_id: string;
  day_number: number;
  title_ku: string;
  title_en: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  status: AttendanceStatus | null;
  minutes_late: number;
  checked_in_at: string | null;
}

export interface SharedFileItem {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export interface WhatsappDispatchLogItem {
  id: string;
  course_id: string;
  employee_id: string;
  phone: string;
  channel: 'whatsapp_web' | 'cloud_api';
  payload_type: 'certificate' | 'file' | 'text';
  status: 'sent' | 'opened' | 'failed';
  external_message_id: string | null;
  error_message: string | null;
  sent_at: string;
}

export interface WhatsappCloudConfigStatus {
  configured: boolean;
  envManaged: boolean;
  phoneNumberId: string;
  tokenMask: string;
  defaultTemplateName: string;
}

