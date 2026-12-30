import { useState } from 'react';

import { AlertCircle, Calendar, ClipboardCheck, ExternalLink, MessageSquare } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  Avatar,
  Badge,
  Button,
  ContactButtons,
  Dialog,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { toRoute } from '@/config/constants';
import { useMyRecruitmentAssignmentDetailQuery } from '@/hooks/domain/recruitment';
import {
  EVALUATION_RECOMMENDATION_META,
  type MyRecruitmentAssignment,
  RECRUITMENT_STEPS,
  type RecruiterNote,
  getEvaluationTemplateForRole,
} from '@/lib/domain/recruitment';
import { ApplicantProfilePanel } from '@/pages/admin/recruitment/components/dialog/ApplicantProfilePanel';
import { BiblicalSurveyReviewPanel } from '@/pages/admin/recruitment/components/dialog/BiblicalSurveyReviewPanel';
import { RecruitmentAiBriefCard } from '@/pages/admin/recruitment/components/dialog/RecruitmentAiBriefCard';
import { StepRecruiterNotesThread } from '@/pages/admin/recruitment/components/dialog/StepRecruiterNotesThread';
import { EvaluationSummaryView } from '@/pages/admin/recruitment/components/dialog/evaluation';
import { InterviewSummaryView } from '@/pages/admin/recruitment/components/dialog/interview';

import {
  formatAssignmentDateTime,
  formatPersonDisplayName,
  getAssignmentStatusBadge,
  getAssignmentStepMeta,
} from './utils';

interface AssignmentDetailDialogProps {
  assignment: MyRecruitmentAssignment | null;
  onClose: () => void;
}

type DetailTab = 'assignment' | 'interview' | 'evaluation' | 'profile' | 'survey';

const BASE_TAB_OPTIONS: Array<{ value: DetailTab; label: string }> = [
  { value: 'assignment', label: 'Assignment & Notes' },
  { value: 'profile', label: 'Applicant Profile' },
  { value: 'survey', label: 'Biblical Survey' },
];

