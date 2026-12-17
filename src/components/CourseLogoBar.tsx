/* eslint-disable @next/next/no-img-element */
import React from 'react';
import type { CourseLogoItem } from '@/lib/types';

/**
 * Renders 1-3 logos according to layout count:
 * - 1 logo: centered
 * - 2 logos: right & left (RTL start on right, end on left)
 * - 3 logos: evenly aligned across one single row
 */
export function CourseLogoBar({
  logos,
  variant = 'dark-card',
}: {
  logos: CourseLogoItem[];
  variant?: 'dark-card' | 'light-card';
}) {
  if (!logos || logos.length === 0) return null;

  const visible = logos.slice(0, 3);
  const frameClass =
    variant === 'dark-card'
      ? 'rounded-2xl bg-white/95 px-3 py-2 sm:px-4 sm:py-2.5 shadow-sm ring-1 ring-white/25 flex items-center justify-center'
      : 'rounded-2xl bg-slate-50 px-3 py-2 sm:px-4 sm:py-2.5 border border-slate-200 flex items-center justify-center';

  if (visible.length === 1) {
    return (
      <div className="flex items-center justify-center pb-1">
        <div className={`${frameClass} max-w-[200px]`}>
          <img
            src={visible[0].url}
            alt={visible[0].alt || 'Logo 1'}
            className="h-12 sm:h-16 w-auto max-w-full object-contain"
          />
        </div>
      </div>
    );
  }

  if (visible.length === 2) {
    return (
      <div dir="rtl" className="flex items-center justify-between gap-4 pb-1">
        <div className={`${frameClass} max-w-[46%]`}>
          <img
            src={visible[0].url}
            alt={visible[0].alt || 'Logo Right'}
            className="h-11 sm:h-14 w-auto max-w-full object-contain"
          />
        </div>
        <div className={`${frameClass} max-w-[46%]`}>
          <img
            src={visible[1].url}
            alt={visible[1].alt || 'Logo Left'}
            className="h-11 sm:h-14 w-auto max-w-full object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="grid grid-cols-3 items-center gap-2 sm:gap-4 pb-1">
      <div className={`${frameClass} justify-self-start max-w-full`}>
        <img
          src={visible[0].url}
          alt={visible[0].alt || 'Logo 1'}
          className="h-10 sm:h-14 w-auto max-w-full object-contain"
        />
      </div>
      <div className={`${frameClass} justify-self-center max-w-full`}>
        <img
          src={visible[1].url}
          alt={visible[1].alt || 'Logo 2'}
          className="h-10 sm:h-14 w-auto max-w-full object-contain"
        />
      </div>
      <div className={`${frameClass} justify-self-end max-w-full`}>
        <img
          src={visible[2].url}
          alt={visible[2].alt || 'Logo 3'}
          className="h-10 sm:h-14 w-auto max-w-full object-contain"
        />
      </div>
    </div>
  );
}
