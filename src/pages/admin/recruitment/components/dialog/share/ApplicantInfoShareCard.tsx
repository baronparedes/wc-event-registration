import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  PhoneCall,
  ShieldCheck,
  SkipForward,
  User,
  Users,
  XCircle,
} from 'lucide-react';

import { Avatar, Badge, BrandAvatar } from '@/components/ui';
import { LEGAL_CONFIG } from '@/config/constants';
import {
  type ApplicantCommitments,
  RECRUITMENT_STEPS,
  type RecruitmentApplication,
  type RecruitmentApplicationDetail,
  type RecruitmentBrief,
  type RecruitmentPipelineTransaction,
  type SurveyQuestionItem,
  calculateAge,
} from '@/lib/domain/recruitment';

export interface ApplicantInfoShareSections {
  emergencyContact: boolean;
  pipelineProgress: boolean;
  surveySummary: boolean;
  hubAiBrief?: boolean;
}

export interface ApplicantInfoShareCardProps {
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'];
  surveyQuestions?: SurveyQuestionItem[];
  aiBrief?: RecruitmentBrief | null;
  sections: ApplicantInfoShareSections;
  /** When true, adapts width to 100% for print output instead of fixed export pixel width. */
  fluidWidth?: boolean;
}

const BRIEF_MODE_TITLES = {
  interview_prep: 'Hub AI Interview Prep Brief',
  evaluation_prep: 'Hub AI Evaluation Prep Brief',
  deployment_handoff: 'Hub AI Deployment Handoff Brief',
} as const;

const EXPORT_WIDTH_PX = 920;

const SUNDAY_ORDINAL_LABELS: Array<{ key: keyof ApplicantCommitments; label: string }> = [
  { key: 'first_sunday', label: '1st Sun' },
  { key: 'second_sunday', label: '2nd Sun' },
  { key: 'third_sunday', label: '3rd Sun' },
  { key: 'fourth_sunday', label: '4th Sun' },
  { key: 'fifth_sunday', label: '5th Sun' },
];

