'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/types';

interface SessionInfo {
  authenticated: boolean;
  setupRequired: boolean;
  envPasswordManaged: boolean;
  adminName: string;
  organizationNameKu: string;
  organizationNameEn: string;
}

const LANG_STORAGE_KEY = 'ta_lang_v1';

export default function AdminLoginForm() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('ku');
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<SessionInfo | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminName, setAdminName] = useState('بەڕێوەبەر');
  const [orgKu, setOrgKu] = useState('سیستەمی تۆمارکردنی ئامادەبووانی خول');
  const [orgEn, setOrgEn] = useState('Training Attendance System');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const dict = t(lang);
  const isRtl = lang === 'ku';

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(LANG_STORAGE_KEY);
        if (saved === 'ku' || saved === 'en') setLang(saved);
      } catch {
        // ignore
      }
    });

    async function checkSession() {
      try {
        const res = await fetch('/api/admin/session', { cache: 'no-store' });
        if (!res.ok) return;
        const json = (await res.json()) as SessionInfo;
        if (!active) return;
        if (json.authenticated) {
          router.replace('/admin');
          return;
        }
        setInfo(json);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }

    void checkSession();
    return () => {
      active = false;
    };
  }, [router]);

  const toggleLang = () => {
    const next: Lang = lang === 'ku' ? 'en' : 'ku';
    setLang(next);
    if (next === 'en' && adminName === 'بەڕێوەبەر') {
      setAdminName('Administrator');
    } else if (next === 'ku' && adminName === 'Administrator') {
      setAdminName('بەڕێوەبەر');
    }
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const isSetup = Boolean(info?.setupRequired);
    if (isSetup && password !== confirmPassword) {
      setErrorMsg(
        lang === 'ku' ? 'وشە نهێنییەکان وەک یەک نین.' : 'Passwords do not match.'
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSetup
            ? {
              action: 'setup',
              username: username.trim() || adminName,
              adminName: adminName.trim(),
              organizationNameKu: orgKu.trim(),
              organizationNameEn: orgEn.trim(),
              password,
            }
            : {
              action: 'login',
              username: username.trim(),
              password,
            }
        ),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(
          lang === 'ku'
            ? 'ناوی بەکارهێنەر یان وشەی نهێنی هەڵەیە.'
            : json.error || 'Invalid username or password.'
        );
        return;
      }

      router.replace('/admin');
      router.refresh();
    } catch {
      setErrorMsg(lang === 'ku' ? 'هەڵەیەک لە پەیوەندیدا ڕوویدا.' : 'Network error.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="min-h-screen bg-slate-950 flex items-center justify-center p-4"
      >
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 shadow-lg">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm font-semibold text-slate-800">{dict.loading}</span>
        </div>
      </div>
    );
  }

  const isSetup = Boolean(info?.setupRequired);
  const orgTitle =
    lang === 'ku'
      ? info?.organizationNameKu || dict.brandTitle
      : info?.organizationNameEn || dict.brandTitle;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-teal-950 flex flex-col items-center justify-center p-4"
    >
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between text-white">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-teal-200 hover:bg-white/20 transition"
          >
            <QrCode className="h-4 w-4" />
            <span>{dict.employeePortal}</span>
          </Link>

          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{dict.switchLang}</span>
          </button>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white p-7 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-md">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-teal-700">{orgTitle}</p>
              <h1 className="text-lg font-bold text-slate-900 mt-0.5">
                {isSetup ? dict.adminSetupTitle : dict.adminLoginTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSetup ? dict.adminSetupDesc : dict.adminLoginDesc}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSetup && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.orgNameLabel} ({lang === 'ku' ? 'کوردی' : 'Kurdish'})
                  </label>
                  <input
                    type="text"
                    required
                    value={orgKu}
                    onChange={(e) => setOrgKu(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.orgNameLabel} (English)
                  </label>
                  <input
                    type="text"
                    value={orgEn}
                    onChange={(e) => setOrgEn(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {dict.adminNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'ku' ? 'ناوی بەکارهێنەر (Username)' : 'Username'}
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl border border-slate-300 ps-10 pe-4 py-2.5 text-sm text-start focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {dict.passwordLabel}
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  minLength={isSetup ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 ps-10 pe-10 py-2.5 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-3 end-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {dict.confirmPasswordLabel}
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 py-3 text-sm font-bold text-white shadow-md hover:from-teal-700 hover:to-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`} />
              )}
              <span>{busy ? dict.loading : isSetup ? dict.setupBtn : dict.loginBtn}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

