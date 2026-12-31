import type { SupabaseClient } from '@supabase/supabase-js';

import { getGoogleAiApiKey, getGoogleAiModel } from '@/shared/ai.ts';
import type { Database, Json } from '@/shared/database.types.ts';

import { collectPipelineSnapshot } from './collector.ts';
import { type GenerateAgentPlanFn, planRecruitmentProposals } from './planner.ts';
import type { RunRecruitmentAgentPayload } from './types.ts';

export class AgentNotConfiguredError extends Error {
  constructor(message = 'Hub AI Recruitment Agent is not configured (missing Google AI API key)') {
    super(message);
    this.name = 'AgentNotConfiguredError';
  }
}

export interface ExecuteRecruitmentAgentScanParams {
  supabase: SupabaseClient<Database>;
  triggeredBy: string | null;
  payload: RunRecruitmentAgentPayload;
  apiKey?: string;
  model?: string;
  generateFn?: GenerateAgentPlanFn;
  now?: Date;
}

export interface ExecuteRecruitmentAgentScanResult {
  run: Database['public']['Tables']['recruitment_agent_runs']['Row'];
  proposals: Database['public']['Tables']['recruitment_agent_proposals']['Row'][];
}

export async function executeRecruitmentAgentScan(
  params: ExecuteRecruitmentAgentScanParams,
): Promise<ExecuteRecruitmentAgentScanResult> {
  const {
    supabase,
    triggeredBy,
    payload,
    apiKey = getGoogleAiApiKey(),
    model = getGoogleAiModel(),
    generateFn,
    now = new Date(),
  } = params;

  if (!apiKey) {
    throw new AgentNotConfiguredError();
  }

  const scopeFilters: Json = {
    ...(payload.category ? { category: payload.category } : {}),
    ...(payload.stepNumber ? { stepNumber: payload.stepNumber } : {}),
    ...(payload.role ? { role: payload.role } : {}),
    ...(payload.applicationId ? { applicationId: payload.applicationId } : {}),
    ...(payload.focusPrompt ? { focusPrompt: payload.focusPrompt } : {}),
  };

  const { data: createdRun, error: runInsertError } = await supabase
    .from('recruitment_agent_runs')
    .insert({
      triggered_by: triggeredBy,
      trigger_source: payload.triggerSource,
      scope_filters: scopeFilters,
      status: 'running',
      model_name: model,
    })
    .select('*')
    .single();

  if (runInsertError || !createdRun) {
    throw new Error(
      `Failed to initialize agent run: ${runInsertError?.message ?? 'unknown error'}`,
    );
  }

  try {
    const snapshot = await collectPipelineSnapshot(
      supabase,
      {
        stepNumber: payload.stepNumber,
        role: payload.role,
        applicationId: payload.applicationId,
      },
      now,
    );

    const { executiveSummary, proposals: validatedProposals } = await planRecruitmentProposals({
      snapshot,
      filters: {
        category: payload.category,
        stepNumber: payload.stepNumber,
        role: payload.role,
        focusPrompt: payload.focusPrompt,
      },
      apiKey,
      model,
      generateFn,
    });

    // Supersede any existing pending proposals that match the new dedupe keys
    if (validatedProposals.length > 0) {
      const dedupeKeys = validatedProposals.map((p) => p.dedupe_key);
      await supabase
        .from('recruitment_agent_proposals')
        .update({
          status: 'superseded',
          updated_at: new Date().toISOString(),
        })
        .eq('status', 'pending')
        .in('dedupe_key', dedupeKeys);
    }

    let insertedProposals: Database['public']['Tables']['recruitment_agent_proposals']['Row'][] =
      [];
    if (validatedProposals.length > 0) {
      const rowsToInsert: Database['public']['Tables']['recruitment_agent_proposals']['Insert'][] =
        validatedProposals.map((p) => ({
          run_id: createdRun.id,
          application_id: p.application_id,
          category: p.category,
          action_type: p.action_type,
          priority: p.priority,
          status: 'pending',
          title: p.title,
          rationale: p.rationale,
          proposed_payload: p.proposed_payload as unknown as Json,
          dedupe_key: p.dedupe_key,
          required_permission: p.required_permission,
        }));

      const { data: inserted, error: insertError } = await supabase
        .from('recruitment_agent_proposals')
        .insert(rowsToInsert)
        .select('*');

      if (insertError) {
        throw new Error(`Failed to persist agent proposals: ${insertError.message}`);
      }
      insertedProposals = inserted ?? [];
    }

    const { data: completedRun, error: updateRunError } = await supabase
      .from('recruitment_agent_runs')
      .update({
        status: 'completed',
        executive_summary: executiveSummary,
        applicants_scanned: snapshot.total_active_applicants,
        proposals_created: insertedProposals.length,
        completed_at: new Date().toISOString(),
      })
      .eq('id', createdRun.id)
      .select('*')
      .single();

    if (updateRunError || !completedRun) {
      throw new Error(
        `Failed to finalize agent run: ${updateRunError?.message ?? 'unknown error'}`,
      );
    }

    return {
      run: completedRun,
      proposals: insertedProposals,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected agent error';
    await supabase
      .from('recruitment_agent_runs')
      .update({
        status: 'failed',
        error_message: message,
        completed_at: new Date().toISOString(),
      })
      .eq('id', createdRun.id);
    throw err;
  }
}
