import { NextRequest, NextResponse, connection } from 'next/server';
import {
  getAdminSession,
  getCertificateSigningSecret,
  signCertificateToken,
} from '@/lib/auth';
import { listPublicDepartmentItems } from '@/lib/attendance-repo';
import { getPool } from '@/lib/db';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';
import { resolveDepartmentDisplay } from '@/lib/i18n';
import { toWhatsAppPhone } from '@/lib/kurdish-helpers';
import type {
  Lang,
  WhatsappCloudConfigStatus,
  WhatsappDispatchLogItem,
} from '@/lib/types';

const NO_STORE = { 'Cache-Control': 'no-store' };
const META_GRAPH_VERSION = 'v22.0';
const MAX_BATCH_SIZE = 200;

interface AdminWhatsappRow {
  whatsapp_phone_number_id: string | null;
  whatsapp_access_token: string | null;
  whatsapp_default_template: string | null;
}

interface SharedFileBinaryRow {
  id: string;
  filename: string;
  mime_type: string;
  file_data: Buffer;
}

interface TargetEmployeeRow {
  employee_id: string;
  full_name: string;
  department: string;
  phone: string;
}

function maskToken(raw: string): string {
  if (!raw) return '';
  if (raw.length <= 8) return '••••••••';
  return `••••••••${raw.slice(-4)}`;
}

async function resolveWhatsappConfig(): Promise<{
  status: WhatsappCloudConfigStatus;
  rawPhoneNumberId: string;
  rawAccessToken: string;
}> {
  const pool = getPool();
  const res = await pool.query<AdminWhatsappRow>(
    `SELECT whatsapp_phone_number_id, whatsapp_access_token, whatsapp_default_template
     FROM public.admin_settings
     WHERE id = 1
     LIMIT 1`
  );
  const row = res.rows[0];

  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const envToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const envTemplate = process.env.WHATSAPP_DEFAULT_TEMPLATE?.trim() || '';

  const envManaged = Boolean(envPhoneId && envToken);
  const rawPhoneNumberId = envManaged
    ? envPhoneId
    : row?.whatsapp_phone_number_id?.trim() || '';
  const rawAccessToken = envManaged
    ? envToken
    : row?.whatsapp_access_token?.trim() || '';
  const defaultTemplateName =
    row?.whatsapp_default_template?.trim() || envTemplate;

  return {
    rawPhoneNumberId,
    rawAccessToken,
    status: {
      configured: Boolean(rawPhoneNumberId && rawAccessToken),
      envManaged,
      phoneNumberId: rawPhoneNumberId,
      tokenMask: maskToken(rawAccessToken),
      defaultTemplateName,
    },
  };
}

async function listCourseLogs(
  courseId: string
): Promise<WhatsappDispatchLogItem[]> {
  if (!courseId) return [];
  const pool = getPool();
  const res = await pool.query<WhatsappDispatchLogItem>(
    `SELECT
       id,
       course_id,
       employee_id,
       phone,
       channel,
       payload_type,
       status,
       external_message_id,
       error_message,
       sent_at
     FROM public.whatsapp_logs
     WHERE course_id = $1
     ORDER BY sent_at DESC
     LIMIT 200`,
    [courseId]
  );
  return res.rows.map((r) => ({
    ...r,
    id: String(r.id),
    course_id: String(r.course_id),
    employee_id: String(r.employee_id),
    sent_at: new Date(String(r.sent_at)).toISOString(),
  }));
}

