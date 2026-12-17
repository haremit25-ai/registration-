export type Lang = 'ku' | 'en';

export type AttendanceStatus = 'on_time' | 'late' | 'excused';
export type CheckInMethod = 'qr' | 'manual_admin';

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
  timezone: string;
  grace_period_minutes: number;
  early_checkin_minutes: number;
  enforce_time_window: boolean;
  require_daily_pin: boolean;
  hide_day_selector: boolean;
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

