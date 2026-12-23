'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  MessageCircle,
  Paperclip,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Share2,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { resolveDepartmentDisplay } from '@/lib/i18n';
import { toWhatsAppPhone } from '@/lib/kurdish-helpers';
import type { MatrixEmployeeRow } from '@/lib/report-export';
import type {
  CourseRecord,
  CourseSessionAdmin,
  DepartmentItem,
  Lang,
  SharedFileItem,
  WhatsappCloudConfigStatus,
  WhatsappDispatchLogItem,
} from '@/lib/types';

type PayloadType = 'certificate' | 'file' | 'link' | 'text';
type DispatchChannelMode = 'whatsapp_web' | 'cloud_api';
type EligibilityFilter = 'all' | 'completed';
type StatusFilter = 'all' | 'unsent' | 'sent';
type FileSourceMode = 'upload' | 'external';
type CloudSendMode = 'text_or_media' | 'template';

interface AdminWhatsappPanelProps {
  lang: Lang;
  orgDisplay: string;
  publicBaseUrl: string;
  localOriginUrl?: string;
  isLocalEnvironment: boolean;
  course: CourseRecord;
  sessions: CourseSessionAdmin[];
  matrixRows: MatrixEmployeeRow[];
  departments: string[];
  departmentItems?: DepartmentItem[];
  showToast: (text: string) => void;
}

function defaultMessageFor(payloadType: PayloadType, lang: Lang): string {
  if (payloadType === 'certificate') {
    return lang === 'en'
      ? 'Dear {{name}},\nCongratulations on completing "{{course}}" ({{days}} days).\nView, print, or save your digital certificate:\n{{cert_link}}'
      : 'سڵاو بەڕێز {{name}}،\nبەبۆنەی بەشداریکردنی سەرکەوتووت لە خولی «{{course}}» (ماوە: {{days}} ڕۆژ)، فەرموو لینکی بڕوانامەکەت (دەتوانیت ڕاستەوخۆ چاپی بکەیت یان وەک PDF بیپارێزیت):\n{{cert_link}}';
  }
  if (payloadType === 'file') {
    return lang === 'en'
      ? 'Dear {{name}},\nPlease find the shared file for "{{course}}":\n{{file_link}}'
      : 'سڵاو بەڕێز {{name}}،\nفەرموو ئەم فایلەی تایبەت بە خولی «{{course}}»:\n{{file_link}}';
  }
  if (payloadType === 'link') {
    return lang === 'en'
      ? 'Dear {{name}},\nHere is your link for "{{course}}":\n{{custom_link}}'
      : 'سڵاو بەڕێز {{name}}،\nفەرموو ئەم لینکەی تایبەت بە خولی «{{course}}»:\n{{custom_link}}';
  }
  return lang === 'en'
    ? 'Dear {{name}},\nImportant update regarding "{{course}}":\n'
    : 'سڵاو بەڕێز {{name}}،\nئاگادارییەکی تایبەت بە خولی «{{course}}»:\n';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderMessageTemplate(
  template: string,
  vars: {
    name: string;
    course: string;
    department: string;
    days: string;
    certLink: string;
    fileLink: string;
    customLink: string;
  }
): string {
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*course\s*\}\}/gi, vars.course)
    .replace(/\{\{\s*department\s*\}\}/gi, vars.department)
    .replace(/\{\{\s*days\s*\}\}/gi, vars.days)
    .replace(/\{\{\s*cert_link\s*\}\}/gi, vars.certLink)
    .replace(/\{\{\s*file_link\s*\}\}/gi, vars.fileLink)
    .replace(/\{\{\s*custom_link\s*\}\}/gi, vars.customLink);
}