function renderPersonalizedMessage(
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

function extractMetaErrorMessage(payload: unknown, fallbackStatus: number): string {
  if (payload && typeof payload === 'object') {
    const errObj = (payload as { error?: Record<string, unknown> }).error;
    if (errObj) {
      const msg = typeof errObj.message === 'string' ? errObj.message : '';
      const errData = errObj.error_data as { details?: unknown } | undefined;
      const details =
        errData && typeof errData.details === 'string' ? errData.details : '';
      if (msg && details) return `${msg} (${details})`;
      if (msg) return msg;
    }
  }
  return `Meta API HTTP ${fallbackStatus}`;
}

async function uploadMediaToMeta(
  phoneNumberId: string,
  accessToken: string,
  file: SharedFileBinaryRow
): Promise<string> {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', file.mime_type);
  const bytes = new Uint8Array(file.file_data);
  const blob = new Blob([bytes], { type: file.mime_type });
  form.append('file', blob, file.filename);

  const res = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(phoneNumberId)}/media`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || typeof (json as { id?: unknown }).id !== 'string') {
    throw new Error(extractMetaErrorMessage(json, res.status));
  }
  return String((json as { id: string }).id);
}

export async function GET(request: NextRequest) {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const courseId = request.nextUrl.searchParams.get('courseId')?.trim() || '';

  const run = async () => {
    const [cfg, logs] = await Promise.all([
      resolveWhatsappConfig(),
      listCourseLogs(courseId),
    ]);
    return { config: cfg.status, logs };
  };

  try {
    let data;
    try {
      data = await run();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        data = await run();
      } else {
        throw err;
      }
    }
    return NextResponse.json(data, { headers: NO_STORE });
  } catch (error) {
    console.error('WhatsApp GET failed:', error);
    return NextResponse.json(
      { error: 'Failed to load WhatsApp configuration and logs' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      phoneNumberId?: string;
      accessToken?: string;
      defaultTemplateName?: string;
      clearToken?: boolean;
    };

    const phoneNumberId = body.phoneNumberId?.trim() || null;
    const defaultTemplateName = body.defaultTemplateName?.trim() || null;
    const accessToken = body.accessToken?.trim() || '';
    const clearToken = Boolean(body.clearToken);

    const saveConfig = async () => {
      const pool = getPool();
      if (clearToken) {
        await pool.query(
          `UPDATE public.admin_settings
           SET whatsapp_phone_number_id = $1,
               whatsapp_access_token = NULL,
               whatsapp_default_template = $2,
               updated_at = now()
           WHERE id = 1`,
          [phoneNumberId, defaultTemplateName]
        );
      } else if (accessToken) {
        await pool.query(
          `UPDATE public.admin_settings
           SET whatsapp_phone_number_id = $1,
               whatsapp_access_token = $2,
               whatsapp_default_template = $3,
               updated_at = now()
           WHERE id = 1`,
          [phoneNumberId, accessToken, defaultTemplateName]
        );
      } else {
        await pool.query(
          `UPDATE public.admin_settings
           SET whatsapp_phone_number_id = $1,
               whatsapp_default_template = $2,
               updated_at = now()
           WHERE id = 1`,
          [phoneNumberId, defaultTemplateName]
        );
      }
      return resolveWhatsappConfig();
    };

    let cfg;
    try {
      cfg = await saveConfig();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        cfg = await saveConfig();
      } else {
        throw err;
      }
    }

    return NextResponse.json({ ok: true, config: cfg.status }, { headers: NO_STORE });
  } catch (error) {
    console.error('WhatsApp PATCH failed:', error);
    return NextResponse.json(
      { error: 'Failed to update WhatsApp Cloud API settings' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?: 'log_web' | 'send_cloud_batch';
      courseId?: string;
      employeeId?: string;
      phone?: string;
      payloadType?: 'certificate' | 'file' | 'link' | 'text';
      status?: 'opened' | 'sent';
      lang?: Lang;
      publicBaseUrl?: string;
      messageTemplate?: string;
      sharedFileId?: string;
      externalFileUrl?: string;
      customGlobalLink?: string;
      personalLinks?: Record<string, string>;
      sendMode?: 'text_or_media' | 'template';
      templateName?: string;
      templateLang?: string;
      templateParamCount?: number;
      employeeIds?: string[];
    };

    const action = body.action;
    const courseId = body.courseId?.trim() || '';
    const payloadType = body.payloadType;

    if (
      !courseId ||
      (payloadType !== 'certificate' &&
        payloadType !== 'file' &&
        payloadType !== 'link' &&
        payloadType !== 'text')
    ) {
      return NextResponse.json(
        { error: 'courseId and valid payloadType are required' },
        { status: 400 }
      );
    }

    const dbPayloadType: 'certificate' | 'file' | 'text' =
      payloadType === 'link' ? 'text' : payloadType;

    if (action === 'log_web') {
      const employeeId = body.employeeId?.trim() || '';
      const phone = body.phone?.trim() || '';
      if (!employeeId) {
        return NextResponse.json({ error: 'employeeId is required' }, { status: 400 });
      }
      const status = body.status === 'sent' ? 'sent' : 'opened';

      const insertLog = async () => {
        const pool = getPool();
        const res = await pool.query<WhatsappDispatchLogItem>(
          `INSERT INTO public.whatsapp_logs
             (course_id, employee_id, phone, channel, payload_type, status)
           VALUES ($1, $2, $3, 'whatsapp_web', $4, $5)
           RETURNING id, course_id, employee_id, phone, channel, payload_type, status, external_message_id, error_message, sent_at`,
          [courseId, employeeId, phone || '-', dbPayloadType, status]
        );
        const row = res.rows[0];
        return {
          ...row,
          id: String(row.id),
          course_id: String(row.course_id),
          employee_id: String(row.employee_id),
          sent_at: new Date(String(row.sent_at)).toISOString(),
        };
      };

      let log: WhatsappDispatchLogItem;
      try {
        log = await insertLog();
      } catch (err) {
        if (isSchemaDriftError(err)) {
          await ensureSchemaReady();
          log = await insertLog();
        } else {
          throw err;
        }
      }

      return NextResponse.json({ ok: true, log }, { headers: NO_STORE });
    }

    if (action !== 'send_cloud_batch') {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const employeeIds = Array.isArray(body.employeeIds)
      ? Array.from(new Set(body.employeeIds.map((x) => String(x).trim()).filter(Boolean)))
      : [];

    if (employeeIds.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one recipient.' },
        { status: 400 }
      );
    }
    if (employeeIds.length > MAX_BATCH_SIZE) {
      return NextResponse.json(
        { error: `Maximum ${MAX_BATCH_SIZE} recipients per batch.` },
        { status: 400 }
      );
    }

    const runLoad = async () => {
      const pool = getPool();
      const [cfg, courseRes, sessCountRes, departmentItems, empRes] = await Promise.all([
        resolveWhatsappConfig(),
        pool.query<{ title_ku: string; title_en: string | null }>(
          `SELECT title_ku, title_en FROM public.courses WHERE id = $1 LIMIT 1`,
          [courseId]
        ),
        pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM public.course_sessions WHERE course_id = $1`,
          [courseId]
        ),
        listPublicDepartmentItems(),
        pool.query<TargetEmployeeRow>(
          `SELECT
             e.id::text AS employee_id,
             COALESCE(att.full_name_snapshot, e.full_name) AS full_name,
             COALESCE(att.department_snapshot, e.department) AS department,
             COALESCE(att.phone_snapshot, e.phone) AS phone
           FROM public.employees e
           LEFT JOIN LATERAL (
             SELECT full_name_snapshot, department_snapshot, phone_snapshot
             FROM public.attendance_records ar
             WHERE ar.course_id = $1 AND ar.employee_id = e.id
             ORDER BY ar.checked_in_at DESC
             LIMIT 1
           ) att ON true
           WHERE e.id = ANY($2::uuid[])`,
          [courseId, employeeIds]
        ),
      ]);
      return { cfg, courseRes, sessCountRes, departmentItems, empRes };
    };

    let loaded;
    try {
      loaded = await runLoad();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        loaded = await runLoad();
      } else {
        throw err;
      }
    }

    const { cfg, courseRes, sessCountRes, departmentItems, empRes } = loaded;
    if (!cfg.rawPhoneNumberId || !cfg.rawAccessToken) {
      return NextResponse.json(
        {
          error:
            'WhatsApp Cloud API credentials are missing. Save Phone Number ID and Access Token first.',
        },
        { status: 400 }
      );
    }
    if (courseRes.rows.length === 0) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    const lang: Lang = body.lang === 'en' ? 'en' : 'ku';
    const courseRow = courseRes.rows[0];
    const courseTitle =
      lang === 'en'
        ? courseRow.title_en?.trim() || courseRow.title_ku
        : courseRow.title_ku;
    const totalDays = Number(sessCountRes.rows[0]?.cnt || '3');
    const cleanBaseUrl = (body.publicBaseUrl || '').trim().replace(/\/+$/, '');
    const sharedFileId = body.sharedFileId?.trim() || '';
    const externalFileUrl = body.externalFileUrl?.trim() || '';
    const sendMode = body.sendMode === 'template' ? 'template' : 'text_or_media';
    const templateName =
      body.templateName?.trim() || cfg.status.defaultTemplateName || '';
    const templateLang = body.templateLang?.trim() || 'en_US';
    const templateParamCount = Math.min(
      3,
      Math.max(0, Number(body.templateParamCount ?? 0))
    );

    if (sendMode === 'template' && !templateName) {
      return NextResponse.json(
        { error: 'Approved Meta template name is required in Template Mode.' },
        { status: 400 }
      );
    }

    let sharedFile: SharedFileBinaryRow | null = null;
    let uploadedMediaId: string | null = null;
    let isMetaImage = false;

    if (payloadType === 'file' && sharedFileId) {
      const pool = getPool();
      const fileRes = await pool.query<SharedFileBinaryRow>(
        `SELECT id::text AS id, filename, mime_type, file_data
         FROM public.shared_files
         WHERE id = $1
         LIMIT 1`,
        [sharedFileId]
      );
      if (fileRes.rows.length === 0) {
        return NextResponse.json(
          { error: 'Selected shared file no longer exists.' },
          { status: 404 }
        );
      }
      sharedFile = fileRes.rows[0];
      isMetaImage = ['image/jpeg', 'image/png', 'image/webp'].includes(
        sharedFile.mime_type.toLowerCase()
      );
      if (sendMode === 'text_or_media') {
        uploadedMediaId = await uploadMediaToMeta(
          cfg.rawPhoneNumberId,
          cfg.rawAccessToken,
          sharedFile
        );
      }
    }

    const empMap = new Map(empRes.rows.map((r) => [r.employee_id, r]));
    const orderedRecipients = employeeIds
      .map((id) => empMap.get(id))
      .filter((r): r is TargetEmployeeRow => Boolean(r));

    const pool = getPool();
    const certSecret = await getCertificateSigningSecret();
    const results: Array<{
      employeeId: string;
      fullName: string;
      phone: string;
      status: 'sent' | 'failed';
      externalMessageId: string | null;
      errorMessage: string | null;
    }> = [];

    const messageTemplate =
      body.messageTemplate?.trim() ||
      (lang === 'en'
        ? 'Hello {{name}}, here is your update for {{course}}.'
        : 'سڵاو {{name}}، فەرموو لینکی تایبەت بە خولی {{course}}.');

    let sentCount = 0;
    let failedCount = 0;

    for (const recipient of orderedRecipients) {
      const waPhone = toWhatsAppPhone(recipient.phone);
      const deptDisplay = resolveDepartmentDisplay(
        recipient.department,
        lang,
        departmentItems
      );
      const certToken = signCertificateToken(
        {
          courseId,
          employeeId: recipient.employee_id,
        },
        certSecret
      );
      const certLink = cleanBaseUrl
        ? `${cleanBaseUrl}/cert/${encodeURIComponent(certToken)}`
        : `/cert/${encodeURIComponent(certToken)}`;
      const fileLink = sharedFile
        ? cleanBaseUrl
          ? `${cleanBaseUrl}/api/files/${encodeURIComponent(sharedFile.id)}`
          : `/api/files/${encodeURIComponent(sharedFile.id)}`
        : externalFileUrl;
      const customLink = (
        body.personalLinks?.[recipient.employee_id] ||
        body.customGlobalLink ||
        ''
      ).trim();

      const renderedText = renderPersonalizedMessage(messageTemplate, {
        name: recipient.full_name,
        course: courseTitle,
        department: deptDisplay,
        days: String(totalDays),
        certLink,
        fileLink,
        customLink,
      });

      if (!waPhone) {
        failedCount += 1;
        const errText = 'Invalid phone number format for WhatsApp';
        await pool.query(
          `INSERT INTO public.whatsapp_logs
             (course_id, employee_id, phone, channel, payload_type, status, error_message)
           VALUES ($1, $2, $3, 'cloud_api', $4, 'failed', $5)`,
          [courseId, recipient.employee_id, recipient.phone, dbPayloadType, errText]
        );
        results.push({
          employeeId: recipient.employee_id,
          fullName: recipient.full_name,
          phone: recipient.phone,
          status: 'failed',
          externalMessageId: null,
          errorMessage: errText,
        });
        continue;
      }

      let metaBody: Record<string, unknown>;
      if (sendMode === 'template') {
        const primaryLink =
          payloadType === 'certificate'
            ? certLink
            : payloadType === 'file'
              ? fileLink || cleanBaseUrl || '-'
              : customLink || cleanBaseUrl || '-';
        const candidateParams = [
          recipient.full_name,
          courseTitle,
          primaryLink,
        ].slice(0, templateParamCount);

        metaBody = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: waPhone,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            ...(candidateParams.length > 0
              ? {
                  components: [
                    {
                      type: 'body',
                      parameters: candidateParams.map((txt) => ({
                        type: 'text',
                        text: txt,
                      })),
                    },
                  ],
                }
              : {}),
          },
        };
      } else if (payloadType === 'file' && uploadedMediaId && sharedFile) {
        if (isMetaImage) {
          metaBody = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: waPhone,
            type: 'image',
            image: {
              id: uploadedMediaId,
              caption: renderedText.slice(0, 1024),
            },
          };
        } else {
          metaBody = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: waPhone,
            type: 'document',
            document: {
              id: uploadedMediaId,
              filename: sharedFile.filename,
              caption: renderedText.slice(0, 1024),
            },
          };
        }
      } else if (
        payloadType === 'file' &&
        externalFileUrl &&
        /^https:\/\//i.test(externalFileUrl)
      ) {
        metaBody = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: waPhone,
          type: 'document',
          document: {
            link: externalFileUrl,
            caption: renderedText.slice(0, 1024),
          },
        };
      } else {
        metaBody = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: waPhone,
          type: 'text',
          text: {
            preview_url: true,
            body: renderedText.slice(0, 4096),
          },
        };
      }

      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(cfg.rawPhoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfg.rawAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(metaBody),
          }
        );
        const metaJson = (await metaRes.json().catch(() => null)) as {
          messages?: Array<{ id?: string }>;
          error?: unknown;
        } | null;

        if (!metaRes.ok) {
          throw new Error(extractMetaErrorMessage(metaJson, metaRes.status));
        }

        const externalMessageId = metaJson?.messages?.[0]?.id || null;
        sentCount += 1;
        await pool.query(
          `INSERT INTO public.whatsapp_logs
             (course_id, employee_id, phone, channel, payload_type, status, external_message_id)
           VALUES ($1, $2, $3, 'cloud_api', $4, 'sent', $5)`,
          [courseId, recipient.employee_id, waPhone, dbPayloadType, externalMessageId]
        );
        results.push({
          employeeId: recipient.employee_id,
          fullName: recipient.full_name,
          phone: waPhone,
          status: 'sent',
          externalMessageId,
          errorMessage: null,
        });
      } catch (err) {
        failedCount += 1;
        const errMessage =
          err instanceof Error ? err.message : 'Meta Graph API request failed';
        await pool.query(
          `INSERT INTO public.whatsapp_logs
             (course_id, employee_id, phone, channel, payload_type, status, error_message)
           VALUES ($1, $2, $3, 'cloud_api', $4, 'failed', $5)`,
          [courseId, recipient.employee_id, waPhone, dbPayloadType, errMessage.slice(0, 500)]
        );
        results.push({
          employeeId: recipient.employee_id,
          fullName: recipient.full_name,
          phone: waPhone,
          status: 'failed',
          externalMessageId: null,
          errorMessage: errMessage,
        });
      }
    }

    const logs = await listCourseLogs(courseId);
    return NextResponse.json(
      {
        ok: true,
        summary: {
          total: orderedRecipients.length,
          sent: sentCount,
          failed: failedCount,
        },
        results,
        logs,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error('WhatsApp POST failed:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process WhatsApp dispatch request',
      },
      { status: 500 }
    );
  }
}

