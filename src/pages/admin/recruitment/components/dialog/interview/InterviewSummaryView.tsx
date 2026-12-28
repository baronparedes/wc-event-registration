import { useState } from 'react';

import { Calendar, ClipboardCheck, ExternalLink, MessageSquare, User } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

import { Badge, Button, ButtonGroup } from '@/components/ui';
import { toRoute } from '@/config/constants';
import {
  type InterviewRecommendation,
  type InterviewTemplateConfig,
  type RecruitmentApplication,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
  getInterviewChecklistSummary,
  resolveInterviewTemplate,
} from '@/lib/domain/recruitment';

const RECOMMENDATION_BADGE_MAP: Record<
  InterviewRecommendation,
  { label: string; variant: 'default' | 'accent' | 'destructive' }
> = {
  recommended: { label: 'Recommended', variant: 'default' },
  needs_follow_up: { label: 'Needs Follow-up', variant: 'accent' },
  not_recommended: { label: 'Not Recommended', variant: 'destructive' },
};

export interface InterviewSummaryViewProps {
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  interviewSheets?: RecruitmentInterviewSheet[];
  interviewTemplate?: InterviewTemplateConfig | null;
  canEdit?: boolean;
}

export function InterviewSummaryView({
  application,
  transactions,
  interviewSheets = [],
  interviewTemplate,
  canEdit = false,
}: InterviewSummaryViewProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const attemptNumbers = Array.from(
    new Set([
      ...transactions.filter((t) => t.step_number === 2).map((t) => t.attempt_number),
      ...interviewSheets.map((s) => s.attempt_number),
      1,
    ]),
  ).sort((a, b) => b - a);

  const [selectedAttempt, setSelectedAttempt] = useState<number>(attemptNumbers[0] ?? 1);
  const currentSheet = interviewSheets.find((s) => s.attempt_number === selectedAttempt);

  const effectiveTemplate = resolveInterviewTemplate(
    currentSheet?.status === 'submitted' && currentSheet.template_snapshot
      ? currentSheet.template_snapshot
      : interviewTemplate,
  );
  const summary = getInterviewChecklistSummary(currentSheet, effectiveTemplate.checklist_items);
  const effectiveRole = application.confirmed_role ?? application.desired_role;

  const handleLaunchWizard = () => {
    navigate(toRoute('recruitmentInterview', { applicationId: application.id }), {
      state: { returnTo: `${location.pathname}${location.search}` },
    });
  };

  let statusBadge: { label: string; variant: 'default' | 'accent' | 'secondary' } = {
    label: 'Not Started',
    variant: 'secondary',
  };
  if (currentSheet?.status === 'submitted') {
    statusBadge = { label: 'Submitted', variant: 'default' };
  } else if (currentSheet?.status === 'draft') {
    statusBadge = { label: 'Draft Saved', variant: 'accent' };
  }

  let launchButtonLabel = 'Open Interview Page';
  if (canEdit) {
    launchButtonLabel = currentSheet ? 'Edit Interview' : 'Start Interview';
  }

  return (
    <div className="space-y-4">
      {/* Header Summary + Launch Wizard CTA */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <h3 className="font-heading text-sm font-bold text-text">Interview Evaluation</h3>
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            {currentSheet?.recommendation && (
              <Badge variant={RECOMMENDATION_BADGE_MAP[currentSheet.recommendation].variant}>
                {RECOMMENDATION_BADGE_MAP[currentSheet.recommendation].label}
              </Badge>
            )}
          </div>
          {currentSheet && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              {currentSheet.interviewer_name && (
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  {currentSheet.interviewer_name}
                </span>
              )}
              {currentSheet.interview_date && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {new Date(currentSheet.interview_date).toLocaleDateString()}
                </span>
              )}
              <span>
                Checklist: <strong className="text-text">{summary.yesCount} Yes</strong> /{' '}
                {summary.totalCount}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {attemptNumbers.length > 1 && (
            <ButtonGroup<string>
              size="sm"
              value={String(selectedAttempt)}
              onChange={(val) => setSelectedAttempt(Number(val))}
              options={attemptNumbers.map((num) => ({
                value: String(num),
                label: `Attempt #${num}`,
              }))}
            />
          )}
          <Button
            type="button"
            size="sm"
            variant={canEdit ? 'default' : 'outline'}
            onClick={handleLaunchWizard}
            className="w-full sm:w-auto"
          >
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {launchButtonLabel}
          </Button>
        </div>
      </div>

      {/* Empty State */}
      {!currentSheet ? (
        <div className="rounded-2xl border border-dashed border-border bg-background p-8 text-center">
          <p className="text-sm font-semibold text-text">No interview evaluation recorded yet</p>
          <p className="mt-1 text-xs text-muted">
            Launch the dedicated 4-step Interview Wizard to walk through the checklist, questions,
            and recommendation during the live interview.
          </p>
        </div>
      ) : (
        <>
          {/* Overall Remarks */}
          {currentSheet.overall_remarks && (
            <div className="rounded-2xl border border-border bg-surface p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Overall Remarks</span>
              </div>
              <p className="text-xs text-muted whitespace-pre-wrap">
                {currentSheet.overall_remarks}
              </p>
            </div>
          )}

          {/* Read-Only Checklist Breakdown */}
          <div className="rounded-2xl border border-border bg-surface p-4 space-y-2.5">
            <h4 className="font-heading text-xs font-bold uppercase tracking-wide text-muted">
              Requirement Checklist ({summary.yesCount} Yes · {summary.noCount} No)
            </h4>
            <div className="divide-y divide-border/60">
              {effectiveTemplate.checklist_items
                .filter((item) => item.is_active)
                .sort((a, b) => a.display_order - b.display_order)
                .map((item) => {
                  const res = currentSheet.checklist_responses?.[item.item_key];
                  return (
                    <div
                      key={item.item_key}
                      className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-text">{item.label}</p>
                        {res?.remarks && (
                          <p className="mt-0.5 text-xs text-muted">Remarks: {res.remarks}</p>
                        )}
                      </div>
                      <div className="shrink-0">
                        {res?.answer === 'yes' && <Badge variant="default">Yes</Badge>}
                        {res?.answer === 'no' && <Badge variant="destructive">No</Badge>}
                        {!res?.answer && <Badge variant="outline">Unanswered</Badge>}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Read-Only Question Responses */}
          <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
            <h4 className="font-heading text-xs font-bold uppercase tracking-wide text-muted">
              Interview Question Notes
            </h4>
            <div className="space-y-3">
              {effectiveTemplate.interview_questions
                .filter((q) => q.is_active)
                .sort((a, b) => a.display_order - b.display_order)
                .map((q) => {
                  const isRoleRestricted = Boolean(q.roles_only && q.roles_only.length > 0);
                  const matchesRole =
                    !isRoleRestricted || Boolean(q.roles_only?.includes(effectiveRole));
                  if (
                    isRoleRestricted &&
                    !matchesRole &&
                    !currentSheet.show_role_specific_sections
                  ) {
                    return null;
                  }

                  const res = currentSheet.question_responses?.[q.question_key];
                  const methods = res?.selected_methods ?? [];

                  return (
                    <div
                      key={q.question_key}
                      className="rounded-xl border border-border/70 bg-background p-3 space-y-1.5"
                    >
                      <p className="text-xs font-semibold text-text">{q.prompt}</p>
                      {methods.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {methods.map((m) => (
                            <Badge key={m} variant="accent" className="text-[10px]">
                              {m}
                            </Badge>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-muted whitespace-pre-wrap">
                        {res?.notes?.trim() ? res.notes : 'No notes recorded.'}
                      </p>
                    </div>
                  );
                })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
