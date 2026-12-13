import { escapeHtml, renderBaseEmailLayout } from './emailTemplates/base.ts';

export { escapeHtml };

export interface PowerAutomateBatchItem {
  to: string;
  subject: string;
  body_html: string;
  metadata?: Record<string, unknown>;
}

export interface PowerAutomateBatchPayload {
  batch_id: string;
  batch_type?: 'sunday_reminder' | 'broadcast' | 'approval';
  count: number;
  created_at: string;
  items: PowerAutomateBatchItem[];
}

export interface ResendTemplateDetails {
  id: string;
  name?: string;
  subject?: string;
  html?: string;
  text?: string;
}

const templateCache = new Map<string, ResendTemplateDetails | null>();

/**
 * Resets the in-memory template cache. Useful for test isolation.
 */
export function resetTemplateCache(): void {
  templateCache.clear();
}

/**
 * Encodes a string to base64 safely handling UTF-8 characters across chunk boundaries.
 */
export function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  const chunkSize = 0x8000;
  let binary = '';

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

/**
 * Replaces {{variable}} and {{{variable}}} placeholders, and handles simple {{#key}}...{{/key}}
 * and {{^key}}...{{/key}} conditional blocks with matching values from variables dictionary.
 */
export function tokenizeTemplate(
  templateStr: string,
  variables?: Record<string, unknown> | null,
): string {
  if (!templateStr) return '';
  if (!variables) return templateStr;

  // 1. Process conditional sections: {{#key}}...{{/key}}
  let result = templateStr.replace(
    /\{\{#([a-zA-Z0-9_.-]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_, key, content) => {
      const val = variables[key];
      const isTruthy =
        val !== undefined &&
        val !== null &&
        val !== false &&
        val !== '' &&
        (!Array.isArray(val) || val.length > 0);
      return isTruthy ? content : '';
    },
  );

  // 2. Process inverted sections: {{^key}}...{{/key}}
  result = result.replace(
    /\{\{\^([a-zA-Z0-9_.-]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_, key, content) => {
      const val = variables[key];
      const isFalsy =
        val === undefined ||
        val === null ||
        val === false ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);
      return isFalsy ? content : '';
    },
  );

  // 3. Process variable replacements: {{key}} and {{{key}}}
  return result.replace(/\{\{\{?\s*([a-zA-Z0-9_.-]+)\s*\}?\}\}/g, (_, key) => {
    const val = variables[key];
    if (val === undefined || val === null) {
      return '';
    }
    return String(val);
  });
}

/**
 * Converts URLs within safely escaped text into clickable hyperlinks.
 */
export function linkifyEscapedText(escapedText: string): string {
  const urlPattern = /(https?:\/\/[^\s<]+)/g;
  return escapedText.replace(
    urlPattern,
    '<a href="$1" style="color: #2563eb; text-decoration: underline;" target="_blank" rel="noopener noreferrer">$1</a>',
  );
}

/**
 * Resolves a URL to an absolute URL targeting Welcome Hub if it is a relative path.
 */
export function toAbsoluteUrl(url?: string | null, baseUrl?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
    return trimmed;
  }

  const base = (
    baseUrl ||
    Deno.env.get('APP_URL') ||
    Deno.env.get('PUBLIC_APP_URL') ||
    'https://welcomehub.app'
  ).replace(/\/+$/, '');

  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

/**
 * Derives a user-friendly Call-To-Action (CTA) button label from a destination URL or path.
 */
export function resolveActionText(url?: string | null): string {
  if (!url) return 'View Details';
  const clean = url.trim().toLowerCase();
  if (clean.includes('/events/') || clean.includes('/event/')) {
    return 'View Event';
  }
  if (clean.includes('/profile')) {
    return 'View Profile';
  }
  if (clean.includes('/register')) {
    return 'Register Now';
  }
  if (clean.includes('/forms/') || clean.includes('/form/')) {
    return 'Open Form';
  }
  if (clean.includes('/recruitment')) {
    return 'Track Application';
  }
  if (clean.includes('/admin/')) {
    return 'Open Admin Dashboard';
  }
  if (clean === '/' || clean === 'https://welcomehub.app' || clean === 'https://welcomehub.app/') {
    return 'Open Welcome Hub';
  }
  return 'View Details';
}

export interface WrapPlainTextAsHtmlOptions {
  actionUrl?: string | null;
  actionText?: string | null;
  baseUrl?: string | null;
}

/**
 * Wraps plain text content into a responsive, clean HTML email layout.
 */
export function wrapPlainTextAsHtml(
  text: string,
  title?: string,
  options?: WrapPlainTextAsHtmlOptions,
): string {
  let cleanText = (text || '').trim();
  let actionUrl = options?.actionUrl?.trim() || '';

  // If actionUrl wasn't explicitly provided, check if text ends with a trailing URL / relative path
  if (!actionUrl) {
    const trailingUrlMatch = cleanText.match(
      /(?:^|\r?\n\r?\n)(\/[a-zA-Z0-9_\-./?=&%#]+|https?:\/\/[^\s<]+)\s*$/,
    );
    if (trailingUrlMatch && trailingUrlMatch[1]) {
      actionUrl = trailingUrlMatch[1];
      cleanText = cleanText.slice(0, cleanText.length - trailingUrlMatch[0].length).trim();
    }
  } else {
    // If actionUrl was provided, strip any trailing occurrence of it from cleanText
    const escapedActionUrl = actionUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const trailingRegex = new RegExp(`(?:\\r?\\n\\r?\\n)?${escapedActionUrl}\\s*$`, 'i');
    cleanText = cleanText.replace(trailingRegex, '').trim();

    // Also strip if cleanText ends with the absolute version of actionUrl
    const absUrl = toAbsoluteUrl(actionUrl, options?.baseUrl || undefined);
    if (absUrl && absUrl !== actionUrl) {
      const escapedAbs = absUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const trailingAbsRegex = new RegExp(`(?:\\r?\\n\\r?\\n)?${escapedAbs}\\s*$`, 'i');
      cleanText = cleanText.replace(trailingAbsRegex, '').trim();
    }
  }

  const escapedBody = linkifyEscapedText(escapeHtml(cleanText)).replace(/\r?\n/g, '<br />');

  const finalActionUrl = actionUrl ? toAbsoluteUrl(actionUrl, options?.baseUrl || undefined) : '';
  const finalActionText = actionUrl
    ? options?.actionText?.trim() || resolveActionText(actionUrl)
    : '';

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.95em;line-height:160%;color:#18181b;word-break:break-word;">
              ${escapedBody}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  return renderBaseEmailLayout({
    title: title || 'Notification',
    preheader: cleanText.slice(0, 140),
    heading: title || undefined,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: finalActionUrl
      ? {
          label: finalActionText,
          url: finalActionUrl,
        }
      : undefined,
  });
}

/**
 * Fetches a template by ID from the Resend API with in-memory caching.
 */
export async function fetchResendTemplate(
  resendTemplateId: string,
  apiKey?: string,
): Promise<ResendTemplateDetails | null> {
  const key = apiKey || Deno.env.get('RESEND_API_KEY');
  if (!key) {
    console.warn('[fetchResendTemplate] Missing RESEND_API_KEY');
    return null;
  }

  if (templateCache.has(resendTemplateId)) {
    return templateCache.get(resendTemplateId) ?? null;
  }

  try {
    const response = await fetch(`https://api.resend.com/templates/${resendTemplateId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'User-Agent': 'WelcomeHub/1.0',
      },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(
        `[fetchResendTemplate] Failed to fetch template ${resendTemplateId}: HTTP ${response.status}`,
        errorText,
      );
      templateCache.set(resendTemplateId, null);
      return null;
    }

    const resJson: unknown = await response.json().catch(() => null);
    if (!resJson || typeof resJson !== 'object') {
      console.warn(
        `[fetchResendTemplate] Unexpected response payload for template ${resendTemplateId}`,
      );
      templateCache.set(resendTemplateId, null);
      return null;
    }

    const data: ResendTemplateDetails =
      'data' in resJson && resJson.data && typeof resJson.data === 'object'
        ? (resJson.data as ResendTemplateDetails)
        : (resJson as ResendTemplateDetails);

    templateCache.set(resendTemplateId, data);
    return data;
  } catch (error) {
    console.warn(
      `[fetchResendTemplate] Network error fetching template ${resendTemplateId}:`,
      error,
    );
    templateCache.set(resendTemplateId, null);
    return null;
  }
}

/**
 * Formats an array of key highlights into an HTML list (<ul><li>...</li></ul>)
 * for passing as a parameter to Resend email templates.
 */
export function formatKeyHighlightsHtml(highlights: string[]): string {
  if (!highlights || highlights.length === 0) return '';
  const items = highlights
    .map((h) => `<li style="margin-bottom: 6px; color: #334155;">${escapeHtml(h)}</li>`)
    .join('');
  return `<ul style="margin: 0; padding-left: 20px; line-height: 1.5;">${items}</ul>`;
}

export interface SundayDebriefEmailTextParams {
  sundayDate: string;
  turnupRate: number;
  peakSlot: string;
  totalCommitted: number;
  totalPresent: number;
  totalWalkIns: number;
  uniqueVolunteers?: number;
  summary: string;
  keyHighlights: string[];
  actionUrl: string;
}

/**
 * Formats plain text version of Sunday Executive Debrief for email fallback.
 */
export function formatSundayDebriefEmailText(params: SundayDebriefEmailTextParams): string {
  const highlightsList = params.keyHighlights.map((h) => `• ${h}`).join('\n');
  const uniqueStr =
    params.uniqueVolunteers !== undefined ? ` | Unique Volunteers: ${params.uniqueVolunteers}` : '';
  return `CCF Welcome Center — Sunday Executive Debrief (${params.sundayDate})
Turn-up Rate: ${params.turnupRate}% | Peak: ${params.peakSlot}${uniqueStr}
Present: ${params.totalPresent} / ${params.totalCommitted} | Walk-ins: +${params.totalWalkIns}

${params.summary}

Executive Highlights:
${highlightsList}

View the full debrief in the Services Dashboard:
${params.actionUrl}
`;
}
