import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateText } from 'ai';

import { getGoogleAiApiKey, getGoogleAiModel } from '@/shared/ai.ts';
import type { Database, Json } from '@/shared/database.types.ts';

import {
  type RawRecruitmentBriefData,
  getSystemPrompt,
  getUserPrompt,
  parseBriefResponse,
  sanitizeRecruitmentContext,
} from './prompt.ts';
import {
  type RecruitmentBriefMode,
  type RecruitmentBriefResult,
  type SanitizedRecruitmentContext,
  recruitmentBriefSchema,
} from './types.ts';

export class AiBriefNotConfiguredError extends Error {
  constructor(message = 'AI brief service is not configured') {
    super(message);
    this.name = 'AiBriefNotConfiguredError';
  }
}

export class RecruitmentApplicationNotFoundError extends Error {
  constructor(message = 'Recruitment application not found') {
    super(message);
    this.name = 'RecruitmentApplicationNotFoundError';
  }
}

export type GenerateBriefTextFn = (params: {
  system: string;
  prompt: string;
  model: string;
  apiKey: string;
}) => Promise<{ text: string; finishReason?: string; usage?: unknown }>;

export interface GetOrGenerateRecruitmentBriefParams {
  supabase: SupabaseClient<Database>;
  applicationId: string;
  mode: RecruitmentBriefMode;
  forceRefresh?: boolean;
  readOnly?: boolean;
  generatedBy?: string | null;
  requestId?: string;
  apiKey?: string;
  model?: string;
  application?: RawRecruitmentBriefData['application'];
  transactions?: RawRecruitmentBriefData['transactions'];
  generateFn?: GenerateBriefTextFn;
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Computes a deterministic SHA-256 hex digest over the sanitized recruitment context.
 */
export async function computeSourceHash(context: SanitizedRecruitmentContext): Promise<string> {
  const canonicalJson = JSON.stringify(canonicalizeValue(context));
  const encoded = new TextEncoder().encode(canonicalJson);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function defaultGenerateBriefText(params: {
  system: string;
  prompt: string;
  model: string;
  apiKey: string;
}): Promise<{ text: string; finishReason?: string; usage?: unknown }> {
  const google = createGoogleGenerativeAI({ apiKey: params.apiKey });
  const result = await generateText({
    model: google(params.model),
    system: params.system,
    prompt: params.prompt,
  });
  return {
    text: result.text,
    finishReason: result.finishReason,
    usage: result.usage,
  };
}

/**
 * Retrieves a cached recruitment AI brief if available and not force-refreshed,
 * or generates and persists a fresh brief via Gemini.
 */
export async function getOrGenerateRecruitmentBrief(
  params: GetOrGenerateRecruitmentBriefParams,
): Promise<RecruitmentBriefResult> {
  const {
    supabase,
    applicationId,
    mode,
    forceRefresh = false,
    readOnly = false,
    generatedBy = null,
    requestId,
    generateFn,
  } = params;

  const startTime = performance.now();

  let application = params.application;
  let transactions = params.transactions;

  if (!application || !transactions) {
    const [appRes, txRes] = await Promise.all([
      application
        ? Promise.resolve({ data: application, error: null })
        : supabase
            .from('recruitment_applications')
            .select(
              'id, application_type, status, current_step, desired_role, confirmed_role, source_member_role, life_stage, gender, vmt_registered, full_name, first_name, last_name, middle_name, nickname, email, phone, dgroup_approval_id, service_commitments, spiritual_background, dgroup_info, survey_answers, survey_score, survey_total',
            )
            .eq('id', applicationId)
            .maybeSingle(),
      transactions
        ? Promise.resolve({ data: transactions, error: null })
        : supabase
            .from('recruitment_pipeline_transactions')
            .select('step_number, step_key, attempt_number, status, notes, created_at')
            .eq('application_id', applicationId)
            .order('created_at', { ascending: false }),
    ]);

    if (appRes.error || !appRes.data) {
      throw new RecruitmentApplicationNotFoundError();
    }

    application = appRes.data;
    transactions = txRes.data ?? [];
  }

  const [
    stepNotesResult,
    interviewSheetsResult,
    evaluationSheetsResult,
    settingsResult,
    endorsementResult,
    cachedBriefResult,
  ] = await Promise.all([
    supabase
      .from('recruitment_step_notes')
      .select('step_number, author_role, content, created_at')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: true }),
    supabase
      .from('recruitment_interview_sheets')
      .select(
        'attempt_number, status, recommendation, overall_remarks, checklist_responses, question_responses',
      )
      .eq('application_id', applicationId)
      .order('attempt_number', { ascending: false }),
    supabase
      .from('recruitment_evaluation_sheets')
      .select(
        'attempt_number, role, status, computed_rating, computed_recommendation, recommendation, comments, rated_items_count',
      )
      .eq('application_id', applicationId)
      .order('attempt_number', { ascending: false }),
    supabase.from('app_settings').select('value').eq('key', 'recruitment').maybeSingle(),
    application.dgroup_approval_id
      ? supabase
          .from('approval_requests')
          .select('status, decision_notes, metadata')
          .eq('id', application.dgroup_approval_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('recruitment_ai_briefs')
      .select('brief_data, source_hash, generated_at')
      .eq('application_id', applicationId)
      .eq('mode', mode)
      .maybeSingle(),
  ]);

  const sanitizedContext = sanitizeRecruitmentContext({
    application,
    transactions,
    stepNotes: stepNotesResult.data ?? [],
    interviewSheets: interviewSheetsResult.data ?? [],
    evaluationSheets: evaluationSheetsResult.data ?? [],
    endorsement: endorsementResult.data ?? null,
    recruitmentSettings: settingsResult.data?.value ?? null,
  });

  const currentHash = await computeSourceHash(sanitizedContext);

  const cachedRow = cachedBriefResult.data;
  if (cachedRow && !forceRefresh) {
    const parsed = recruitmentBriefSchema.safeParse(cachedRow.brief_data);
    if (parsed.success && parsed.data.mode === mode) {
      return {
        brief: parsed.data,
        cached: true,
        isStale: cachedRow.source_hash !== currentHash,
      };
    }
  }

  if (readOnly) {
    return {
      brief: null,
      cached: false,
      isStale: false,
    };
  }

  const apiKey = params.apiKey ?? getGoogleAiApiKey();
  const model = params.model ?? getGoogleAiModel();

  if (!apiKey && !generateFn) {
    throw new AiBriefNotConfiguredError();
  }

  const systemPrompt = getSystemPrompt(mode);
  const userPrompt = getUserPrompt(mode, sanitizedContext);

  console.log('[generate-recruitment-brief] Requesting Gemini brief', {
    requestId,
    model,
    mode,
    applicationId,
    forceRefresh,
  });

  const invokeGenerate = generateFn ?? defaultGenerateBriefText;
  const result = await invokeGenerate({
    system: systemPrompt,
    prompt: userPrompt,
    model,
    apiKey: apiKey ?? '',
  });

  const durationMs = Math.round(performance.now() - startTime);
  console.log('[generate-recruitment-brief] Brief generated successfully', {
    requestId,
    durationMs,
    mode,
    finishReason: result.finishReason,
    usage: result.usage,
  });

  const nowIso = new Date().toISOString();
  const brief = parseBriefResponse(mode, result.text, nowIso);

  const { error: upsertError } = await supabase.from('recruitment_ai_briefs').upsert(
    {
      application_id: applicationId,
      mode,
      brief_data: brief as unknown as Json,
      source_hash: currentHash,
      generated_by: generatedBy,
      generated_at: brief.generatedAt,
      updated_at: nowIso,
    },
    { onConflict: 'application_id,mode' },
  );

  if (upsertError) {
    console.warn('[generate-recruitment-brief] Failed to persist AI brief cache', {
      requestId,
      applicationId,
      mode,
      error: upsertError.message,
    });
  }

  return {
    brief,
    cached: false,
    isStale: false,
  };
}