type StepDisplayState = 'completed' | 'scheduled' | 'current' | 'skipped' | 'pending';

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShortDateTime(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getLatestStepTransaction(
  transactions: RecruitmentPipelineTransaction[],
  stepNumber: number,
): RecruitmentPipelineTransaction | undefined {
  let latest: RecruitmentPipelineTransaction | undefined;
  for (const tx of transactions) {
    if (tx.step_number !== stepNumber) continue;
    if (!latest || tx.created_at > latest.created_at) {
      latest = tx;
    }
  }
  return latest;
}

function getEndorsementStatus(
  application: RecruitmentApplication,
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'],
): { label: string; variant: 'default' | 'destructive' | 'secondary' } {
  const isEndorsed =
    endorsement?.status === 'approved' ||
    application.dgroup_approval_status === 'approved' ||
    Boolean(application.dgroup_approval_id && endorsement?.attestation_answers);
  const isDeclined =
    endorsement?.status === 'rejected' || application.dgroup_approval_status === 'rejected';

  if (isEndorsed) return { label: 'Endorsed', variant: 'default' };
  if (isDeclined) return { label: 'Endorsement Declined', variant: 'destructive' };
  return { label: 'Pending Leader Review', variant: 'secondary' };
}

function getApplicationStatusBadge(status: RecruitmentApplication['status']): {
  label: string;
  variant: 'default' | 'secondary' | 'destructive' | 'accent' | 'outline';
} {
  switch (status) {
    case 'deployed':
      return { label: 'Deployed', variant: 'default' };
    case 'archived':
      return { label: 'Archived', variant: 'destructive' };
    case 'declined':
      return { label: 'Declined', variant: 'destructive' };
    case 'withdrawn':
      return { label: 'Withdrawn', variant: 'outline' };
    case 'on_hold':
      return { label: 'On Hold', variant: 'secondary' };
    default:
      return { label: 'Active', variant: 'accent' };
  }
}

function resolveStepDisplayState(
  application: RecruitmentApplication,
  stepNumber: number,
  latestTx: RecruitmentPipelineTransaction | undefined,
): StepDisplayState {
  const role = application.confirmed_role ?? application.desired_role;
  const isSkippedOnboarding =
    stepNumber === 6 &&
    role !== 'Prayer Coach' &&
    (application.current_step > 6 ||
      application.status === 'deployed' ||
      latestTx?.status === 'skipped');

  if (latestTx?.status === 'skipped' || isSkippedOnboarding) {
    return 'skipped';
  }
  if (
    application.status === 'deployed' ||
    application.current_step > stepNumber ||
    latestTx?.status === 'completed'
  ) {
    return 'completed';
  }
  if (latestTx?.status === 'scheduled') {
    return 'scheduled';
  }
  if (application.current_step === stepNumber) {
    return 'current';
  }
  return 'pending';
}

function getStepStateLabel(state: StepDisplayState): string {
  switch (state) {
    case 'completed':
      return 'Completed';
    case 'scheduled':
      return 'Scheduled';
    case 'current':
      return 'In Progress';
    case 'skipped':
      return 'Skipped';
    default:
      return 'Pending';
  }
}

function getStepCardClassName(state: StepDisplayState): string {
  if (state === 'completed') {
    return 'border-border bg-surface-subtle/60';
  }
  if (state === 'current' || state === 'scheduled') {
    return 'border-primary/40 bg-primary/5';
  }
  return 'border-border/70 bg-surface';
}

export function ApplicantInfoShareCard({
  application,
  transactions,
  endorsement,
  surveyQuestions = [],
  aiBrief = null,
  sections,
  fluidWidth = false,
}: ApplicantInfoShareCardProps) {
  const age = calculateAge(application.date_of_birth);
  const role = application.confirmed_role ?? application.desired_role;
  const currentStepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === application.current_step);
  const statusBadge = getApplicationStatusBadge(application.status);
  const endorsementStatus = getEndorsementStatus(application, endorsement);

  const scorePercent =
    application.survey_total > 0
      ? Math.round((application.survey_score / application.survey_total) * 100)
      : 0;
  const isSurveyAligned = application.survey_total > 0 && scorePercent >= 80;
  const incorrectQuestions = surveyQuestions
    .map((question, index) => ({
      question,
      questionNumber: index + 1,
      applicantAnswer: application.survey_answers[question.field_key],
    }))
    .filter(({ question, applicantAnswer }) => applicantAnswer !== question.correct_answer);

  const configuredCommitments = SUNDAY_ORDINAL_LABELS.map(({ key, label }) => ({
    key,
    label,
    slots: application.service_commitments?.[key] ?? [],
  })).filter((entry) => entry.slots.length > 0);

  const generatedDate = formatShortDate(new Date().toISOString()) ?? '';
  const appliedDate = formatShortDate(application.created_at);

  const containerStyle = fluidWidth
    ? undefined
    : {
        width: `${EXPORT_WIDTH_PX}px`,
        minWidth: `${EXPORT_WIDTH_PX}px`,
        maxWidth: `${EXPORT_WIDTH_PX}px`,
      };

  return (
    <div
      style={containerStyle}
      className={
        fluidWidth
          ? 'w-full box-border bg-surface p-3 text-text print:p-0'
          : 'w-[920px] min-w-[920px] max-w-[920px] shrink-0 box-border bg-surface p-6 text-text'
      }
    >
      {/* Top Brand Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border pb-2.5">
        <div className="flex items-center gap-2.5">
          <BrandAvatar size="sm" alt={LEGAL_CONFIG.appName} />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted leading-tight">
              {LEGAL_CONFIG.appName}
            </p>
            <h1 className="font-heading text-lg font-extrabold tracking-tight text-text leading-tight">
              Applicant Information Sheet
            </h1>
          </div>
        </div>
        <div className="text-right text-[11px] text-muted">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {application.application_type === 'reactivation_orientation' && (
              <Badge variant="accent">Reactivation · Orientation</Badge>
            )}
            {application.application_type === 'reactivation_full' && (
              <Badge variant="secondary">Reactivation · Full</Badge>
            )}
            {application.application_type === 'role_upgrade' && (
              <Badge variant="accent">Dual Role</Badge>
            )}
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          </div>
          <p className="mt-0.5 text-[10px] text-muted">
            Generated {generatedDate}
            {appliedDate ? ` · Applied ${appliedDate}` : ''}
          </p>
        </div>
      </div>

      {/* Applicant Identity Banner */}
      <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5 print-avoid-break">
        <Avatar
          name={application.full_name}
          avatarObjectKey={application.avatar_object_key}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="font-heading text-base font-bold text-text leading-tight">
              {application.full_name}
              {application.nickname ? ` (${application.nickname})` : ''}
            </h2>
            <Badge variant="outline">{role}</Badge>
            {application.status !== 'archived' && (
              <Badge variant="secondary">
                Step {application.current_step}: {currentStepMeta?.shortLabel ?? 'In Pipeline'}
              </Badge>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted">
            {application.email && <span>{application.email}</span>}
            {application.phone && <span>{application.phone}</span>}
            {application.confirmed_role &&
              application.confirmed_role !== application.desired_role && (
                <span>Desired Role: {application.desired_role}</span>
              )}
          </div>
        </div>
      </div>

      {/* Core Profile Details */}
      <div className="mt-3 space-y-2.5 text-[11px] leading-snug">
        {/* Demographics & Work */}
        <section className="rounded-lg border border-border bg-surface px-3 py-2.5 print-avoid-break">
          <div className="mb-1.5 flex items-center gap-1.5 border-b border-border pb-1">
            <User className="h-3.5 w-3.5 text-muted" />
            <h3 className="font-heading text-xs font-bold text-text">Demographics & Work</h3>
          </div>
          <div className="grid grid-cols-4 gap-x-3 gap-y-1.5">
            <div>
              <span className="text-[10px] text-muted">Date of Birth</span>
              <p className="font-semibold text-text">
                {application.date_of_birth} ({age ?? '—'} yrs)
              </p>
            </div>
            <div>
              <span className="text-[10px] text-muted">Gender</span>
              <p className="font-semibold text-text">{application.gender}</p>
            </div>
            <div>
              <span className="text-[10px] text-muted">Life Stage</span>
              <p className="font-semibold text-text">{application.life_stage}</p>
            </div>
            <div>
              <span className="text-[10px] text-muted">Occupation</span>
              <p className="font-semibold text-text">
                {application.personal_details.occupation || '—'}
              </p>
            </div>
            {application.personal_details.company_name && (
              <div className="col-span-2">
                <span className="text-[10px] text-muted">Company</span>
                <p className="font-semibold text-text">
                  {application.personal_details.company_name}
                </p>
              </div>
            )}
            {application.personal_details.wedding_anniversary && (
              <div className="col-span-2">
                <span className="text-[10px] text-muted">Wedding Anniversary</span>
                <p className="font-semibold text-text">
                  {application.personal_details.wedding_anniversary}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Optional: Emergency Contact */}
        {sections.emergencyContact && (
          <section className="rounded-lg border border-border bg-surface px-3 py-2 print-avoid-break">
            <div className="mb-1.5 flex items-center gap-1.5 border-b border-border pb-1">
              <PhoneCall className="h-3.5 w-3.5 text-muted" />
              <h3 className="font-heading text-xs font-bold text-text">Emergency Contact</h3>
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-1">
              <div>
                <span className="text-[10px] text-muted">Contact Name</span>
                <p className="font-semibold text-text">
                  {application.emergency_contact.name || '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-muted">Mobile Number</span>
                <p className="font-semibold text-text">
                  {application.emergency_contact.phone || '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-muted">Relationship</span>
                <p className="font-semibold text-text">
                  {application.emergency_contact.relation || '—'}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Spiritual Background & GLC + DGroup Side-by-Side Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <section className="rounded-lg border border-border bg-surface px-3 py-2.5 print-avoid-break">
            <div className="mb-1.5 flex items-center gap-1.5 border-b border-border pb-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <h3 className="font-heading text-xs font-bold text-text">
                Spiritual Background & GLC
              </h3>
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-1.5">
              <div>
                <span className="text-[10px] text-muted">CCF Since</span>
                <p className="font-semibold text-text">
                  {application.spiritual_background.ccf_member_since || '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-muted">GLC 1</span>
                <p className="font-semibold text-text">
                  {application.spiritual_background.glc1_status}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-muted">GLC 2</span>
                <p className="font-semibold text-text">
                  {application.spiritual_background.glc2_status}
                </p>
              </div>
              {application.spiritual_background.other_ministries && (
                <div className="col-span-3">
                  <span className="text-[10px] text-muted">Other Ministries</span>
                  <p className="font-semibold text-text">
                    {application.spiritual_background.other_ministries}
                  </p>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface px-3 py-2.5 print-avoid-break">
            <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-border pb-1">
              <div className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-muted" />
                <h3 className="font-heading text-xs font-bold text-text">DGroup & Leader</h3>
              </div>
              <Badge variant={endorsementStatus.variant}>{endorsementStatus.label}</Badge>
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-1.5">
              <div>
                <span className="text-[10px] text-muted">Constant</span>
                <p className="font-semibold text-text">
                  {application.dgroup_info.is_constant_attendee ? 'Yes' : 'No'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-muted">Member Since</span>
                <p className="font-semibold text-text">
                  {application.dgroup_info.member_since || '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-muted">DGroup Leader</span>
                <p className="font-semibold text-text">
                  {application.dgroup_info.is_dgroup_leader ? 'Yes' : 'No'}
                </p>
              </div>
              <div className="col-span-3">
                <span className="text-[10px] text-muted">Leader</span>
                <p className="font-semibold text-text">
                  {[
                    application.dgroup_info.leader_name,
                    application.dgroup_info.leader_email,
                    application.dgroup_info.leader_phone,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Optional: Biblical Survey Summary & Mistakes */}
        {sections.surveySummary && (
          <section className="rounded-lg border border-border bg-surface px-3 py-2.5">
            <div className="flex items-center justify-between gap-3 print-avoid-break">
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                <h3 className="font-heading text-xs font-bold text-text">
                  Biblical Survey Summary
                </h3>
              </div>
              {application.survey_total > 0 ? (
                <div className="flex items-center gap-2">
                  <span className="font-heading text-sm font-bold text-text">
                    {application.survey_score} / {application.survey_total}
                  </span>
                  <span className="text-[11px] font-semibold text-muted">({scorePercent}%)</span>
                  <Badge variant={isSurveyAligned ? 'default' : 'secondary'}>
                    {isSurveyAligned ? 'Aligned (≥ 80%)' : 'Review Recommended (< 80%)'}
                  </Badge>
                </div>
              ) : (
                <Badge variant="outline">Not Recorded</Badge>
              )}
            </div>

            {application.survey_total > 0 && surveyQuestions.length > 0 && (
              <div className="mt-2 border-t border-border pt-2">
                {incorrectQuestions.length === 0 ? (
                  <p className="flex items-center gap-1.5 text-[10.5px] font-medium text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    All surveyed questions answered correctly.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1 text-[10.5px] font-semibold text-danger">
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>Incorrect Responses ({incorrectQuestions.length})</span>
                    </div>
                    <div
                      className={
                        incorrectQuestions.length > 1 ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'
                      }
                    >
                      {incorrectQuestions.map(({ question, questionNumber, applicantAnswer }) => (
                        <div
                          key={question.id || question.field_key}
                          className="rounded-md border border-danger/25 bg-danger/5 px-2 py-1.5 print-avoid-break"
                        >
                          <div className="flex items-start gap-1.5">
                            <span className="shrink-0 rounded border border-danger/30 bg-surface px-1 py-0.5 font-mono text-[9.5px] font-bold leading-none text-danger">
                              Q{questionNumber}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[10.5px] font-semibold leading-tight text-text">
                                {question.label}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[10px]">
                                <span>
                                  <span className="text-muted">Applicant: </span>
                                  <span className="font-mono font-bold capitalize text-danger">
                                    {applicantAnswer || 'No response'}
                                  </span>
                                </span>
                                <span>
                                  <span className="text-muted">Expected: </span>
                                  <span className="font-mono font-bold capitalize text-text">
                                    {question.correct_answer}
                                  </span>
                                </span>
                              </div>
                              {question.explanation && (
                                <p className="mt-0.5 text-[9.5px] leading-tight text-muted">
                                  Note: {question.explanation}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Optional: 9-Step Pipeline Progress */}
        {sections.pipelineProgress && (
          <section className="rounded-lg border border-border bg-surface px-3 py-2.5 print-avoid-break">
            <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-border pb-1">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                <h3 className="font-heading text-xs font-bold text-text">
                  9-Step Recruitment Pipeline
                </h3>
              </div>
              <span className="text-[10px] font-semibold text-muted">
                Current: Step {application.current_step} of {RECRUITMENT_STEPS.length}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {RECRUITMENT_STEPS.map((step) => {
                const latestTx = getLatestStepTransaction(transactions, step.stepNumber);
                const state = resolveStepDisplayState(application, step.stepNumber, latestTx);
                const stateLabel = getStepStateLabel(state);
                const completedDate = formatShortDate(latestTx?.completed_at);
                const scheduledDate = formatShortDateTime(latestTx?.scheduled_at);

                return (
                  <div
                    key={step.key}
                    className={`rounded-md border px-2 py-1.5 ${getStepCardClassName(state)}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        {state === 'completed' && (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-primary" />
                        )}
                        {(state === 'scheduled' || state === 'current') && (
                          <Clock className="h-3 w-3 shrink-0 text-primary" />
                        )}
                        {state === 'skipped' && (
                          <SkipForward className="h-3 w-3 shrink-0 text-muted" />
                        )}
                        {state === 'pending' && (
                          <Circle className="h-3 w-3 shrink-0 text-muted/60" />
                        )}
                        <span className="truncate text-[10.5px] font-semibold text-text">
                          {step.stepNumber}. {step.shortLabel}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 text-[9.5px] font-semibold ${
                          state === 'completed' || state === 'current' || state === 'scheduled'
                            ? 'text-primary'
                            : 'text-muted'
                        }`}
                      >
                        {stateLabel}
                      </span>
                    </div>

                    {state === 'completed' && completedDate && (
                      <p className="mt-0.5 truncate text-[9.5px] text-muted">
                        Done {completedDate}
                        {latestTx?.assigned_reviewer_name
                          ? ` · Reviewer: ${latestTx.assigned_reviewer_name}`
                          : ''}
                      </p>
                    )}
                    {state === 'scheduled' && scheduledDate && (
                      <p className="mt-0.5 truncate text-[9.5px] text-primary">
                        {scheduledDate}
                        {latestTx?.assigned_reviewer_name
                          ? ` · ${latestTx.assigned_reviewer_name}`
                          : ''}
                      </p>
                    )}
                    {state !== 'scheduled' &&
                      !(state === 'completed' && completedDate) &&
                      latestTx?.assigned_reviewer_name &&
                      state !== 'pending' && (
                        <p className="mt-0.5 truncate text-[9.5px] text-muted">
                          Reviewer: {latestTx.assigned_reviewer_name}
                        </p>
                      )}
                  </div>
                );
              })}
            </div>

            {/* Sunday Commitments & VMT/RFID Metadata */}
            {(configuredCommitments.length > 0 ||
              application.vmt_registered ||
              application.assigned_rfid_member_id) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2 text-[10.5px]">
                {configuredCommitments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-semibold text-muted">Sunday Commitments:</span>
                    {configuredCommitments.map((item) => (
                      <Badge key={item.key} variant="outline">
                        {item.label}: {item.slots.join(', ')}
                      </Badge>
                    ))}
                  </div>
                )}
                {application.vmt_registered && (
                  <div>
                    <span className="font-semibold text-muted">VMT ID: </span>
                    <span className="font-semibold text-text">
                      {application.ccf_vmt_id || 'Registered'}
                    </span>
                  </div>
                )}
                {application.assigned_rfid_member_id && (
                  <div>
                    <span className="font-semibold text-muted">RFID: </span>
                    <span className="font-mono font-semibold text-text">
                      {application.assigned_rfid_member_id}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Optional Hub AI Prep Brief Section */}
        {sections.hubAiBrief && aiBrief && (
          <section className="rounded-xl border border-border bg-surface p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/70 pb-1.5">
              <div className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-text">
                  {BRIEF_MODE_TITLES[aiBrief.mode]}
                </h4>
              </div>
              <Badge variant="outline" className="px-1.5 py-0 text-[9px]">
                Hub AI
              </Badge>
            </div>

            <p className="text-[11px] leading-relaxed text-text">{aiBrief.summary}</p>

            {aiBrief.mode === 'interview_prep' && (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {aiBrief.highlights.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Highlights
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.highlights.slice(0, 4).map((item, idx) => (
                        <li key={`brief-hl-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiBrief.suggestedQuestions.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Suggested Questions
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.suggestedQuestions.slice(0, 4).map((item, idx) => (
                        <li key={`brief-q-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiBrief.surveyGapsToClarify.length > 0 && (
                  <div className="sm:col-span-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Survey Gaps to Clarify
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.surveyGapsToClarify.slice(0, 3).map((gap, idx) => (
                        <li key={`brief-gap-${idx}`}>
                          <strong>{gap.topic}</strong> ({gap.questionRef}): {gap.guidance}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {aiBrief.mode === 'evaluation_prep' && (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {aiBrief.strengths.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Strengths
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.strengths.slice(0, 4).map((item, idx) => (
                        <li key={`brief-str-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiBrief.suggestedFocusPoints.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Focus Points
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.suggestedFocusPoints.slice(0, 4).map((item, idx) => (
                        <li key={`brief-fp-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {aiBrief.mode === 'deployment_handoff' && (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {aiBrief.roleFitNotes.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Role Fit Notes
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.roleFitNotes.slice(0, 4).map((item, idx) => (
                        <li key={`brief-rf-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiBrief.followUpItems.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Follow-Up Items
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-text">
                      {aiBrief.followUpItems.slice(0, 4).map((item, idx) => (
                        <li key={`brief-fu-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Footer */}
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2 text-[10px] text-muted">
        <span>{LEGAL_CONFIG.organizationName}</span>
        <span>Confidential · For internal ministry recruitment use only</span>
      </div>
    </div>
  );
}
