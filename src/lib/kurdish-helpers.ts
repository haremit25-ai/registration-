const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Convert Arabic-Indic and Eastern-Arabic digits to standard ASCII 0-9.
 */
export function toAsciiDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EASTERN_ARABIC_DIGITS.indexOf(d)));
}

/**
 * Normalize Iraqi/Kurdistan & international phone numbers so duplicates across
 * "+964 750 ...", "00964750...", "0750...", and "٠٧٥٠..." map to the same identity.
 */
export function normalizePhone(rawPhone: string): string {
  const ascii = toAsciiDigits(rawPhone).trim();
  const digits = ascii.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00964')) {
    const local = digits.slice(5).replace(/^0+/, '');
    return local ? `0${local}` : digits;
  }
  if (digits.startsWith('964') && digits.length >= 12) {
    const local = digits.slice(3).replace(/^0+/, '');
    return local ? `0${local}` : digits;
  }
  return digits;
}

/**
 * Build a deterministic identity key for an employee based on normalized phone
 * (primary) or normalized employee code.
 */
export function buildEmployeeIdentityKey(phone: string, employeeCode?: string | null): string {
  const normPhone = normalizePhone(phone);
  if (normPhone.length >= 6) {
    return `phone:${normPhone}`;
  }
  const normCode = toAsciiDigits(employeeCode ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  if (normCode) {
    return `code:${normCode}`;
  }
  return `phone:${normPhone}`;
}

/**
 * Get current date ("YYYY-MM-DD") and time ("HH:MM:SS") in the given IANA timezone.
 */
export function getZonedDateTimeParts(
  timezone = 'Asia/Baghdad',
  now: Date = new Date()
): { date: string; time: string; minutesOfDay: number; secondsOfDay: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone || 'Asia/Baghdad',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const date = `${map.year}-${map.month}-${map.day}`;
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;

  return {
    date,
    time,
    minutesOfDay: hour * 60 + minute,
    secondsOfDay: hour * 3600 + minute * 60 + second,
  };
}

export function parseTimeToSeconds(timeStr: string): number {
  const [h = '0', m = '0', s = '0'] = timeStr.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

export function formatTimeShort(timeStr: string): string {
  return timeStr.slice(0, 5);
}

/**
 * Evaluate attendance timing for a session given the current zoned clock.
 */
export function evaluateCheckInTiming(params: {
  sessionDate: string;
  startTime: string;
  endTime: string;
  gracePeriodMinutes: number;
  earlyCheckinMinutes: number;
  enforceTimeWindow: boolean;
  timezone: string;
  now?: Date;
}): {
  allowed: boolean;
  reason?: 'not_today' | 'too_early' | 'window_closed';
  status: 'on_time' | 'late';
  minutesLate: number;
  currentDate: string;
} {
  const zoned = getZonedDateTimeParts(params.timezone, params.now);
  const startSec = parseTimeToSeconds(params.startTime);
  const endSec = parseTimeToSeconds(params.endTime);
  const graceSec = Math.max(0, params.gracePeriodMinutes) * 60;
  const earlySec = Math.max(0, params.earlyCheckinMinutes) * 60;

  if (params.enforceTimeWindow) {
    if (zoned.date !== params.sessionDate) {
      return {
        allowed: false,
        reason: 'not_today',
        status: 'on_time',
        minutesLate: 0,
        currentDate: zoned.date,
      };
    }
    if (zoned.secondsOfDay < startSec - earlySec) {
      return {
        allowed: false,
        reason: 'too_early',
        status: 'on_time',
        minutesLate: 0,
        currentDate: zoned.date,
      };
    }
    if (zoned.secondsOfDay > endSec) {
      return {
        allowed: false,
        reason: 'window_closed',
        status: 'late',
        minutesLate: Math.max(1, Math.floor((zoned.secondsOfDay - startSec) / 60)),
        currentDate: zoned.date,
      };
    }
  }

  // Status evaluation: compare check-in moment against session_date + start_time + grace
  if (zoned.date < params.sessionDate) {
    return { allowed: true, status: 'on_time', minutesLate: 0, currentDate: zoned.date };
  }
  if (zoned.date > params.sessionDate) {
    // Checked in on a later calendar day (only reachable if enforceTimeWindow is false)
    const diffDays = Math.round(
      (Date.parse(zoned.date) - Date.parse(params.sessionDate)) / 86400000
    );
    const diffMinutes = Math.max(
      1,
      diffDays * 1440 + Math.floor((zoned.secondsOfDay - startSec) / 60)
    );
    return { allowed: true, status: 'late', minutesLate: diffMinutes, currentDate: zoned.date };
  }

  if (zoned.secondsOfDay <= startSec + graceSec) {
    return { allowed: true, status: 'on_time', minutesLate: 0, currentDate: zoned.date };
  }

  const minutesLate = Math.max(1, Math.ceil((zoned.secondsOfDay - startSec) / 60));
  return { allowed: true, status: 'late', minutesLate, currentDate: zoned.date };
}

export function slugifyCourseTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (base.length >= 3) return base.slice(0, 48);
  return `course-${Date.now().toString(36)}`;
}

/**
 * Format Iraqi or international phone numbers into pure E.164 digits (without "+")
 * for WhatsApp `wa.me/<digits>` and Meta Cloud API (e.g. "0750 123 4567" -> "9647501234567").
 */
export function toWhatsAppPhone(rawPhone: string, defaultCountryCode = '964'): string {
  const ascii = toAsciiDigits(rawPhone || '').trim();
  const digits = ascii.replace(/\D/g, '');
  if (!digits) return '';

  let clean = digits;
  if (clean.startsWith('00')) {
    clean = clean.slice(2);
  }
  if (clean.startsWith(`${defaultCountryCode}0`)) {
    clean = `${defaultCountryCode}${clean.slice(defaultCountryCode.length + 1)}`;
  } else if (clean.startsWith('0') && clean.length >= 10 && clean.length <= 12) {
    clean = `${defaultCountryCode}${clean.replace(/^0+/, '')}`;
  } else if (clean.length === 10 && clean.startsWith('7')) {
    clean = `${defaultCountryCode}${clean}`;
  }

  if (clean.length < 10 || clean.length > 15) return '';
  return clean;
}