export function AssignmentDetailDialog({ assignment, onClose }: AssignmentDetailDialogProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('assignment');
  const navigate = useNavigate();
  const location = useLocation();
  const isOpen = Boolean(assignment);
  const applicationId = assignment?.application_id;

  const {
    data: detail,
    isLoading,
    isError,
    error,
  } = useMyRecruitmentAssignmentDetailQuery(applicationId, isOpen);

  if (!assignment) return null;

  const stepMeta = getAssignmentStepMeta(assignment.step_number);
  const statusBadge = getAssignmentStatusBadge(assignment);
  const displayName = formatPersonDisplayName(assignment.applicant_full_name);
  const displayNickname = formatPersonDisplayName(assignment.applicant_nickname);
  const role =
    detail?.application.confirmed_role ??
    detail?.application.desired_role ??
    assignment.confirmed_role ??
    assignment.desired_role;

  const assignedStepNotes: RecruiterNote[] = (detail?.step_notes ?? []).filter(
    (note) => note.step_number === assignment.step_number,
  );

  const otherStepNotesGroups = RECRUITMENT_STEPS.filter(
    (step) => step.stepNumber !== assignment.step_number,
  )
    .map((step) => ({
      step,
      notes: (detail?.step_notes ?? []).filter((note) => note.step_number === step.stepNumber),
    }))
    .filter((group) => group.notes.length > 0);

  const isStep2Interview = assignment.step_number === 2;
  const isStep5Evaluation = assignment.step_number === 5;
  const hasEvaluationForm =
    isStep5Evaluation &&
    Boolean(
      detail?.evaluation_sheets?.[0] ||
      getEvaluationTemplateForRole(role, detail?.evaluation_templates),
    );

  const tabOptions: Array<{ value: DetailTab; label: string }> = [BASE_TAB_OPTIONS[0]];
  if (isStep2Interview) {
    tabOptions.push({ value: 'interview', label: 'Interview Form' });
  } else if (hasEvaluationForm) {
    tabOptions.push({ value: 'evaluation', label: 'Evaluation Form' });
  }
  tabOptions.push(BASE_TAB_OPTIONS[1], BASE_TAB_OPTIONS[2]);

  const isInterviewReadOnly =
    assignment.assignment_bucket === 'completed' || (detail?.application.current_step ?? 2) > 2;
  const isEvaluationReadOnly =
    assignment.assignment_bucket === 'completed' || (detail?.application.current_step ?? 5) > 5;

  const handleLaunchInterviewWizard = () => {
    navigate(toRoute('recruitmentInterview', { applicationId: assignment.application_id }), {
      state: { returnTo: `${location.pathname}${location.search}` },
    });
  };

  const handleLaunchEvaluationWizard = () => {
    navigate(
      `${toRoute('recruitmentEvaluation', { applicationId: assignment.application_id })}?attempt=${assignment.attempt_number}`,
      {
        state: { returnTo: `${location.pathname}${location.search}` },
      },
    );
  };

  const handleClose = () => {
    setActiveTab('assignment');
    onClose();
  };

  return (
    <Dialog isOpen={isOpen} onClose={handleClose} size="5xl">
      <Dialog.Header showCloseButton onClose={handleClose}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pr-8">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              avatarObjectKey={
                detail?.application.avatar_object_key ?? assignment.applicant_avatar_object_key
              }
              name={displayName}
              size="md"
            />
            <div className="min-w-0">
              <Dialog.Title className="truncate">
                {displayName}
                {displayNickname ? ` (${displayNickname})` : ''}
              </Dialog.Title>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">
                  Step {assignment.step_number}: {stepMeta?.title ?? assignment.step_key}
                </Badge>
                <Badge variant="secondary">{role}</Badge>
                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ContactButtons
              phone={assignment.applicant_phone || undefined}
              email={assignment.applicant_email || undefined}
              size="sm"
              variant="icon"
            />
          </div>
        </div>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as DetailTab)}>
          <TabsList containerClassName="justify-center">
            {tabOptions.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {isLoading && (
          <div className="flex min-h-[200px] items-center justify-center">
            <Spinner size="lg" />
          </div>
        )}

        {!isLoading && isError && (
          <div className="flex items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error?.message || 'Failed to load assignment details.'}</span>
          </div>
        )}

        {!isLoading && !isError && detail && activeTab === 'assignment' && (
          <div className="space-y-5">
            {/* Session summary */}
            <div className="rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Assigned Session</span>
              </div>
              <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted">Step</span>
                  <p className="mt-0.5 font-semibold text-text">
                    Step {assignment.step_number}: {stepMeta?.title ?? assignment.step_key}
                  </p>
                </div>
                <div>
                  <span className="text-muted">
                    {assignment.assignment_bucket === 'completed'
                      ? 'Completed At'
                      : 'Scheduled For'}
                  </span>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-text">
                    <Calendar className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    {assignment.assignment_bucket === 'completed'
                      ? formatAssignmentDateTime(assignment.completed_at ?? assignment.scheduled_at)
                      : formatAssignmentDateTime(assignment.scheduled_at)}
                  </p>
                </div>
                <div>
                  <span className="text-muted">Survey Score</span>
                  <p className="mt-0.5 font-semibold text-text">
                    {detail.application.survey_score} / {detail.application.survey_total}
                  </p>
                </div>
              </div>
              {stepMeta?.description && (
                <p className="mt-3 border-t border-border/60 pt-2.5 text-xs text-muted">
                  {stepMeta.description}
                </p>
              )}
              {isStep2Interview && (
                <div className="mt-3 flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-text">Interview Form:</span>
                    {detail.interview_sheets?.[0]?.status === 'submitted' && (
                      <Badge variant="default">Submitted</Badge>
                    )}
                    {detail.interview_sheets?.[0]?.status === 'draft' && (
                      <Badge variant="accent">Draft Saved</Badge>
                    )}
                    {!detail.interview_sheets?.[0] && (
                      <Badge variant="secondary">Not Started</Badge>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={isInterviewReadOnly ? 'outline' : 'default'}
                    onClick={handleLaunchInterviewWizard}
                    className="w-full sm:w-auto"
                  >
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {detail.interview_sheets?.[0]
                      ? 'Open Interview Wizard'
                      : 'Start Interview Wizard'}
                  </Button>
                </div>
              )}
              {hasEvaluationForm && (
                <div className="mt-3 flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-text">Evaluation Form ({role}):</span>
                    {detail.evaluation_sheets?.[0]?.status === 'submitted' && (
                      <Badge variant="default">Submitted</Badge>
                    )}
                    {detail.evaluation_sheets?.[0]?.status === 'draft' && (
                      <Badge variant="accent">Draft Saved</Badge>
                    )}
                    {!detail.evaluation_sheets?.[0] && (
                      <Badge variant="secondary">Not Started</Badge>
                    )}
                    {detail.evaluation_sheets?.[0]?.computed_rating !== null &&
                      detail.evaluation_sheets?.[0]?.computed_rating !== undefined && (
                        <Badge variant="outline">
                          Rating {detail.evaluation_sheets[0].computed_rating.toFixed(2)}
                        </Badge>
                      )}
                    {detail.evaluation_sheets?.[0]?.recommendation && (
                      <Badge
                        variant={
                          EVALUATION_RECOMMENDATION_META[detail.evaluation_sheets[0].recommendation]
                            .badgeVariant
                        }
                      >
                        {
                          EVALUATION_RECOMMENDATION_META[detail.evaluation_sheets[0].recommendation]
                            .label
                        }
                      </Badge>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={isEvaluationReadOnly ? 'outline' : 'default'}
                    onClick={handleLaunchEvaluationWizard}
                    className="w-full sm:w-auto"
                  >
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {detail.evaluation_sheets?.[0]
                      ? 'Open Evaluation Wizard'
                      : 'Start Evaluation Wizard'}
                  </Button>
                </div>
              )}
            </div>

            {/* Hub AI Prep Brief for Interview / Evaluation assignments */}
            {(isStep2Interview || isStep5Evaluation) && (
              <RecruitmentAiBriefCard
                applicationId={assignment.application_id}
                mode={isStep2Interview ? 'interview_prep' : 'evaluation_prep'}
                defaultExpanded
                autoLoad
              />
            )}

            {/* Assigned Step Notes + Composer */}
            <div className="rounded-2xl border border-border bg-surface p-4">
              <StepRecruiterNotesThread
                applicationId={detail.application.id}
                stepNumber={assignment.step_number}
                stepTitle={stepMeta?.title ?? assignment.step_key}
                notes={assignedStepNotes}
                hideBorder={true}
                allowAddNote={true}
              />
            </div>

            {/* Notes from other steps (read-only context) */}
            {otherStepNotesGroups.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                  <MessageSquare className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  <span>Notes from Other Steps</span>
                </div>
                <div className="space-y-4">
                  {otherStepNotesGroups.map(({ step, notes }) => (
                    <div key={step.stepNumber} className="space-y-2">
                      <Badge variant="outline" className="text-[11px]">
                        Step {step.stepNumber}: {step.title}
                      </Badge>
                      <StepRecruiterNotesThread
                        applicationId={detail.application.id}
                        stepNumber={step.stepNumber}
                        stepTitle={step.title}
                        notes={notes}
                        hideHeader={true}
                        hideBorder={true}
                        allowAddNote={false}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!isLoading && !isError && detail && activeTab === 'interview' && isStep2Interview && (
          <InterviewSummaryView
            application={detail.application}
            transactions={detail.transactions}
            interviewSheets={detail.interview_sheets}
            interviewTemplate={detail.interview_template}
            canEdit={!isInterviewReadOnly}
          />
        )}

        {!isLoading && !isError && detail && activeTab === 'evaluation' && hasEvaluationForm && (
          <EvaluationSummaryView
            application={detail.application}
            transactions={detail.transactions}
            evaluationSheets={detail.evaluation_sheets}
            evaluationTemplates={detail.evaluation_templates}
            canEdit={!isEvaluationReadOnly}
          />
        )}

        {!isLoading && !isError && detail && activeTab === 'profile' && (
          <ApplicantProfilePanel
            application={detail.application}
            endorsement={detail.dgroup_endorsement}
            readOnly={true}
          />
        )}

        {!isLoading && !isError && detail && activeTab === 'survey' && (
          <BiblicalSurveyReviewPanel
            application={detail.application}
            surveyQuestions={detail.survey_questions}
          />
        )}
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={handleClose}>
          Close
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
