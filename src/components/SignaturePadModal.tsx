'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, X } from 'lucide-react';
import type { Lang } from '@/lib/types';

export function SignaturePadModal({
  lang,
  initialName,
  initialTitle,
  onSave,
  onClose,
}: {
  lang: Lang;
  initialName: string;
  initialTitle: string;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [inkColor, setInkColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getCoords(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCoords(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    onSave(canvas.toDataURL('image/png'));
  };

  return (
    <div className="print:hidden fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <PenTool className="h-4 w-4 text-teal-600" />
              <span>
                {lang === 'ku' ? 'کێشانی ئیمزای ئەلکترۆنی' : 'Draw Electronic Signature'}
              </span>
            </h3>
            {(initialName || initialTitle) && (
              <p className="text-xs text-slate-500 mt-0.5">
                {[initialName, initialTitle].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Pen Options */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-600">
              {lang === 'ku' ? 'ڕەنگی قەڵەم:' : 'Ink:'}
            </span>
            {[
              { color: '#0f172a', label: 'Black' },
              { color: '#1e3a8a', label: 'Navy' },
              { color: '#0f766e', label: 'Teal' },
            ].map((c) => (
              <button
                key={c.color}
                type="button"
                onClick={() => setInkColor(c.color)}
                style={{ backgroundColor: c.color }}
                title={c.label}
                className={`h-6 w-6 rounded-full border-2 cursor-pointer transition ${
                  inkColor === c.color ? 'border-amber-400 scale-110' : 'border-white shadow-xs'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600">
              {lang === 'ku' ? 'ئەستووری:' : 'Width:'}
            </span>
            {[2, 3, 5].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setStrokeWidth(w)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                  strokeWidth === w
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {w === 2 ? (lang === 'ku' ? 'باریک' : 'Thin') : w === 3 ? (lang === 'ku' ? 'مامناوەند' : 'Med') : lang === 'ku' ? 'ئەستوور' : 'Bold'}
              </button>
            ))}
          </div>
        </div>

        {/* Drawing Pad Canvas */}
        <div className="relative rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={640}
            height={260}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-52 touch-none cursor-crosshair bg-transparent"
          />
          {!hasStroke && (
            <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
              {lang === 'ku'
                ? 'لێرەدا بە ماوس یان پەنجە ئیمزاکەت بکێشە...'
                : 'Draw your signature here with mouse or touch...'}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>{lang === 'ku' ? 'سڕینەوەی تەختە' : 'Clear'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              {lang === 'ku' ? 'پاشگەزبوونەوە' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={!hasStroke}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{lang === 'ku' ? 'جێگیرکردنی ئیمزا' : 'Use Signature'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

