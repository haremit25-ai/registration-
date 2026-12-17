import React from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import type { InfoBoxIconName } from '@/lib/types';

export const INFO_BOX_ICON_OPTIONS: Array<{
  value: InfoBoxIconName;
  labelKu: string;
  labelEn: string;
}> = [
  { value: 'info', labelKu: 'زانیاری', labelEn: 'Info' },
  { value: 'users', labelKu: 'گرووپ / بەشداربووان', labelEn: 'Groups / People' },
  { value: 'user', labelKu: 'کەس / ڕاهێنەر', labelEn: 'Person' },
  { value: 'map-pin', labelKu: 'شوێن', labelEn: 'Location' },
  { value: 'clock', labelKu: 'کات', labelEn: 'Time' },
  { value: 'calendar', labelKu: 'ڕۆژ / بەروار', labelEn: 'Date / Calendar' },
  { value: 'building', labelKu: 'دامەزراوە / بەش', labelEn: 'Organization' },
  { value: 'phone', labelKu: 'پەیوەندی / مۆبایل', labelEn: 'Phone' },
  { value: 'award', labelKu: 'بڕوانامە / خەڵات', labelEn: 'Certificate' },
  { value: 'book-open', labelKu: 'بابەت / پڕۆگرام', labelEn: 'Curriculum' },
  { value: 'check-circle', labelKu: 'مەرج / تێبینی گرنگ', labelEn: 'Important Check' },
  { value: 'sparkles', labelKu: 'تایبەتمەندی', labelEn: 'Highlight' },
  { value: 'shield', labelKu: 'ڕێنمایی', labelEn: 'Guideline' },
  { value: 'bell', labelKu: 'ئاگاداری', labelEn: 'Notice' },
];

export function InfoBoxIcon({
  name,
  className = 'h-4 w-4 text-teal-300 shrink-0',
}: {
  name: InfoBoxIconName;
  className?: string;
}) {
  switch (name) {
    case 'map-pin':
      return <MapPin className={className} />;
    case 'user':
      return <User className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'building':
      return <Building2 className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'check-circle':
      return <CheckCircle2 className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'bell':
      return <Bell className={className} />;
    case 'info':
    default:
      return <Info className={className} />;
  }
}

