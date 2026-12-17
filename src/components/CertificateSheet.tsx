/* eslint-disable @next/next/no-img-element */
import React from 'react';
import { Award } from 'lucide-react';
import {
  CERTIFICATE_TEMPLATES,
  getDefaultLayerLayouts,
  getEffectiveLogoPlacement,
  PAPER_SIZE_DIMENSIONS,
  resolveCertificateText,
  resolveFontFamily,
  type CertificateRenderVars,
} from '@/lib/certificate-defaults';
import type {
  CertificateConfig,
  CertificateLayerPlacement,
  CourseLogoItem,
} from '@/lib/types';

function detectDirection(
  configured: 'auto' | 'rtl' | 'ltr' | undefined,
  sampleText: string
): 'rtl' | 'ltr' {
  if (configured === 'rtl' || configured === 'ltr') return configured;
  return /[\u0600-\u06FF]/.test(sampleText) ? 'rtl' : 'ltr';
}

function CornerOrnament({
  color,
  insetPx,
  position,
}: {
  color: string;
  insetPx: number;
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

  const posStyle: React.CSSProperties =
    position === 'tl'
      ? { top: `${insetPx}px`, left: `${insetPx}px` }
      : position === 'tr'
        ? { top: `${insetPx}px`, right: `${insetPx}px` }
        : position === 'bl'
          ? { bottom: `${insetPx}px`, left: `${insetPx}px` }
          : { bottom: `${insetPx}px`, right: `${insetPx}px` };

  return (
    <svg
      viewBox="0 0 80 80"
      className="pointer-events-none absolute h-14 w-14 opacity-80"
      style={{ ...posStyle, transform: `rotate(${rotate}deg)`, color }}
      fill="none"
    >
      <path d="M4 4 H46 M4 4 V46" stroke="currentColor" strokeWidth="2.5" />
      <path d="M12 12 H36 M12 12 V36" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M4 22 C14 22 22 14 22 4" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export const A4_DIMENSIONS = {
  landscape: { width: 1123, height: 794 },
  portrait: { width: 794, height: 1123 },
} as const;

function LayerBox({
  layerKey,
  placement,
  interactive,
  selected,
  showSelectionGuides = false,
  onPointerDown,
  onDoubleClick,
  children,
}: {
  layerKey: string;
  placement: CertificateLayerPlacement;
  interactive?: boolean;
  selected?: boolean;
  showSelectionGuides?: boolean;
  onPointerDown?: (layer: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onDoubleClick?: (layer: string, e: React.MouseEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}) {
  if (placement.visible === false) return null;

  const boxStyle: React.CSSProperties = {
    left: `${placement.x ?? 50}%`,
    top: `${placement.y ?? 50}%`,
    ...(placement.width && placement.width > 0 ? { width: `${placement.width}%` } : {}),
    transform: 'translate(-50%, -50%)',
  };

  return (
    <div
      style={boxStyle}
      onPointerDown={
        interactive && onPointerDown
          ? (e) => onPointerDown(layerKey, e)
          : undefined
      }
      onDoubleClick={
        interactive && onDoubleClick
          ? (e) => onDoubleClick(layerKey, e)
          : undefined
      }
      className={`absolute z-10 ${
        interactive
          ? `cursor-grab active:cursor-grabbing rounded-lg transition-shadow select-none ${
              showSelectionGuides
                ? selected
                  ? 'ring-2 ring-teal-500 ring-offset-2 ring-offset-transparent bg-teal-500/[0.04]'
                  : 'hover:ring-1 hover:ring-teal-400/70'
                : ''
            }`
          : ''
      }`}
    >
      {children}
    </div>
  );
}

export function CertificateSheet({
  config,
  courseLogos,
  vars,
  interactive = false,
  selectedLayer = null,
  showCenterGuide = false,
  showSelectionGuides = false,
  onLayerPointerDown,
  onLayerDoubleClick,
  className = '',
}: {
  config: CertificateConfig;
  courseLogos: CourseLogoItem[];
  vars: CertificateRenderVars;
  interactive?: boolean;
  selectedLayer?: string | null;
  showCenterGuide?: boolean;
  showSelectionGuides?: boolean;
  onLayerPointerDown?: (layer: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onLayerDoubleClick?: (layer: string, e: React.MouseEvent<HTMLDivElement>) => void;
  className?: string;
}) {
  const orientation = config.orientation || 'landscape';
  const paperPreset = config.paperPreset || 'a4';
  const dim = PAPER_SIZE_DIMENSIONS[paperPreset][orientation];

  const preset =
    CERTIFICATE_TEMPLATES.find((t) => t.id === config.templateId) ||
    CERTIFICATE_TEMPLATES[0];

  const layouts = getDefaultLayerLayouts(orientation, preset, config);
  const bgMode = config.backgroundMode || (config.activeCustomBgId ? 'custom-image' : 'template');

  const rawActiveCustomBg =
    bgMode === 'custom-image' && config.activeCustomBgId
      ? (config.customBackgrounds || []).find((b) => b.id === config.activeCustomBgId)
      : undefined;
  const activeCustomBg =
    rawActiveCustomBg && rawActiveCustomBg.visible !== false ? rawActiveCustomBg : undefined;

  const accent = config.accentColor || preset.defaultAccent;
  const hiddenSet = new Set(config.hiddenCourseLogoIds || []);

  const effectiveLogos =
    config.useCourseLogos !== false
      ? (courseLogos || []).filter((l) => l.visible !== false && !hiddenSet.has(l.id))
      : (config.logos || []).filter((l) => l.visible !== false);

  const framePadding = config.framePaddingPx ?? 16;
  const showFrame = config.showFrame ?? true;
  const showWatermark = config.showWatermark ?? bgMode !== 'custom-image';
  const contentScale = (config.contentScale ?? 100) / 100;

  const orgResolved = resolveCertificateText(config.orgText ?? '{{org}}', vars);
  const titleResolved = resolveCertificateText(config.titleText || '', vars);
  const subtitleResolved = resolveCertificateText(config.subtitleText || '', vars);
  const namePrefixResolved = resolveCertificateText(config.namePrefixText || '', vars);
  const bodyResolved = resolveCertificateText(config.bodyText || '', vars);
  const footerResolved = resolveCertificateText(config.footerNoteText || '', vars);
  const issueDateResolved = resolveCertificateText(config.issueDateText || '', vars);
  const serialResolved = resolveCertificateText(config.serialFormat || '', vars);
  const showIssueDate = (config.showIssueDate ?? true) && Boolean(issueDateResolved);
  const showSerialCode = (config.showSerialCode ?? true) && Boolean(serialResolved);

  const dir = detectDirection(config.direction, `${titleResolved} ${bodyResolved}`);

  const canvasStyle: React.CSSProperties = {
    width: `${dim.width}px`,
    height: `${dim.height}px`,
    background:
      bgMode === 'transparent'
        ? 'transparent'
        : bgMode === 'solid'
          ? config.canvasBgColor || '#ffffff'
          : bgMode === 'custom-image'
            ? config.canvasBgColor || '#ffffff'
            : preset.bgGradient,
  };

  const overlayAlpha = Math.min(0.95, Math.max(0, (config.bgOverlayOpacity ?? 15) / 100));
  const bgScale = (config.bgScalePercent ?? 100) / 100;
  const bgFitClass =
    config.bgFit === 'contain'
      ? 'object-contain'
      : config.bgFit === 'fill'
        ? 'object-fill'
        : 'object-cover';

  const visibleSignatures = (config.signatures || [])
    .filter((s) => s.visible !== false)
    .slice(0, 3);

  const alignToCss = (align: 'center' | 'right' | 'left'): 'center' | 'right' | 'left' => align;

  return (
    <div
      dir={dir}
      style={canvasStyle}
      className={`relative overflow-hidden select-none text-slate-900 ${
        interactive && bgMode === 'transparent'
          ? 'bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px]'
          : ''
      } ${className}`}
    >
      {/* Custom Background Template Layer */}
      {activeCustomBg && (
        <>
          <img
            src={activeCustomBg.imageUrl}
            alt={activeCustomBg.name}
            style={{
              transform: `translate(${config.bgOffsetX ?? 0}%, ${config.bgOffsetY ?? 0}%) scale(${bgScale})`,
              transformOrigin: 'center center',
            }}
            className={`pointer-events-none absolute inset-0 h-full w-full ${bgFitClass}`}
          />
          {overlayAlpha > 0 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: `rgba(255, 255, 255, ${overlayAlpha})` }}
            />
          )}
        </>
      )}

      {/* Decorative Vector Frame Layer */}
      {showFrame && bgMode !== 'custom-image' && (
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
                className="pointer-events-none absolute border-2"
                style={{
                  inset: `${framePadding}px`,
                  borderColor: `${accent}35`,
                }}
              />
            </>
          ) : preset.borderStyle === 'minimal-clean' ? (
            <>
              <div
                className="pointer-events-none absolute border"
                style={{
                  inset: `${framePadding}px`,
                  borderColor: `${accent}45`,
                }}
              />
              <div
                className="pointer-events-none absolute border-[3px]"
                style={{
                  inset: `${framePadding + 8}px`,
                  borderColor: accent,
                }}
              />
            </>
          ) : (
            <>
              <div
                className="pointer-events-none absolute border-[4px]"
                style={{
                  inset: `${framePadding}px`,
                  borderColor: accent,
                }}
              />
              <div
                className="pointer-events-none absolute border"
                style={{
                  inset: `${framePadding + 8}px`,
                  borderColor: `${accent}88`,
                }}
              />
              <CornerOrnament color={accent} insetPx={framePadding + 6} position="tl" />
              <CornerOrnament color={accent} insetPx={framePadding + 6} position="tr" />
              <CornerOrnament color={accent} insetPx={framePadding + 6} position="bl" />
              <CornerOrnament color={accent} insetPx={framePadding + 6} position="br" />
            </>
          )}
        </>
      )}

      {/* Faint Certificate Watermark (independent toggle) */}
      {showWatermark && bgMode !== 'transparent' && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04]"
          style={{ color: accent }}
        >
          <Award className="h-[340px] w-[340px]" />
        </div>
      )}

      {/* Optional Frame even over Custom Image if user keeps showFrame enabled & custom-image chosen */}
      {showFrame && bgMode === 'custom-image' && (
        <div
          className="pointer-events-none absolute border-2"
          style={{
            inset: `${framePadding}px`,
            borderColor: `${accent}66`,
          }}
        />
      )}

      {/* Center Snap Guide during Interactive Drag */}
      {interactive && showCenterGuide && (
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-teal-500/80 z-30" />
      )}

      {/* Content Layer Stage (Supports Global Content Scale) */}
      <div
        className="absolute inset-0"
        style={
          contentScale !== 1
            ? { transform: `scale(${contentScale})`, transformOrigin: 'center center' }
            : undefined
        }
      >
        {/* 1. Individual Freely Movable Logos */}
        {layouts.logos.visible !== false &&
          effectiveLogos.slice(0, 5).map((logo, idx, arr) => {
            const logoKey = `logo:${logo.id}`;
            const logoPos = getEffectiveLogoPlacement(
              logo.id,
              idx,
              arr.length,
              config,
              layouts.logos
            );
            return (
              <LayerBox
                key={logo.id}
                layerKey={logoKey}
                placement={{
                  visible: true,
                  x: logoPos.x,
                  y: logoPos.y,
                  width: 0,
                }}
                interactive={interactive}
                selected={selectedLayer === logoKey}
                showSelectionGuides={showSelectionGuides}
                onPointerDown={onLayerPointerDown}
                onDoubleClick={onLayerDoubleClick}
              >
                <img
                  src={logo.url}
                  alt={logo.alt || `Logo ${idx + 1}`}
                  style={{ height: `${logoPos.heightPx}px` }}
                  className="w-auto max-w-[260px] object-contain pointer-events-none"
                />
              </LayerBox>
            );
          })}

        {/* 2. Organization Name */}
        {orgResolved && (
          <LayerBox
            layerKey="org"
            placement={layouts.org}
            interactive={interactive}
            selected={selectedLayer === 'org'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <p
              style={{
                fontFamily: resolveFontFamily(layouts.org.font),
                fontSize: `${layouts.org.sizePx}px`,
                color: layouts.org.color,
                fontWeight: layouts.org.bold ? 700 : 400,
                fontStyle: layouts.org.italic ? 'italic' : 'normal',
                textAlign: alignToCss(layouts.org.align),
                lineHeight: layouts.org.lineHeight,
              }}
              className="tracking-wider uppercase whitespace-pre-wrap px-2 py-0.5"
            >
              {orgResolved}
            </p>
          </LayerBox>
        )}

        {/* 3. Main Title */}
        {titleResolved && (
          <LayerBox
            layerKey="title"
            placement={layouts.title}
            interactive={interactive}
            selected={selectedLayer === 'title'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <div style={{ textAlign: alignToCss(layouts.title.align) }} className="px-2 py-0.5">
              <h1
                style={{
                  fontFamily: resolveFontFamily(layouts.title.font),
                  fontSize: `${layouts.title.sizePx}px`,
                  color: layouts.title.color,
                  fontWeight: layouts.title.bold ? 800 : 500,
                  fontStyle: layouts.title.italic ? 'italic' : 'normal',
                  lineHeight: layouts.title.lineHeight,
                }}
                className="tracking-tight whitespace-pre-wrap"
              >
                {titleResolved}
              </h1>
              {config.showTitleUnderline !== false && (
                <div
                  className={`mt-2 h-1 w-32 rounded-full ${
                    layouts.title.align === 'right'
                      ? 'ms-auto'
                      : layouts.title.align === 'left'
                        ? 'me-auto'
                        : 'mx-auto'
                  }`}
                  style={{ backgroundColor: accent }}
                />
              )}
            </div>
          </LayerBox>
        )}

        {/* 4. Subtitle */}
        {subtitleResolved && (
          <LayerBox
            layerKey="subtitle"
            placement={layouts.subtitle}
            interactive={interactive}
            selected={selectedLayer === 'subtitle'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <p
              style={{
                fontFamily: resolveFontFamily(layouts.subtitle.font),
                fontSize: `${layouts.subtitle.sizePx}px`,
                color: layouts.subtitle.color,
                fontWeight: layouts.subtitle.bold ? 700 : 600,
                fontStyle: layouts.subtitle.italic ? 'italic' : 'normal',
                textAlign: alignToCss(layouts.subtitle.align),
                lineHeight: layouts.subtitle.lineHeight,
              }}
              className="tracking-wide opacity-90 whitespace-pre-wrap px-2 py-0.5"
            >
              {subtitleResolved}
            </p>
          </LayerBox>
        )}

        {/* 5. Recipient Passport Name */}
        <LayerBox
          layerKey="name"
          placement={layouts.name}
          interactive={interactive}
          selected={selectedLayer === 'name'}
          showSelectionGuides={showSelectionGuides}
          onPointerDown={onLayerPointerDown}
          onDoubleClick={onLayerDoubleClick}
        >
          <div style={{ textAlign: alignToCss(layouts.name.align) }} className="px-2 py-0.5">
            <div
              style={{
                fontFamily: resolveFontFamily(layouts.name.font),
                fontSize: `${layouts.name.sizePx}px`,
                color: layouts.name.color,
                fontWeight: layouts.name.bold ? 800 : 500,
                fontStyle: layouts.name.italic ? 'italic' : 'normal',
                lineHeight: layouts.name.lineHeight,
                borderColor: `${accent}45`,
              }}
              className={`${
                config.showNameUnderline !== false ? 'border-b-2 pb-1.5 px-6 inline-block' : 'inline-block'
              }`}
            >
              {namePrefixResolved ? `${namePrefixResolved} ` : ''}
              {vars.name}
            </div>
          </div>
        </LayerBox>

        {/* 6. Body Paragraph */}
        {bodyResolved && (
          <LayerBox
            layerKey="body"
            placement={layouts.body}
            interactive={interactive}
            selected={selectedLayer === 'body'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <p
              style={{
                fontFamily: resolveFontFamily(layouts.body.font),
                fontSize: `${layouts.body.sizePx}px`,
                color: layouts.body.color,
                fontWeight: layouts.body.bold ? 700 : 400,
                fontStyle: layouts.body.italic ? 'italic' : 'normal',
                textAlign: alignToCss(layouts.body.align),
                lineHeight: layouts.body.lineHeight,
              }}
              className="whitespace-pre-wrap px-2 py-0.5"
            >
              {bodyResolved}
            </p>
          </LayerBox>
        )}

        {/* 7. Footer Note */}
        {footerResolved && (
          <LayerBox
            layerKey="footer"
            placement={layouts.footer}
            interactive={interactive}
            selected={selectedLayer === 'footer'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <p
              style={{
                fontFamily: resolveFontFamily(layouts.footer.font),
                fontSize: `${layouts.footer.sizePx}px`,
                color: layouts.footer.color,
                fontWeight: layouts.footer.bold ? 700 : 500,
                fontStyle: layouts.footer.italic ? 'italic' : 'normal',
                textAlign: alignToCss(layouts.footer.align),
                lineHeight: layouts.footer.lineHeight,
              }}
              className="opacity-80 whitespace-pre-wrap px-2 py-0.5"
            >
              {footerResolved}
            </p>
          </LayerBox>
        )}

        {/* 8. Electronic Signatures */}
        {visibleSignatures.length > 0 && (
          <LayerBox
            layerKey="signatures"
            placement={layouts.signatures}
            interactive={interactive}
            selected={selectedLayer === 'signatures'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <div className="flex items-end justify-around gap-4 px-2 py-1">
              {visibleSignatures.map((sig) => (
                <div key={sig.id} className="flex flex-col items-center text-center min-w-[125px]">
                  <div className="h-14 flex items-end justify-center mb-1">
                    {sig.imageUrl && (
                      <img
                        src={sig.imageUrl}
                        alt={sig.name || 'Signature'}
                        style={{ height: `${sig.heightPx || 52}px` }}
                        className="w-auto max-w-[160px] object-contain pointer-events-none"
                      />
                    )}
                  </div>
                  <div
                    className="w-36 border-t pt-1.5"
                    style={{ borderColor: `${accent}88` }}
                  >
                    {sig.name && (
                      <p
                        style={{ fontFamily: resolveFontFamily(layouts.body.font) }}
                        className="text-xs font-bold text-slate-900"
                      >
                        {sig.name}
                      </p>
                    )}
                    {sig.title && (
                      <p
                        style={{ fontFamily: resolveFontFamily(layouts.body.font) }}
                        className="text-[11px] font-medium text-slate-600"
                      >
                        {sig.title}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </LayerBox>
        )}

        {/* 9. Official Seal */}
        {(config.showSeal ?? true) && (
          <LayerBox
            layerKey="seal"
            placement={layouts.seal}
            interactive={interactive}
            selected={selectedLayer === 'seal'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <div className="flex justify-center py-1">
              {config.sealImageUrl ? (
                <img
                  src={config.sealImageUrl}
                  alt="Official Seal"
                  className="h-20 w-20 object-contain pointer-events-none"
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
              )}
            </div>
          </LayerBox>
        )}

        {/* 10. Issue Date & Serial */}
        {(showIssueDate || showSerialCode) && (
          <LayerBox
            layerKey="serial"
            placement={layouts.serial}
            interactive={interactive}
            selected={selectedLayer === 'serial'}
            showSelectionGuides={showSelectionGuides}
            onPointerDown={onLayerPointerDown}
            onDoubleClick={onLayerDoubleClick}
          >
            <div
              style={{
                fontFamily: resolveFontFamily(layouts.serial.font),
                fontSize: `${layouts.serial.sizePx}px`,
                color: layouts.serial.color,
                fontWeight: layouts.serial.bold ? 700 : 600,
                fontStyle: layouts.serial.italic ? 'italic' : 'normal',
                textAlign: alignToCss(layouts.serial.align),
                lineHeight: layouts.serial.lineHeight,
              }}
              className="tabular-nums space-y-0.5 px-2 py-0.5"
              dir="ltr"
            >
              {showIssueDate && <p className="whitespace-pre-wrap">{issueDateResolved}</p>}
              {showSerialCode && (
                <p className="font-mono opacity-85 whitespace-pre-wrap">{serialResolved}</p>
              )}
            </div>
          </LayerBox>
        )}

        {/* 11. Extra Custom Text Blocks */}
        {(config.customTexts || []).map((item) => {
          const resolved = resolveCertificateText(item.text, vars);
          if (!resolved.trim()) return null;
          const layerKey = `custom:${item.id}`;
          return (
            <LayerBox
              key={item.id}
              layerKey={layerKey}
              placement={{
                visible: item.visible ?? true,
                x: item.x ?? 50,
                y: item.y ?? 70,
                width: item.width ?? 76,
              }}
              interactive={interactive}
              selected={selectedLayer === layerKey}
              showSelectionGuides={showSelectionGuides}
              onPointerDown={onLayerPointerDown}
              onDoubleClick={onLayerDoubleClick}
            >
              <p
                style={{
                  fontFamily: resolveFontFamily(item.font || layouts.body.font),
                  fontSize: `${item.sizePx ?? layouts.body.sizePx}px`,
                  color: item.color || layouts.body.color,
                  fontWeight: item.bold ? 700 : 400,
                  fontStyle: item.italic ? 'italic' : 'normal',
                  textAlign: alignToCss(item.align || layouts.body.align),
                  lineHeight: item.lineHeight ?? 1.65,
                }}
                className="whitespace-pre-wrap px-2 py-0.5"
              >
                {resolved}
              </p>
            </LayerBox>
          );
        })}
      </div>
    </div>
  );
}
