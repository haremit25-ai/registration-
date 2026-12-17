/* eslint-disable @next/next/no-img-element */
import React from 'react';
import { Award } from 'lucide-react';
import {
  CERTIFICATE_TEMPLATES,
  resolveCertificateText,
  resolveFontFamily,
  type CertificateRenderVars,
} from '@/lib/certificate-defaults';
import type { CertificateConfig, CourseLogoItem } from '@/lib/types';

function detectDirection(
  configured: 'auto' | 'rtl' | 'ltr' | undefined,
  sampleText: string
): 'rtl' | 'ltr' {
  if (configured === 'rtl' || configured === 'ltr') return configured;
  return /[\u0600-\u06FF]/.test(sampleText) ? 'rtl' : 'ltr';
}

function CornerOrnament({
  color,
  position,
}: {
  color: string;
  position: 'tl' | 'tr' | 'bl' | 'br';
}) {
  const rotate =
    position === 'tl'
      ? '0'
      : position === 'tr'
        ? '90'
        : position === 'br'
          ? '180'
          : '270';
  const posClass =
    position === 'tl'
      ? 'top-5 left-5'
      : position === 'tr'
        ? 'top-5 right-5'
        : position === 'bl'
          ? 'bottom-5 left-5'
          : 'bottom-5 right-5';

  return (
    <svg
      viewBox="0 0 80 80"
      className={`pointer-events-none absolute ${posClass} h-14 w-14 opacity-80`}
      style={{ transform: `rotate(${rotate}deg)`, color }}
      fill="none"
    >
      <path d="M4 4 H46 M4 4 V46" stroke="currentColor" strokeWidth="2.5" />
      <path d="M12 12 H36 M12 12 V36" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M4 22 C14 22 22 14 22 4" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function CertificateLogoStrip({
  logos,
  heightPx,
}: {
  logos: CourseLogoItem[];
  heightPx: number;
}) {
  if (!logos.length) return null;
  const visible = logos.slice(0, 5);

  if (visible.length === 1) {
    return (
      <div className="flex items-center justify-center w-full">
        <img
          src={visible[0].url}
          alt={visible[0].alt || 'Logo'}
          style={{ height: `${heightPx}px` }}
          className="w-auto max-w-[220px] object-contain"
        />
      </div>
    );
  }

  if (visible.length === 2) {
    return (
      <div dir="rtl" className="flex items-center justify-between w-full gap-6 px-4">
        <img
          src={visible[0].url}
          alt={visible[0].alt || 'Logo Right'}
          style={{ height: `${heightPx}px` }}
          className="w-auto max-w-[200px] object-contain"
        />
        <img
          src={visible[1].url}
          alt={visible[1].alt || 'Logo Left'}
          style={{ height: `${heightPx}px` }}
          className="w-auto max-w-[200px] object-contain"
        />
      </div>
    );
  }

  return (
    <div dir="rtl" className="flex items-center justify-between w-full gap-4 px-2">
      {visible.map((logo, idx) => (
        <div key={logo.id} className="flex-1 flex items-center justify-center">
          <img
            src={logo.url}
            alt={logo.alt || `Logo ${idx + 1}`}
            style={{ height: `${heightPx}px` }}
            className="w-auto max-w-full object-contain"
          />
        </div>
      ))}
    </div>
  );
}

export const A4_DIMENSIONS = {
  landscape: { width: 1123, height: 794 },
  portrait: { width: 794, height: 1123 },
} as const;