export default function AdminWhatsappPanel({
  lang,
  orgDisplay,
  publicBaseUrl,
  localOriginUrl = '',
  isLocalEnvironment,
  course,
  sessions,
  matrixRows,
  departments,
  departmentItems,
  showToast,
}: AdminWhatsappPanelProps) {
  const isKu = lang === 'ku';

  // Base URL used inside messages sent to participants' phones
  const [customBaseUrl, setCustomBaseUrl] = useState<string | null>(null);

  // Dispatch mode & payload
  const [channelMode, setChannelMode] = useState<DispatchChannelMode>('whatsapp_web');
  const [payloadType, setPayloadType] = useState<PayloadType>('certificate');
  const [customMessage, setCustomMessage] = useState<string | null>(null);

  const messageTemplate = useMemo(
    () => customMessage ?? defaultMessageFor(payloadType, lang),
    [customMessage, lang, payloadType]
  );

  // Backend state: tokens, shared files, Cloud config, dispatch logs
  const [loadingInit, setLoadingInit] = useState(true);
  const [certTokens, setCertTokens] = useState<Record<string, string>>({});
  const [sharedFiles, setSharedFiles] = useState<SharedFileItem[]>([]);
  const [fileSourceMode, setFileSourceMode] = useState<FileSourceMode>('upload');
  const [selectedFileId, setSelectedFileId] = useState('');
  const [externalFileUrl, setExternalFileUrl] = useState('');
  const [customGlobalLink, setCustomGlobalLink] = useState('');
  const [personalLinks, setPersonalLinks] = useState<Record<string, string>>({});
  const [uploadingFile, setUploadingFile] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState('');

  const [cloudConfig, setCloudConfig] = useState<WhatsappCloudConfigStatus>({
    configured: false,
    envManaged: false,
    phoneNumberId: '',
    tokenMask: '',
    defaultTemplateName: '',
  });
  const [logs, setLogs] = useState<WhatsappDispatchLogItem[]>([]);

  // Cloud API settings drawer & batch options
  const [showCloudSettings, setShowCloudSettings] = useState(false);
  const [phoneNumberIdDraft, setPhoneNumberIdDraft] = useState('');
  const [accessTokenDraft, setAccessTokenDraft] = useState('');
  const [defaultTemplateDraft, setDefaultTemplateDraft] = useState('');
  const [savingCloudConfig, setSavingCloudConfig] = useState(false);

  const [cloudSendMode, setCloudSendMode] = useState<CloudSendMode>('text_or_media');
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [templateLangInput, setTemplateLangInput] = useState('en_US');
  const [templateParamCount, setTemplateParamCount] = useState<number>(0);
  const [sendingBatch, setSendingBatch] = useState(false);
  const [batchSummary, setBatchSummary] = useState<{
    total: number;
    sent: number;
    failed: number;
  } | null>(null);

  // Filters & selection
  const [searchQuery, setSearchQuery] = useState('');
  const [eligibilityFilter, setEligibilityFilter] =
    useState<EligibilityFilter>('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState('');
  const [copiedLinkId, setCopiedLinkId] = useState('');

  const totalSessions = Math.max(sessions.length, 1);
  const courseTitle = useMemo(
    () => (lang === 'en' ? course.title_en?.trim() || course.title_ku : course.title_ku),
    [course.title_en, course.title_ku, lang]
  );

  // Clean base URL fallback from props until edited
  const baseUrlInput = useMemo(
    () => customBaseUrl ?? publicBaseUrl.trim().replace(/\/+$/, ''),
    [customBaseUrl, publicBaseUrl]
  );

  const cleanBaseUrl = useMemo(
    () => baseUrlInput.trim().replace(/\/+$/, '') || publicBaseUrl.trim().replace(/\/+$/, ''),
    [baseUrlInput, publicBaseUrl]
  );

  const pointsToLocal = useMemo(
    () =>
      !cleanBaseUrl ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(cleanBaseUrl),
    [cleanBaseUrl]
  );

  const isTestingRemoteFromLocal = isLocalEnvironment && !pointsToLocal;
  const cleanLocalOrigin = localOriginUrl.trim().replace(/\/+$/, '');
  const cleanRemoteDefault = publicBaseUrl.trim().replace(/\/+$/, '');
  const hasSeparateLocalAndRemote =
    Boolean(cleanLocalOrigin) &&
    Boolean(cleanRemoteDefault) &&
    cleanLocalOrigin !== cleanRemoteDefault;

  // Load cert tokens, shared files, Cloud API config & logs
  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      try {
        const [tokensRes, filesRes, waRes] = await Promise.all([
          fetch(`/api/admin/certificates/tokens?courseId=${encodeURIComponent(course.id)}`, {
            cache: 'no-store',
          }),
          fetch('/api/admin/files', { cache: 'no-store' }),
          fetch(`/api/admin/whatsapp?courseId=${encodeURIComponent(course.id)}`, {
            cache: 'no-store',
          }),
        ]);
        if (cancelled) return;

        if (tokensRes.ok) {
          const tj = (await tokensRes.json()) as { tokens?: Record<string, string> };
          if (!cancelled && tj.tokens) setCertTokens(tj.tokens);
        }
        if (filesRes.ok) {
          const fj = (await filesRes.json()) as { files?: SharedFileItem[] };
          if (!cancelled && Array.isArray(fj.files)) {
            setSharedFiles(fj.files);
            if (fj.files.length > 0) {
              setSelectedFileId((prev) => prev || fj.files![0].id);
            }
          }
        }
        if (waRes.ok) {
          const wj = (await waRes.json()) as {
            config?: WhatsappCloudConfigStatus;
            logs?: WhatsappDispatchLogItem[];
          };
          if (!cancelled && wj.config) {
            setCloudConfig(wj.config);
            setPhoneNumberIdDraft(wj.config.phoneNumberId || '');
            setDefaultTemplateDraft(wj.config.defaultTemplateName || '');
            setTemplateNameInput((prev) => prev || wj.config!.defaultTemplateName || '');
            setShowCloudSettings(!wj.config.configured);
          }
          if (!cancelled && Array.isArray(wj.logs)) {
            setLogs(wj.logs);
          }
        }
      } catch (err) {
        console.error('Failed loading WhatsApp panel data:', err);
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    }

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [course.id]);

  // Select valid rows initially when course participants exist and selection is empty
  const validInitialIds = useMemo(
    () =>
      matrixRows
        .filter((row) => Boolean(toWhatsAppPhone(row.phone)))
        .map((row) => row.employeeId),
    [matrixRows]
  );

  // Latest dispatch status per employee for this course
  const latestLogByEmployee = useMemo(() => {
    const map = new Map<string, WhatsappDispatchLogItem>();
    for (const item of logs) {
      if (!map.has(item.employee_id)) {
        map.set(item.employee_id, item);
      }
    }
    return map;
  }, [logs]);

  const handlePayloadSwitch = (nextType: PayloadType) => {
    setPayloadType(nextType);
  };

  const resetTemplateText = () => {
    setCustomMessage(null);
  };

  const insertTokenIntoMessage = (tokenText: string) => {
    const base = customMessage ?? defaultMessageFor(payloadType, lang);
    const needsSpace = Boolean(base) && !/[\s\n]$/.test(base);
    setCustomMessage(base + (needsSpace ? ' ' : '') + tokenText);
  };

  // Filtered participants list
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matrixRows.filter((row) => {
      if (eligibilityFilter === 'completed' && row.attendedCount < totalSessions) {
        return false;
      }
      if (departmentFilter !== 'all' && row.department !== departmentFilter) {
        return false;
      }
      const latestLog = latestLogByEmployee.get(row.employeeId);
      const isAlreadySent =
        latestLog?.status === 'sent' || latestLog?.status === 'opened';
      if (statusFilter === 'unsent' && isAlreadySent) return false;
      if (statusFilter === 'sent' && !isAlreadySent) return false;

      if (q) {
        const deptDisp = resolveDepartmentDisplay(row.department, lang, departmentItems);
        const hay = `${row.fullName} ${row.phone} ${row.department} ${deptDisp} ${
          row.employeeCode || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    departmentFilter,
    departmentItems,
    eligibilityFilter,
    lang,
    latestLogByEmployee,
    matrixRows,
    searchQuery,
    statusFilter,
    totalSessions,
  ]);

  // Helper URLs for an employee
  const buildCertLink = (employeeId: string): string => {
    const token = certTokens[employeeId];
    if (!token) return '';
    return cleanBaseUrl
      ? `${cleanBaseUrl}/cert/${encodeURIComponent(token)}`
      : `/cert/${encodeURIComponent(token)}`;
  };

  const activeFileLink = useMemo(() => {
    if (fileSourceMode === 'external') {
      return externalFileUrl.trim();
    }
    if (!selectedFileId) return '';
    return cleanBaseUrl
      ? `${cleanBaseUrl}/api/files/${encodeURIComponent(selectedFileId)}`
      : `/api/files/${encodeURIComponent(selectedFileId)}`;
  }, [cleanBaseUrl, externalFileUrl, fileSourceMode, selectedFileId]);

  const activeSharedFile = useMemo(
    () => sharedFiles.find((f) => f.id === selectedFileId) || null,
    [selectedFileId, sharedFiles]
  );

  const resolveLinkForRow = (employeeId: string): string => {
    if (payloadType === 'certificate') return buildCertLink(employeeId);
    if (payloadType === 'file') return activeFileLink;
    if (payloadType === 'link') {
      return (personalLinks[employeeId] || customGlobalLink).trim();
    }
    return '';
  };

  const buildMessageForRow = (row: MatrixEmployeeRow): string => {
    const deptDisplay = resolveDepartmentDisplay(row.department, lang, departmentItems);
    return renderMessageTemplate(messageTemplate, {
      name: row.fullName,
      course: courseTitle,
      department: deptDisplay,
      days: String(totalSessions),
      certLink: buildCertLink(row.employeeId),
      fileLink: activeFileLink,
      customLink: (personalLinks[row.employeeId] || customGlobalLink).trim(),
    });
  };

  // Selection actions
  const selectAllFiltered = () => {
    const next = new Set(selectedIds);
    for (const r of filteredRows) {
      if (toWhatsAppPhone(r.phone)) {
        next.add(r.employeeId);
      }
    }
    setSelectedIds(next);
  };

  const selectAllUnsentFiltered = () => {
    const next = new Set<string>();
    for (const r of filteredRows) {
      const latest = latestLogByEmployee.get(r.employeeId);
      const isDone = latest?.status === 'sent' || latest?.status === 'opened';
      if (!isDone && toWhatsAppPhone(r.phone)) {
        next.add(r.employeeId);
      }
    }
    setSelectedIds(next);
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const toggleRow = (employeeId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(employeeId)) next.delete(employeeId);
      else next.add(employeeId);
      return next;
    });
  };

  const selectedValidRows = useMemo(
    () =>
      filteredRows.filter(
        (r) => selectedIds.has(r.employeeId) && Boolean(toWhatsAppPhone(r.phone))
      ),
    [filteredRows, selectedIds]
  );

  const nextUnsentInQueue = useMemo(() => {
    const pool =
      selectedValidRows.length > 0
        ? selectedValidRows
        : filteredRows.filter((r) => Boolean(toWhatsAppPhone(r.phone)));
    return pool.find((r) => {
      const latest = latestLogByEmployee.get(r.employeeId);
      return !(latest?.status === 'sent' || latest?.status === 'opened');
    });
  }, [filteredRows, latestLogByEmployee, selectedValidRows]);

  const remainingQueueCount = useMemo(() => {
    const pool =
      selectedValidRows.length > 0
        ? selectedValidRows
        : filteredRows.filter((r) => Boolean(toWhatsAppPhone(r.phone)));
    return pool.filter((r) => {
      const latest = latestLogByEmployee.get(r.employeeId);
      return !(latest?.status === 'sent' || latest?.status === 'opened');
    }).length;
  }, [filteredRows, latestLogByEmployee, selectedValidRows]);

  // File upload & delete
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      showToast(
        isKu
          ? 'قەبارەی فایل دەبێت لە 3 مێگابایت کەمتر بێت (بۆ فایلی گەورەتر لینکی دەرەکی دابنێ).'
          : 'File must be under 3 MB (use External URL for larger files).'
      );
      return;
    }

    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/files', { method: 'POST', body: fd });
      const json = (await res.json()) as { file?: SharedFileItem; error?: string };
      if (!res.ok || !json.file) {
        throw new Error(json.error || 'Upload failed');
      }
      setSharedFiles((prev) => [json.file!, ...prev]);
      setSelectedFileId(json.file.id);
      setFileSourceMode('upload');
      showToast(
        isKu ? 'فایلەکە بە سەرکەوتوویی بارکرا.' : 'File uploaded successfully.'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isKu ? 'بارکردن سەرکەوتوو نەبوو' : 'Upload failed'
      );
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDeleteFile = async (id: string) => {
    setDeletingFileId(id);
    try {
      const res = await fetch(`/api/admin/files?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error || 'Delete failed');
      }
      setSharedFiles((prev) => {
        const next = prev.filter((f) => f.id !== id);
        if (selectedFileId === id) {
          setSelectedFileId(next[0]?.id || '');
        }
        return next;
      });
      showToast(isKu ? 'فایلەکە سڕایەوە.' : 'File deleted.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isKu ? 'سڕینەوە سەرکەوتوو نەبوو' : 'Delete failed'
      );
    } finally {
      setDeletingFileId('');
    }
  };

  // Log & open WhatsApp Web for one row
  const openWhatsappForRow = async (row: MatrixEmployeeRow) => {
    const waPhone = toWhatsAppPhone(row.phone);
    if (!waPhone) {
      showToast(
        isKu
          ? `ژمارەی تەلەفۆنی ${row.fullName} گونجاو نییە بۆ واتسەپ.`
          : `Invalid WhatsApp phone format for ${row.fullName}.`
      );
      return;
    }
    if (payloadType === 'file' && !activeFileLink) {
      showToast(
        isKu
          ? 'تکایە سەرەتا فایلێک باربکە یان لینکێک دابنێ.'
          : 'Please upload a file or paste a file URL first.'
      );
      return;
    }
    if (
      payloadType === 'link' &&
      !resolveLinkForRow(row.employeeId) &&
      !/https?:\/\//i.test(messageTemplate)
    ) {
      showToast(
        isKu
          ? `تکایە لینکێکی گشتی بنووسە یان لینکی تایبەت بۆ ${row.fullName} دابنێ.`
          : `Please enter a shared link or a custom link for ${row.fullName}.`
      );
      return;
    }

    const text = buildMessageForRow(row);
    const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');

    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'log_web',
          courseId: course.id,
          employeeId: row.employeeId,
          phone: waPhone,
          payloadType,
          status: 'opened',
        }),
      });
      const json = (await res.json()) as { log?: WhatsappDispatchLogItem };
      if (res.ok && json.log) {
        setLogs((prev) => [json.log!, ...prev]);
      }
    } catch (err) {
      console.error('Failed logging WhatsApp Web click:', err);
    }
  };

  const handleCopyMessage = async (row: MatrixEmployeeRow) => {
    const text = buildMessageForRow(row);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(row.employeeId);
      setTimeout(() => setCopiedId((curr) => (curr === row.employeeId ? '' : curr)), 2000);
    } catch {
      showToast(isKu ? 'کۆپیکردن سەرکەوتوو نەبوو' : 'Clipboard copy failed');
    }
  };

  const handleCopyLink = async (row: MatrixEmployeeRow) => {
    const link = resolveLinkForRow(row.employeeId);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLinkId(row.employeeId);
      setTimeout(
        () => setCopiedLinkId((curr) => (curr === row.employeeId ? '' : curr)),
        2000
      );
      showToast(
        isKu ? `لینکەکەی ${row.fullName} کۆپی کرا.` : `Copied link for ${row.fullName}.`
      );
    } catch {
      showToast(isKu ? 'کۆپیکردن سەرکەوتوو نەبوو' : 'Clipboard copy failed');
    }
  };

  const handleNativeShare = async (row: MatrixEmployeeRow) => {
    const text = buildMessageForRow(row);
    const url = resolveLinkForRow(row.employeeId) || undefined;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: courseTitle,
          text,
          url,
        });
        return;
      } catch {
        // User cancelled or fallback to copy
      }
    }
    await handleCopyMessage(row);
    showToast(
      isKu ? 'دەق و لینک کۆپی کران بۆ کلیپبۆرد.' : 'Message copied to clipboard.'
    );
  };

  // Cloud API configuration save
  const handleSaveCloudConfig = async (clearToken = false) => {
    setSavingCloudConfig(true);
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumberId: phoneNumberIdDraft.trim(),
          accessToken: clearToken ? '' : accessTokenDraft.trim(),
          defaultTemplateName: defaultTemplateDraft.trim(),
          clearToken,
        }),
      });
      const json = (await res.json()) as {
        config?: WhatsappCloudConfigStatus;
        error?: string;
      };
      if (!res.ok || !json.config) {
        throw new Error(json.error || 'Failed to save configuration');
      }
      setCloudConfig(json.config);
      setAccessTokenDraft('');
      if (json.config.defaultTemplateName && !templateNameInput) {
        setTemplateNameInput(json.config.defaultTemplateName);
      }
      showToast(
        isKu ? 'زانیارییەکانی WhatsApp API پاشەکەوت کران.' : 'WhatsApp Cloud API config saved.'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isKu ? 'هەڵە لە پاشەکەوتکردن' : 'Save failed'
      );
    } finally {
      setSavingCloudConfig(false);
    }
  };

  // Automated 1-Click Cloud API Batch Dispatch
  const handleCloudBatchSend = async () => {
    if (selectedValidRows.length === 0) {
      showToast(
        isKu
          ? 'تکایە لانیکەم یەک بەشداربوو بە ژمارەی گونجاوەوە هەڵبژێرە.'
          : 'Please select at least one recipient with a valid phone number.'
      );
      return;
    }
    if (
      payloadType === 'file' &&
      fileSourceMode === 'upload' &&
      !selectedFileId
    ) {
      showToast(
        isKu ? 'تکایە فایلێک هەڵبژێرە یان باربکە.' : 'Please select or upload a file.'
      );
      return;
    }
    if (
      payloadType === 'file' &&
      fileSourceMode === 'external' &&
      !externalFileUrl.trim()
    ) {
      showToast(
        isKu ? 'تکایە لینکی فایلی دەرەکی بنووسە.' : 'Please enter an external file URL.'
      );
      return;
    }
    if (
      payloadType === 'link' &&
      !customGlobalLink.trim() &&
      !/https?:\/\//i.test(messageTemplate) &&
      !selectedValidRows.every((r) => Boolean(personalLinks[r.employeeId]?.trim()))
    ) {
      showToast(
        isKu
          ? 'تکایە لینکی گشتی بنووسە یان بۆ هەر بەشداربوویەکی دیاریکراو لینکی تایبەتی دابنێ.'
          : 'Please enter a shared link or assign a personal link for every selected participant.'
      );
      return;
    }
    if (cloudSendMode === 'template' && !templateNameInput.trim()) {
      showToast(
        isKu
          ? 'تکایە ناوی تێمپلەیتی پەسەندکراوی Meta بنووسە.'
          : 'Please enter the approved Meta template name.'
      );
      return;
    }

    setSendingBatch(true);
    setBatchSummary(null);
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_cloud_batch',
          courseId: course.id,
          lang,
          publicBaseUrl: cleanBaseUrl,
          payloadType,
          messageTemplate,
          sharedFileId:
            payloadType === 'file' && fileSourceMode === 'upload'
              ? selectedFileId
              : undefined,
          externalFileUrl:
            payloadType === 'file' && fileSourceMode === 'external'
              ? externalFileUrl.trim()
              : undefined,
          customGlobalLink: customGlobalLink.trim() || undefined,
          personalLinks: payloadType === 'link' ? personalLinks : undefined,
          sendMode: cloudSendMode,
          templateName: templateNameInput.trim(),
          templateLang: templateLangInput.trim() || 'en_US',
          templateParamCount,
          employeeIds: selectedValidRows.map((r) => r.employeeId),
        }),
      });
      const json = (await res.json()) as {
        summary?: { total: number; sent: number; failed: number };
        logs?: WhatsappDispatchLogItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Batch dispatch failed');
      }
      if (json.logs) setLogs(json.logs);
      if (json.summary) {
        setBatchSummary(json.summary);
        showToast(
          isKu
            ? `ناردن تەواو بوو: ${json.summary.sent} نێردرا، ${json.summary.failed} سەرکەوتوو نەبوو`
            : `Batch completed: ${json.summary.sent} sent, ${json.summary.failed} failed`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isKu
            ? 'ناردنی بەیەکجار سەرکەوتوو نەبوو'
            : 'Batch send failed'
      );
    } finally {
      setSendingBatch(false);
    }
  };

  const refreshLogsAndTokens = async () => {
    setLoadingInit(true);
    try {
      const [tokensRes, waRes] = await Promise.all([
        fetch(`/api/admin/certificates/tokens?courseId=${encodeURIComponent(course.id)}`, {
          cache: 'no-store',
        }),
        fetch(`/api/admin/whatsapp?courseId=${encodeURIComponent(course.id)}`, {
          cache: 'no-store',
        }),
      ]);
      if (tokensRes.ok) {
        const tj = (await tokensRes.json()) as { tokens?: Record<string, string> };
        if (tj.tokens) setCertTokens(tj.tokens);
      }
      if (waRes.ok) {
        const wj = (await waRes.json()) as {
          config?: WhatsappCloudConfigStatus;
          logs?: WhatsappDispatchLogItem[];
        };
        if (wj.config) setCloudConfig(wj.config);
        if (wj.logs) setLogs(wj.logs);
      }
    } finally {
      setLoadingInit(false);
    }
  };

  const totalSentOrOpened = useMemo(() => {
    let count = 0;
    for (const r of matrixRows) {
      const l = latestLogByEmployee.get(r.employeeId);
      if (l && (l.status === 'sent' || l.status === 'opened')) count += 1;
    }
    return count;
  }, [latestLogByEmployee, matrixRows]);

  const previewSampleRow = selectedValidRows[0] || filteredRows[0] || matrixRows[0];
  const previewText = previewSampleRow
    ? buildMessageForRow(previewSampleRow)
    : messageTemplate;

  return (
    <div className="space-y-6">
      {/* Top Hero Header */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#25D366] text-white shadow-sm">
              <MessageCircle className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                {isKu
                  ? 'ناردنی بڕوانامە و فایل بە واتسەپ (WhatsApp Dispatch)'
                  : 'WhatsApp Bulk Dispatch & Certificate Sender'}
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                {isKu
                  ? `${orgDisplay} — ناردنی لینکی بڕوانامەی تایبەتی هەر بەشداربوویەک یان فایلی هاوبەش بە دوو شێواز: واتسەپی خۆڕایی (Queue) یان ناردنی ئۆتۆماتیکی بەیەکجار (Meta Cloud API).`
                  : `${orgDisplay} — Send personalized certificate links or shared files via free WhatsApp Web Queue or automated 1-click Meta Cloud API batch.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs">
              <span className="text-slate-500">
                {isKu ? 'ئامادەبووان:' : 'Participants:'}{' '}
              </span>
              <strong className="text-slate-900">{matrixRows.length}</strong>
              <span className="mx-2 text-slate-300">|</span>
              <span className="text-emerald-700">
                {isKu ? 'نێردراو/کراوەتەوە:' : 'Dispatched:'}{' '}
              </span>
              <strong className="text-emerald-800">{totalSentOrOpened}</strong>
            </div>

            <button
              type="button"
              onClick={refreshLogsAndTokens}
              disabled={loadingInit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingInit ? 'animate-spin' : ''}`} />
              {isKu ? 'نوێکردنەوە' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Public Base URL Bar */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-white/90 p-3">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Globe className="h-4 w-4 text-teal-600" />
              <span>
                {isKu
                  ? 'لینکی سەرەکی سیستەم (Vercel URL بۆ بڕوانامە و فایلەکان):'
                  : 'Public Base URL for Certificate & File Links:'}
              </span>
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              {hasSeparateLocalAndRemote && (
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setCustomBaseUrl(cleanRemoteDefault)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      !pointsToLocal
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isKu ? 'لینکی سەرهێڵ (Vercel)' : 'Vercel URL'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomBaseUrl(cleanLocalOrigin)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      pointsToLocal
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isKu ? 'تاقیکردنەوەی لۆکاڵ' : 'Local Test'}
                  </button>
                </div>
              )}
              <input
                type="url"
                dir="ltr"
                value={baseUrlInput}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                placeholder="https://registration-gray-ten.vercel.app"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none md:max-w-md"
              />
            </div>
          </div>
          {pointsToLocal && (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {isKu
                  ? 'تێبینی: لینکەکە ئێستا لەسەر localhost ـە؛ لەسەر کۆمپیوتەری خۆت دەکرێتەوە، بەڵام لەسەر مۆبایلی کارمەندەکان ناکرێتەوە. پێش ناردنی ڕاستەقینە بیگۆڕە بۆ لینکی Vercel.'
                  : 'Note: Links pointing to localhost open for local testing, but will not open on employees’ phones. Switch to your deployed Vercel URL before real dispatch.'}
              </span>
            </div>
          )}
          {isTestingRemoteFromLocal && (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <span>
                {isKu
                  ? 'ئاگاداری: ئێستا لەسەر لۆکاڵ کاردەکەیت بەڵام لینکەکان ئاڕاستەی Vercel دەکرێن. تا دوایین گۆڕانکارییەکان git push نەکەیت بۆ سەر Vercel، کردنەوەی لینکەکانی Vercel هەڵەی 404 پیشان دەدات. بۆ تاقیکردنەوەی دەستبەجێ لەسەر کۆمپیوتەر کلیک لە «تاقیکردنەوەی لۆکاڵ» بکە.'
                  : 'Heads up: You are running locally while links target Vercel. Until you git push these new routes to Vercel, opening the Vercel link returns 404. Click "Local Test" above to test immediately on localhost.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Step 1 + Step 2 Grid: Payload & Composer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: What to Send + File Manager + Message Template */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {isKu ? '١. چی دەنێریت؟' : '1. Choose Content & Message'}
            </h3>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  {
                    id: 'certificate',
                    labelKu: 'بڕوانامە',
                    labelEn: 'Certificates',
                    icon: Award,
                  },
                  {
                    id: 'file',
                    labelKu: 'ناردنی فایل',
                    labelEn: 'Share File',
                    icon: Paperclip,
                  },
                  {
                    id: 'link',
                    labelKu: 'ناردنی لینک',
                    labelEn: 'Send Link',
                    icon: Link2,
                  },
                  {
                    id: 'text',
                    labelKu: 'تەنها پەیام',
                    labelEn: 'Text Only',
                    icon: MessageCircle,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = payloadType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handlePayloadSwitch(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {isKu ? tab.labelKu : tab.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payload-specific info or File Attachment box */}
          {payloadType === 'certificate' && (
            <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3.5 text-xs text-teal-900">
              <div className="flex items-start gap-2.5">
                <Award className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <div>
                  <p className="font-semibold">
                    {isKu
                      ? 'لینکی تایبەت بۆ هەر بەشداربوویەک بە خۆکاری دروست دەکرێت'
                      : 'Unique signed certificate link generated per participant'}
                  </p>
                  <p className="mt-1 text-teal-800/80">
                    {isKu
                      ? 'هەر کەسێک کلیک لەسەر لینکەکەی خۆی بکات، ڕاستەوخۆ بڕوانامە فەرمییەکەی خۆی دەبینێت (بە هەمان دیزاینی بەشی بڕوانامەکان) و دەتوانێت چاپی بکات یان وەک PDF بیپارێزێت.'
                      : 'Each participant gets a private HMAC-signed link (/cert/...) matching your Certificate Studio design with instant Print & Save as PDF.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {payloadType === 'file' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  {isKu ? 'سەرچاوەی فایل:' : 'File Source:'}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setFileSourceMode('upload')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      fileSourceMode === 'upload'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    {isKu ? 'بارکردنی فایل (تا 3MB)' : 'Upload File (<=3MB)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFileSourceMode('external')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      fileSourceMode === 'external'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    {isKu ? 'لینکی دەرەکی (Drive / URL)' : 'External URL (Drive / PDF)'}
                  </button>
                </div>
              </div>

              {fileSourceMode === 'upload' ? (
                <div className="space-y-3">
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-white px-4 py-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50/60">
                    {uploadingFile ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>
                      {uploadingFile
                        ? isKu
                          ? 'باردەکرێت...'
                          : 'Uploading...'
                        : isKu
                          ? 'فایل هەڵبژێرە (PDF، وێنە، Word، Excel — تا 3MB)'
                          : 'Choose file to upload (PDF, Image, Word, Excel — max 3MB)'}
                    </span>
                    <input
                      type="file"
                      onChange={handleFileUpload}
                      disabled={uploadingFile}
                      className="hidden"
                    />
                  </label>

                  {sharedFiles.length > 0 ? (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                      {sharedFiles.map((f) => {
                        const isSelected = f.id === selectedFileId;
                        return (
                          <div
                            key={f.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-50/70'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedFileId(f.id)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-start"
                            >
                              <FileText
                                className={`h-4 w-4 shrink-0 ${
                                  isSelected ? 'text-emerald-600' : 'text-slate-400'
                                }`}
                              />
                              <span className="truncate font-semibold text-slate-800">
                                {f.filename}
                              </span>
                              <span className="shrink-0 text-[11px] text-slate-500">
                                ({formatBytes(f.size_bytes)})
                              </span>
                            </button>
                            <div className="flex shrink-0 items-center gap-1">
                              <a
                                href={`/api/files/${encodeURIComponent(f.id)}`}
                                target="_blank"
                                rel="noreferrer"
                                title={isKu ? 'بینینی فایل' : 'Preview file'}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => handleDeleteFile(f.id)}
                                disabled={deletingFileId === f.id}
                                title={isKu ? 'سڕینەوە' : 'Delete'}
                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                              >
                                {deletingFileId === f.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-center text-xs text-slate-500">
                      {isKu
                        ? 'هێشتا هیچ فایلێک بارنەکراوە.'
                        : 'No files uploaded yet.'}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="url"
                      dir="ltr"
                      value={externalFileUrl}
                      onChange={(e) => setExternalFileUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/... or https://.../guide.pdf"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {isKu
                      ? 'بۆ فایلی لە 3MB گەورەتر (وەک Google Drive یان PDF ـی سەر وێبسایت)، لینکەکە لێرە دابنێ و بۆ هەموو کارمەندەکان دەنێردرێت.'
                      : 'For files over 3 MB, paste a public HTTPS file or Google Drive link.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {payloadType === 'link' && (
            <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  {isKu
                    ? 'لینکی دڵخوازی خۆت بنێرە (گشتی بۆ هەمووان یان جیاواز بۆ هەر کەسێک):'
                    : 'Send Any Custom Link (Shared or Per Participant):'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCustomGlobalLink(
                        cleanBaseUrl
                          ? `${cleanBaseUrl}/c/${encodeURIComponent(course.slug)}`
                          : `/c/${encodeURIComponent(course.slug)}`
                      )
                    }
                    className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    {isKu ? 'لینکی فۆڕمی ئامادەبوونی خول' : 'Course Check-In URL'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMap: Record<string, string> = {};
                      for (const row of matrixRows) {
                        const url = buildCertLink(row.employeeId);
                        if (url) nextMap[row.employeeId] = url;
                      }
                      setPersonalLinks(nextMap);
                      showToast(
                        isKu
                          ? 'لینکی بڕوانامەی هەر بەشداربوویەک پڕکرایەوە؛ دەتوانیت هەر کامێکیان دەستکاری بکەیت.'
                          : 'Filled each participant’s certificate URL; edit individually below.'
                      );
                    }}
                    className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    {isKu ? 'پڕکردنەوەی لینکی بڕوانامەی هەر کەسە' : 'Fill Individual Cert Links'}
                  </button>
                  {Object.keys(personalLinks).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPersonalLinks({})}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      {isKu ? 'پاککردنەوەی تایبەتەکان' : 'Clear Per-Row'}
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Link2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-sky-600" />
                <input
                  type="url"
                  dir="ltr"
                  value={customGlobalLink}
                  onChange={(e) => setCustomGlobalLink(e.target.value)}
                  placeholder="https://forms.gle/... or https://..."
                  className="w-full rounded-xl border border-sky-200 bg-white py-2 pl-9 pr-3 text-xs font-mono text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <p className="text-[11px] text-slate-600">
                {isKu
                  ? 'ئەم لینکە بۆ هەموو کەسەکان دەچێتە شوێنی {{custom_link}}. ئەگەر لە خشتەکەی خوارەوە بۆ هەر بەشداربوویەک لینکێکی جیاواز بنووسیت، ئەوا لینکە تایبەتەکەی خۆی بۆ دەنێردرێت.'
                  : 'Used for {{custom_link}} by default. If you type a different URL in a participant’s row below, that personal link overrides this one.'}
              </p>
            </div>
          )}

          {/* Message Editor */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800">
                {isKu ? 'دەقی پەیامی واتسەپ:' : 'WhatsApp Message Text:'}
              </label>
              <button
                type="button"
                onClick={resetTemplateText}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                {isKu ? 'گەڕاندنەوە بۆ تێکستی ئامادەکراو' : 'Reset Default Template'}
              </button>
            </div>

            <textarea
              rows={5}
              value={messageTemplate}
              onChange={(e) => {
                setCustomMessage(e.target.value);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-sm leading-relaxed text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-slate-500">
                {isKu ? 'زیادکردنی داینامیک:' : 'Insert variable:'}
              </span>
              {[
                { token: '{{name}}', labelKu: 'ناو', labelEn: 'Name' },
                { token: '{{course}}', labelKu: 'ناوی خول', labelEn: 'Course' },
                { token: '{{department}}', labelKu: 'بەش', labelEn: 'Dept' },
                { token: '{{days}}', labelKu: 'ژمارەی ڕۆژ', labelEn: 'Days' },
                { token: '{{cert_link}}', labelKu: 'لینکی بڕوانامە', labelEn: 'Cert Link' },
                { token: '{{file_link}}', labelKu: 'لینکی فایل', labelEn: 'File Link' },
                { token: '{{custom_link}}', labelKu: 'لینکی دەرەکی / تایبەت', labelEn: 'Custom Link' },
              ].map((v) => (
                <button
                  key={v.token}
                  type="button"
                  onClick={() => insertTokenIntoMessage(v.token)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
                >
                  {isKu ? v.labelKu : v.labelEn}{' '}
                  <code className="text-[10px] text-emerald-700">{v.token}</code>
                </button>
              ))}
            </div>

            {previewSampleRow && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-1 text-[11px] font-semibold text-slate-500">
                  {isKu
                    ? `نموونەی پەیام بۆ (${previewSampleRow.fullName}):`
                    : `Live preview for (${previewSampleRow.fullName}):`}
                </div>
                <pre className="whitespace-pre-wrap break-words font-sans text-xs text-slate-700">
                  {previewText}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Right: Dispatch Method (Free Queue vs Automated Cloud API) */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">
            {isKu ? '٢. شێوازی ناردن هەڵبژێرە' : '2. Choose Dispatch Method'}
          </h3>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setChannelMode('whatsapp_web')}
              className={`rounded-xl border p-3 text-start transition ${
                channelMode === 'whatsapp_web'
                  ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <MessageCircle className="h-4 w-4 text-[#25D366]" />
                <span>{isKu ? 'واتسەپی خۆڕایی (Queue)' : 'Free WhatsApp Queue'}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                {isKu
                  ? 'بە واتسەپی ئاسایی خۆت بێ API یەک لەدوای یەک بینێرە'
                  : 'Uses your own WhatsApp Web/App immediately with zero API setup'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setChannelMode('cloud_api')}
              className={`rounded-xl border p-3 text-start transition ${
                channelMode === 'cloud_api'
                  ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Send className="h-4 w-4 text-teal-600" />
                <span>{isKu ? 'ناردنی بەیەکجار (API)' : 'Automated 1-Click API'}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                {isKu
                  ? 'لە ڕێگەی Meta Cloud API بە یەک کلیک بۆ هەمووان بینێرە'
                  : 'Batch-send directly to all selected via Meta Cloud API'}
              </p>
            </button>
          </div>

          {channelMode === 'whatsapp_web' ? (
            <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="space-y-1 text-xs text-slate-700">
                <p className="font-bold text-emerald-900">
                  {isKu
                    ? 'چۆن کاردەکات؟ (١٠٠٪ خۆڕایی و ئامادە)'
                    : 'How Free Queue Mode Works:'}
                </p>
                <p>
                  {isKu
                    ? 'کلیک لە «ناردن بۆ کەسی داهاتوو» بکە، ڕاستەوخۆ پەنجەرەی واتسەپ دەکرێتەوە و پەیام و لینکەکە ئامادەیە — تەنها Enter یان Send دابگرە، و سیستەمەکە تۆماری دەکات و دەچێتە سەر کەسی داهاتوو.'
                    : 'Click "Open Next Unsent". WhatsApp opens pre-filled with that employee’s custom link — just hit Send and click again for the next person.'}
                </p>
                {payloadType === 'file' && activeSharedFile && (
                  <p className="mt-1 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-600">
                    {isKu
                      ? `فایلی «${activeSharedFile.filename}» بە شێوەی لینک دەخرێتە ناو پەیامی واتسەپەوە (بۆ ناردنی ڕاستەوخۆی فایل بێ لینک، Cloud API بەکاربهێنە).`
                      : `File "${activeSharedFile.filename}" is included via direct download link (for native file attachment, use Cloud API mode).`}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 text-xs shadow-sm">
                <span className="text-slate-600">
                  {isKu ? 'ماوە لە لیستەکەدا:' : 'Remaining unsent:'}
                </span>
                <strong className="text-sm text-emerald-700">
                  {remainingQueueCount}
                </strong>
              </div>

              <button
                type="button"
                disabled={!nextUnsentInQueue}
                onClick={() => nextUnsentInQueue && openWhatsappForRow(nextUnsentInQueue)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1ebe5d] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                {nextUnsentInQueue
                  ? isKu
                    ? `ناردن بۆ کەسی داهاتوو: ${nextUnsentInQueue.fullName}`
                    : `Open Next Unsent: ${nextUnsentInQueue.fullName}`
                  : isKu
                    ? 'هەموو هەڵبژێردراوەکان نێردراون!'
                    : 'All Selected Participants Processed!'}
              </button>

              {selectedValidRows.length === 0 && matrixRows.length > 0 && (
                <button
                  type="button"
                  onClick={selectAllUnsentFiltered}
                  className="w-full rounded-xl border border-emerald-300 bg-white py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  {isKu
                    ? 'دیاریکردنی هەموو ئەوانەی هێشتا نەنێردراون'
                    : 'Select All Unsent Participants'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Cloud API Config Status + Toggle */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    {cloudConfig.configured ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <KeyRound className="h-4 w-4 text-amber-600" />
                    )}
                    <span className="font-bold text-slate-800">
                      {cloudConfig.configured
                        ? isKu
                          ? 'Meta Cloud API کۆنیکتە'
                          : 'Meta Cloud API Configured'
                        : isKu
                          ? 'پێویستی بە کلیلەکانی Meta Cloud API هەیە'
                          : 'Meta Cloud API Not Configured'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCloudSettings((s) => !s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    {isKu ? 'ڕێکخستن' : 'Settings'}
                  </button>
                </div>

                {cloudConfig.configured && !showCloudSettings && (
                  <p className="mt-1.5 text-[11px] text-slate-500" dir="ltr">
                    Phone ID: {cloudConfig.phoneNumberId} · Token: {cloudConfig.tokenMask}
                    {cloudConfig.envManaged ? ' (Vercel Env)' : ''}
                  </p>
                )}

                {showCloudSettings && (
                  <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-3">
                    {cloudConfig.envManaged ? (
                      <p className="text-[11px] text-teal-800">
                        {isKu
                          ? 'Phone Number ID و Token لە Vercel Environment Variables ـەوە وەرگیراون.'
                          : 'Credentials are currently provided by Vercel Environment Variables.'}
                      </p>
                    ) : (
                      <>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            WhatsApp Phone Number ID
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={phoneNumberIdDraft}
                            onChange={(e) => setPhoneNumberIdDraft(e.target.value)}
                            placeholder="e.g. 582910472819204"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            {isKu ? 'Meta Access Token' : 'Meta Access Token'}{' '}
                            {cloudConfig.tokenMask && (
                              <span className="font-normal text-slate-500">
                                ({isKu ? 'ئێستا:' : 'Current:'} {cloudConfig.tokenMask})
                              </span>
                            )}
                          </label>
                          <input
                            type="password"
                            dir="ltr"
                            value={accessTokenDraft}
                            onChange={(e) => setAccessTokenDraft(e.target.value)}
                            placeholder={
                              cloudConfig.tokenMask
                                ? isKu
                                  ? 'بۆ گۆڕین تۆکنە نوێیەکە بنووسە...'
                                  : 'Leave blank to keep existing token...'
                                : 'EAAG...'
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        {isKu
                          ? 'ناوی تێمپلەیتی پەسەندکراوی بنەڕەت (ئارەزوومەندانە)'
                          : 'Default Approved Template Name (optional)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={defaultTemplateDraft}
                        onChange={(e) => setDefaultTemplateDraft(e.target.value)}
                        placeholder="training_certificate_link"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={savingCloudConfig}
                        onClick={() => handleSaveCloudConfig(false)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {savingCloudConfig
                          ? isKu
                            ? 'پاشەکەوت دەکرێت...'
                            : 'Saving...'
                          : isKu
                            ? 'پاشەکەوتکردن'
                            : 'Save Config'}
                      </button>
                      {cloudConfig.tokenMask && !cloudConfig.envManaged && (
                        <button
                          type="button"
                          disabled={savingCloudConfig}
                          onClick={() => handleSaveCloudConfig(true)}
                          className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          {isKu ? 'سڕینەوەی Token' : 'Clear Token'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Cloud message mode: Direct vs Template */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">
                    {isKu ? 'جۆری پەیامی Cloud API:' : 'Cloud API Message Mode:'}
                  </span>
                  <select
                    value={cloudSendMode}
                    onChange={(e) =>
                      setCloudSendMode(e.target.value as CloudSendMode)
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                  >
                    <option value="text_or_media">
                      {isKu
                        ? 'دەق یان هاوپێچی فایل (ڕاستەوخۆ)'
                        : 'Direct Text / Native File Attachment'}
                    </option>
                    <option value="template">
                      {isKu
                        ? 'تێمپلەیتی پەسەندکراوی Meta (بۆ یەکەمجار)'
                        : 'Approved Meta Template (Initiation)'}
                    </option>
                  </select>
                </div>

                {cloudSendMode === 'text_or_media' ? (
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    {isKu
                      ? 'لەم دۆخەدا ئەگەر فایل بارکرابێت، ڕاستەوخۆ وەک Document/Image بۆ واتسەپەکەیان دەنێردرێت. (تێبینی Meta: پەیامی ئاسایی تەنها کاتێک دەگات کە بەشداربوو لە ٢٤ کاتژمێری ڕابردوودا نامەی بۆ ژمارە بازرگانییەکە ناردبێت؛ ئەگەر یەکەمجارە دەستپێدەکەیت Template بەکاربهێنە).'
                      : 'Sends your custom message or native file attachment. Note: Meta requires an Approved Template to initiate conversations outside the 24-hour customer care window.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        {isKu ? 'ناوی تێمپلەیت' : 'Template Name'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={templateNameInput}
                        onChange={(e) => setTemplateNameInput(e.target.value)}
                        placeholder="hello_world"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        {isKu ? 'کۆدی زمان' : 'Language Code'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={templateLangInput}
                        onChange={(e) => setTemplateLangInput(e.target.value)}
                        placeholder="en_US"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        {isKu
                          ? 'ژمارەی گۆڕاوەکانی ناو تێمپلەیت ({{1}}, {{2}}, {{3}})'
                          : 'Template Body Parameters Count'}
                      </label>
                      <select
                        value={templateParamCount}
                        onChange={(e) => setTemplateParamCount(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value={0}>
                          {isKu ? '0 گۆڕاو (تێمپلەیتی سادە)' : '0 parameters'}
                        </option>
                        <option value={1}>1: {'{{1}}'} = Name</option>
                        <option value={2}>
                          2: {'{{1}}'} = Name, {'{{2}}'} = Course
                        </option>
                        <option value={3}>
                          3: {'{{1}}'} = Name, {'{{2}}'} = Course, {'{{3}}'} = Link
                        </option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {batchSummary && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    batchSummary.failed === 0
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {isKu
                    ? `ئەنجام: ${batchSummary.sent} لە ${batchSummary.total} سەرکەوتوو بوو، ${batchSummary.failed} شکستی هێنا.`
                    : `Result: ${batchSummary.sent}/${batchSummary.total} sent, ${batchSummary.failed} failed.`}
                </div>
              )}

              <button
                type="button"
                disabled={
                  sendingBatch ||
                  !cloudConfig.configured ||
                  selectedValidRows.length === 0
                }
                onClick={handleCloudBatchSend}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sendingBatch ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {sendingBatch
                  ? isKu
                    ? 'لە کاتی ناردندایە...'
                    : 'Sending Batch...'
                  : isKu
                    ? `ناردن بەیەکجار بۆ (${selectedValidRows.length}) بەشداربوو`
                    : `Send Batch to (${selectedValidRows.length}) Selected`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Step 3: Participants Filter & Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              {isKu ? '٣. لیستی وەرگران و بارودۆخی ناردن' : '3. Recipients & Dispatch Status'}
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {selectedValidRows.length} / {filteredRows.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={selectAllFiltered}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {isKu ? 'دیاریکردنی هەموو' : 'Select All Visible'}
            </button>
            <button
              type="button"
              onClick={selectAllUnsentFiltered}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {isKu ? 'دیاریکردنی نەنێردراوەکان' : 'Select Unsent'}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {isKu ? 'پاککردنەوە' : 'Clear'}
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isKu ? 'گەڕان بە ناو یان ژمارە...' : 'Search by name or phone...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <select
              value={eligibilityFilter}
              onChange={(e) =>
                setEligibilityFilter(e.target.value as EligibilityFilter)
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
            >
              <option value="all">
                {isKu ? 'هەموو بەشداربووان' : 'All Participants'}
              </option>
              <option value="completed">
                {isKu
                  ? `تەنها ئەوانەی هەموو (${totalSessions}) ڕۆژەکە ئامادەبوون`
                  : `Full Attendance Only (${totalSessions}/${totalSessions} days)`}
              </option>
            </select>
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
          >
            <option value="all">{isKu ? 'هەموو بەشەکان' : 'All Departments'}</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {resolveDepartmentDisplay(d, lang, departmentItems)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
          >
            <option value="all">{isKu ? 'هەموو بارودۆخەکان' : 'All Dispatch Statuses'}</option>
            <option value="unsent">{isKu ? 'تەنها نەنێردراوەکان' : 'Unsent Only'}</option>
            <option value="sent">{isKu ? 'تەنها نێردراوەکان' : 'Dispatched Only'}</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={
                      filteredRows.length > 0 &&
                      filteredRows
                        .filter((r) => Boolean(toWhatsAppPhone(r.phone)))
                        .every((r) => selectedIds.has(r.employeeId)) &&
                      validInitialIds.length > 0
                    }
                    onChange={(e) =>
                      e.target.checked ? selectAllFiltered() : clearSelection()
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                </th>
                <th className="px-3 py-2.5 text-start font-semibold">
                  {isKu ? 'بەشداربوو / بەش' : 'Participant / Dept'}
                </th>
                <th className="px-3 py-2.5 text-start font-semibold">
                  {isKu ? 'واتسەپ' : 'WhatsApp Phone'}
                </th>
                <th className="px-3 py-2.5 text-center font-semibold">
                  {isKu ? 'ئامادەبوون' : 'Attendance'}
                </th>
                {payloadType === 'link' && (
                  <th className="px-3 py-2.5 text-start font-semibold min-w-[210px]">
                    {isKu ? 'لینکی تایبەت بەم کەسە' : 'Personal Link'}
                  </th>
                )}
                <th className="px-3 py-2.5 text-start font-semibold">
                  {isKu ? 'بارودۆخی ناردن' : 'Dispatch Status'}
                </th>
                <th className="px-3 py-2.5 text-end font-semibold">
                  {isKu ? 'کردارەکان' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={payloadType === 'link' ? 7 : 6}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    {isKu
                      ? 'هیچ بەشداربوویەک بەم فلتەرە نەدۆزرایەوە.'
                      : 'No participants match the current filters.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const waPhone = toWhatsAppPhone(row.phone);
                  const isChecked = selectedIds.has(row.employeeId);
                  const latest = latestLogByEmployee.get(row.employeeId);
                  const certToken = certTokens[row.employeeId];

                  return (
                    <tr
                      key={row.employeeId}
                      className={`hover:bg-slate-50/70 ${
                        isChecked ? 'bg-emerald-50/30' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          disabled={!waPhone}
                          checked={isChecked}
                          onChange={() => toggleRow(row.employeeId)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 disabled:opacity-40"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">
                          {row.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {resolveDepartmentDisplay(row.department, lang, departmentItems)}
                          {row.employeeCode ? ` · ${row.employeeCode}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {waPhone ? (
                          <span
                            dir="ltr"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800"
                          >
                            +{waPhone}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            <XCircle className="h-3 w-3" />
                            {row.phone || (isKu ? 'بێ ژمارە' : 'Missing')}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            row.attendedCount >= totalSessions
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.attendedCount}/{totalSessions}
                        </span>
                      </td>
                      {payloadType === 'link' && (
                        <td className="px-3 py-2.5">
                          <input
                            type="url"
                            dir="ltr"
                            value={personalLinks[row.employeeId] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPersonalLinks((prev) => ({
                                ...prev,
                                [row.employeeId]: val,
                              }));
                            }}
                            placeholder={customGlobalLink || 'https://...'}
                            className="w-full min-w-[190px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-mono text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                          />
                        </td>
                      )}
                      <td className="px-3 py-2.5">
                        {!latest ? (
                          <span className="text-[11px] text-slate-400">
                            {isKu ? 'نەنێردراوە' : 'Not sent'}
                          </span>
                        ) : latest.status === 'sent' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCheck className="h-3 w-3" />
                            {isKu ? 'نێردرا (API)' : 'Sent (API)'}
                          </span>
                        ) : latest.status === 'opened' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                            <Check className="h-3 w-3" />
                            {isKu ? 'کراوەتەوە (WhatsApp)' : 'Opened in WA'}
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              <XCircle className="h-3 w-3" />
                              {isKu ? 'شکستی هێنا' : 'Failed'}
                            </span>
                            {latest.error_message && (
                              <p
                                title={latest.error_message}
                                className="max-w-[200px] truncate text-[10px] text-rose-600"
                              >
                                {latest.error_message}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {certToken && (
                            <a
                              href={`/cert/${encodeURIComponent(certToken)}`}
                              target="_blank"
                              rel="noreferrer"
                              title={isKu ? 'بینینی بڕوانامە' : 'Preview Certificate'}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Award className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {resolveLinkForRow(row.employeeId) && (
                            <button
                              type="button"
                              onClick={() => handleCopyLink(row)}
                              title={isKu ? 'کۆپیکردنی تەنها لینک' : 'Copy Link Only'}
                              className="rounded-lg border border-slate-200 p-1.5 text-sky-700 hover:bg-sky-50"
                            >
                              {copiedLinkId === row.employeeId ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Link2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(row)}
                            title={isKu ? 'کۆپیکردنی تەواوی پەیام' : 'Copy Full Message'}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {copiedId === row.employeeId ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNativeShare(row)}
                            title={isKu ? 'شەیرکردن' : 'Share'}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!waPhone}
                            onClick={() => openWhatsappForRow(row)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1ebe5d] disabled:opacity-40"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>{isKu ? 'واتسەپ' : 'Send'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