export function CertificateSheet({
  config,
  courseLogos,
  vars,
  className = '',
}: {
  config: CertificateConfig;
  courseLogos: CourseLogoItem[];
  vars: CertificateRenderVars;
  className?: string;
}) {
  const orientation = config.orientation || 'landscape';
  const dim = A4_DIMENSIONS[orientation];
  const preset =
    CERTIFICATE_TEMPLATES.find((t) => t.id === config.templateId) ||
    CERTIFICATE_TEMPLATES[0];

  const activeCustomBg = config.activeCustomBgId
    ? (config.customBackgrounds || []).find((b) => b.id === config.activeCustomBgId)
    : undefined;

  const accent = config.accentColor || preset.defaultAccent;
  const effectiveLogos =
    config.useCourseLogos !== false ? courseLogos : config.logos || [];
  const logoHeight = config.logoHeightPx || 64;

  const orgResolved = resolveCertificateText(config.orgText || '{{org}}', vars);
  const titleResolved = resolveCertificateText(config.titleText || '', vars);
  const subtitleResolved = resolveCertificateText(config.subtitleText || '', vars);
  const namePrefixResolved = resolveCertificateText(config.namePrefixText || '', vars);
  const bodyResolved = resolveCertificateText(config.bodyText || '', vars);
  const footerResolved = resolveCertificateText(config.footerNoteText || '', vars);
  const issueDateResolved = resolveCertificateText(config.issueDateText || '', vars);
  const serialResolved = resolveCertificateText(config.serialFormat || '', vars);

  const dir = detectDirection(config.direction, `${titleResolved} ${bodyResolved}`);
  const alignClass =
    config.textAlign === 'right'
      ? 'text-right items-end'
      : config.textAlign === 'left'
        ? 'text-left items-start'
        : 'text-center items-center';

  const overlayAlpha = Math.min(0.95, Math.max(0, (config.bgOverlayOpacity ?? 25) / 100));
  const signatures = (config.signatures || []).slice(0, 3);

  return (
    <div
      dir={dir}
      style={{
        width: `${dim.width}px`,
        height: `${dim.height}px`,
        background: activeCustomBg ? '#ffffff' : preset.bgGradient,
      }}
      className={`relative overflow-hidden select-none text-slate-900 flex flex-col justify-between ${
        orientation === 'landscape' ? 'px-16 py-12' : 'px-12 py-14'
      } ${className}`}
    >
      {/* Custom Uploaded Background Template */}
      {activeCustomBg && (
        <>
          <img
            src={activeCustomBg.imageUrl}
            alt={activeCustomBg.name}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          {overlayAlpha > 0 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: `rgba(255, 255, 255, ${overlayAlpha})` }}
            />
          )}
        </>
      )}

      {/* Built-in Vector Frames (shown when no custom background is selected) */}
      {!activeCustomBg && (
        <>
          {preset.borderStyle === 'modern-ribbon' ? (
            <>
              <div
                className="pointer-events-none absolute inset-y-0 start-0 w-7"
                style={{ backgroundColor: accent }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 start-7 w-1.5 opacity-40"
                style={{ backgroundColor: accent }}
              />
              <div
                className="pointer-events-none absolute inset-5 border-2"
                style={{ borderColor: `${accent}35` }}
              />
            </>
          ) : preset.borderStyle === 'minimal-clean' ? (
            <>
              <div
                className="pointer-events-none absolute inset-6 border"
                style={{ borderColor: `${accent}45` }}
              />
              <div
                className="pointer-events-none absolute inset-8 border-[3px]"
                style={{ borderColor: accent }}
              />
            </>
          ) : (
            <>
              <div
                className="pointer-events-none absolute inset-4 border-[4px]"
                style={{ borderColor: accent }}
              />
              <div
                className="pointer-events-none absolute inset-6 border"
                style={{ borderColor: `${accent}88` }}
              />
              <CornerOrnament color={accent} position="tl" />
              <CornerOrnament color={accent} position="tr" />
              <CornerOrnament color={accent} position="bl" />
              <CornerOrnament color={accent} position="br" />
            </>
          )}

          {/* Subtle watermark emblem */}
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04]"
            style={{ color: accent }}
          >
            <Award className="h-[340px] w-[340px]" />
          </div>
        </>
      )}

      {/* TOP SECTION: LOGOS & ORGANIZATION */}
      <div className="relative z-10 flex flex-col items-center gap-3 pt-1">
        {effectiveLogos.length > 0 && (
          <CertificateLogoStrip logos={effectiveLogos} heightPx={logoHeight} />
        )}
        {orgResolved && (
          <p
            style={{
              fontFamily: resolveFontFamily(config.bodyFont),
              color: accent,
            }}
            className="text-sm font-bold tracking-wider uppercase"
          >
            {orgResolved}
          </p>
        )}
      </div>

      {/* CENTER SECTION: TITLE, RECIPIENT NAME, DYNAMIC BODY */}
      <div className={`relative z-10 flex flex-col ${alignClass} justify-center gap-3.5 my-auto px-6`}>
        {titleResolved && (
          <div className="space-y-2 max-w-full">
            <h1
              style={{
                fontFamily: resolveFontFamily(config.titleFont),
                fontSize: `${config.titleSizePx ?? 36}px`,
                color: config.titleColor || preset.defaultTitleColor,
                lineHeight: 1.25,
              }}
              className="font-extrabold tracking-tight whitespace-pre-wrap"
            >
              {titleResolved}
            </h1>
            <div
              className={`h-1 w-32 rounded-full ${
                config.textAlign === 'right'
                  ? 'ms-auto'
                  : config.textAlign === 'left'
                    ? 'me-auto'
                    : 'mx-auto'
              }`}
              style={{ backgroundColor: accent }}
            />
          </div>
        )}

        {subtitleResolved && (
          <p
            style={{
              fontFamily: resolveFontFamily(config.bodyFont),
              color: config.bodyColor || preset.defaultBodyColor,
            }}
            className="text-base font-semibold tracking-wide opacity-90 whitespace-pre-wrap mt-1"
          >
            {subtitleResolved}
          </p>
        )}

        {/* Recipient Passport Name */}
        <div className="py-1 max-w-full">
          <div
            style={{
              fontFamily: resolveFontFamily(config.nameFont),
              fontSize: `${config.nameSizePx ?? 42}px`,
              color: config.nameColor || preset.defaultNameColor,
              fontWeight: config.nameBold === false ? 500 : 800,
              fontStyle: config.nameItalic ? 'italic' : 'normal',
              lineHeight: 1.25,
              borderColor: `${accent}45`,
            }}
            className="border-b-2 pb-1.5 px-6 inline-block"
          >
            {namePrefixResolved ? `${namePrefixResolved} ` : ''}
            {vars.name}
          </div>
        </div>

        {/* Dynamic Body Paragraph (preserves Enter & Space cleanly) */}
        {bodyResolved && (
          <p
            style={{
              fontFamily: resolveFontFamily(config.bodyFont),
              fontSize: `${config.bodySizePx ?? 18}px`,
              color: config.bodyColor || preset.defaultBodyColor,
              lineHeight: 1.75,
            }}
            className="max-w-4xl whitespace-pre-wrap"
          >
            {bodyResolved}
          </p>
        )}

        {footerResolved && (
          <p
            style={{
              fontFamily: resolveFontFamily(config.bodyFont),
              color: config.bodyColor || preset.defaultBodyColor,
            }}
            className="text-xs font-medium opacity-75 whitespace-pre-wrap"
          >
            {footerResolved}
          </p>
        )}
      </div>

      {/* BOTTOM SECTION: ISSUE DATE/SERIAL + SIGNATURES + OFFICIAL SEAL */}
      <div className="relative z-10 flex items-end justify-between gap-6 pt-3 pb-1">
        {/* Left / Start: Signatures OR Date */}
        <div className="flex-1 flex items-end justify-around gap-6">
          {signatures.length > 0 ? (
            signatures.map((sig) => (
              <div key={sig.id} className="flex flex-col items-center text-center min-w-[140px]">
                <div className="h-16 flex items-end justify-center mb-1">
                  {sig.imageUrl && (
                    <img
                      src={sig.imageUrl}
                      alt={sig.name || 'Signature'}
                      style={{ height: `${sig.heightPx || 54}px` }}
                      className="w-auto max-w-[170px] object-contain"
                    />
                  )}
                </div>
                <div
                  className="w-40 border-t pt-1.5"
                  style={{ borderColor: `${accent}88` }}
                >
                  {sig.name && (
                    <p
                      style={{ fontFamily: resolveFontFamily(config.bodyFont) }}
                      className="text-xs font-bold text-slate-900"
                    >
                      {sig.name}
                    </p>
                  )}
                  {sig.title && (
                    <p
                      style={{ fontFamily: resolveFontFamily(config.bodyFont) }}
                      className="text-[11px] font-medium text-slate-600"
                    >
                      {sig.title}
                    </p>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="text-xs text-slate-400" />
          )}
        </div>

        {/* Center/End Official Seal & Serial/Date Metadata */}
        <div className="shrink-0 flex flex-col items-center gap-2 text-center">
          {config.showSeal && (
            config.sealImageUrl ? (
              <img
                src={config.sealImageUrl}
                alt="Official Seal"
                className="h-20 w-20 object-contain"
              />
            ) : (
              <div
                className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-[3px] border-double p-1.5 shadow-xs"
                style={{
                  borderColor: accent,
                  backgroundColor: `${accent}10`,
                  color: accent,
                }}
              >
                <Award className="h-7 w-7 mb-0.5" />
                <span className="text-[7px] font-extrabold uppercase tracking-wider leading-tight text-center">
                  {config.sealLabel || 'OFFICIAL'}
                </span>
              </div>
            )
          )}

          {(issueDateResolved || serialResolved) && (
            <div className="text-[10px] font-semibold text-slate-600 tabular-nums space-y-0.5" dir="ltr">
              {issueDateResolved && <p>{issueDateResolved}</p>}
              {serialResolved && <p className="font-mono text-slate-500">{serialResolved}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

