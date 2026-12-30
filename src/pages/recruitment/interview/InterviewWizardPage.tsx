import { useRef, useState } from 'react';

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HeartHandshake,
  Info,
  Save,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  type ButtonGroupOption,
  Dialog,
  FormErrorSummary,
  FormInputField,
  FormTextareaField,
  Spinner,
  StepIndicator,
  Tabs,
  TabsList,
  TabsTrigger,
  WizardStep,
} from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useMyRecruitmentAssignmentDetailQuery,
  useRecruitmentSettingsQuery,
  useSaveRecruitmentInterviewMutation,
} from '@/hooks/domain/recruitment';
import { useWizardStepScroll } from '@/hooks/utils';
import {
  INTERVIEW_RECOMMENDATION_OPTIONS,
  type InterviewChecklistItem,
  type InterviewChecklistResponse,
  type InterviewQuestionResponse,
  type InterviewRecommendation,
  type InterviewTemplateConfig,
  type RecruitmentApplication,
  type RecruitmentApplicationDetail,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
  type SurveyQuestionItem,
  getInterviewChecklistSummary,
  resolveInterviewProfileReference,
  resolveInterviewTemplate,
} from '@/lib/domain/recruitment';
import { localDateTimeToUTC8ISO, toDatetimeLocal } from '@/lib/infrastructure';
import { ApplicantProfilePanel } from '@/pages/admin/recruitment/components/dialog/ApplicantProfilePanel';
import { BiblicalSurveyReviewPanel } from '@/pages/admin/recruitment/components/dialog/BiblicalSurveyReviewPanel';
import { RecruitmentAiBriefCard } from '@/pages/admin/recruitment/components/dialog/RecruitmentAiBriefCard';

interface InterviewFormValues {
  interviewer_name: string;
  interview_date: string;
  checklist_responses: Record<string, InterviewChecklistResponse>;
  question_responses: Record<string, InterviewQuestionResponse>;
  show_role_specific_sections: boolean;
  recommendation: InterviewRecommendation | '';
  overall_remarks: string;
}

const WIZARD_STEPS = [
  {
    step: 1,
    title: 'Step 1: Prep & Setup',
    shortTitle: 'Prep & Setup',
    subtitle: 'Review interviewer guidance and confirm your name and interview date & time.',
  },
  {
    step: 2,
    title: 'Step 2: Requirement Checklist',
    shortTitle: 'Checklist',
    subtitle: 'Select Yes or No for each WC Ministry requirement and record any remarks.',
  },
  {
    step: 3,
    title: 'Step 3: Interview Questions',
    shortTitle: 'Questions',
    subtitle: 'Capture key takeaways, spiritual maturity observations, and probing notes.',
  },
  {
    step: 4,
    title: 'Step 4: Closing & Recommendation',
    shortTitle: 'Closing',
    subtitle:
      'Review the checklist tally, pray with the applicant, and submit your recommendation.',
  },
] as const;

type WizardStepNumber = (typeof WIZARD_STEPS)[number]['step'];

const YES_NO_OPTIONS: ButtonGroupOption<'yes' | 'no'>[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

const RECOMMENDATION_BADGE_MAP: Record<
  InterviewRecommendation,
  { label: string; variant: 'default' | 'accent' | 'destructive' }
> = {
  recommended: { label: 'Recommended', variant: 'default' },
  needs_follow_up: { label: 'Needs Follow-up', variant: 'accent' },
  not_recommended: { label: 'Not Recommended', variant: 'destructive' },
};

interface SubmitValidationError {
  step: WizardStepNumber;
  message: string;
}

function buildInitialValues(
  sheet: RecruitmentInterviewSheet | undefined,
  template: InterviewTemplateConfig,
  fallbackInterviewerName: string,
  fallbackDateLocal: string,
): InterviewFormValues {
  const checklist_responses: Record<string, InterviewChecklistResponse> = {};
  for (const item of template.checklist_items) {
    const existing = sheet?.checklist_responses?.[item.item_key];
    checklist_responses[item.item_key] = {
      answer: existing?.answer ?? null,
      remarks: existing?.remarks ?? '',
    };
  }

  const question_responses: Record<string, InterviewQuestionResponse> = {};
  for (const q of template.interview_questions) {
    const existing = sheet?.question_responses?.[q.question_key];
    question_responses[q.question_key] = {
      notes: existing?.notes ?? '',
      selected_methods: existing?.selected_methods ?? [],
    };
  }

  return {
    interviewer_name: sheet?.interviewer_name || fallbackInterviewerName,
    interview_date: sheet?.interview_date
      ? toDatetimeLocal(sheet.interview_date)
      : fallbackDateLocal,
    checklist_responses,
    question_responses,
    show_role_specific_sections: sheet?.show_role_specific_sections ?? false,
    recommendation: sheet?.recommendation ?? '',
    overall_remarks: sheet?.overall_remarks ?? '',
  };
}

function getLatestAttemptNumber(
  transactions: RecruitmentPipelineTransaction[],
  sheets: RecruitmentInterviewSheet[],
): number {
  const step2Attempts = transactions
    .filter((t) => t.step_number === 2)
    .map((t) => t.attempt_number);
  const sheetAttempts = sheets.map((s) => s.attempt_number);
  const all = [...step2Attempts, ...sheetAttempts];
  return all.length > 0 ? Math.max(...all) : 1;
}

export function InterviewWizardPage() {
  const { applicationId = '' } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { returnTo?: string } | null;

  const { data: authState, isLoading: isAuthLoading, can } = useAdminAuthQuery();
  const hasSession = Boolean(authState?.session);
  const canReadRecruitment = can(['canReviewRecruitment', 'canManageRecruitment']);
  const canManageRecruitment = can('canManageRecruitment');

  const adminDetailQuery = useAdminRecruitmentApplicationDetailQuery(
    applicationId,
    hasSession && canReadRecruitment && Boolean(applicationId),
  );
  const adminSettingsQuery = useRecruitmentSettingsQuery(hasSession && canReadRecruitment);

  const assignmentDetailQuery = useMyRecruitmentAssignmentDetailQuery(
    applicationId,
    hasSession && !canReadRecruitment && Boolean(applicationId),
  );

  if (isAuthLoading) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-4xl items-center justify-center p-6">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!hasSession) {
    const redirectPath = encodeURIComponent(location.pathname);
    return <Navigate to={`${ROUTE_PATHS.login}?redirect=${redirectPath}`} replace />;
  }

  const isLoading = canReadRecruitment
    ? adminDetailQuery.isLoading
    : assignmentDetailQuery.isLoading;
  const isError = canReadRecruitment ? adminDetailQuery.isError : assignmentDetailQuery.isError;
  const error = canReadRecruitment ? adminDetailQuery.error : assignmentDetailQuery.error;

  const detail = canReadRecruitment ? adminDetailQuery.data : assignmentDetailQuery.data;
  const interviewTemplate = canReadRecruitment
    ? adminSettingsQuery.data?.interview_template
    : assignmentDetailQuery.data?.interview_template;
  const surveyQuestions: SurveyQuestionItem[] | undefined = canReadRecruitment
    ? adminSettingsQuery.data?.survey_questions
    : assignmentDetailQuery.data?.survey_questions;

  const fallbackReturnTo = canReadRecruitment
    ? ROUTE_PATHS.adminRecruitment
    : ROUTE_PATHS.assignments;
  const returnTo = locationState?.returnTo || fallbackReturnTo;

  const handleBack = () => {
    navigate(returnTo);
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-4xl items-center justify-center p-6">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError || !detail) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
        <Button type="button" variant="outline" size="sm" onClick={handleBack}>
          <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Back
        </Button>
        <div className="flex items-center gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-5 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            {error instanceof Error
              ? error.message
              : 'Unable to load this interview session. You may not have access to this applicant.'}
          </span>
        </div>
      </div>
    );
  }

  const assignedSteps = !canReadRecruitment
    ? (assignmentDetailQuery.data?.assigned_steps ?? [])
    : [];
  const isReadOnly = canReadRecruitment
    ? !canManageRecruitment
    : !assignedSteps.includes(2) || detail.application.current_step > 2;

  return (
    <InterviewWizardWorkspace
      application={detail.application}
      transactions={detail.transactions}
      endorsement={detail.dgroup_endorsement}
      interviewSheets={detail.interview_sheets ?? []}
      interviewTemplate={interviewTemplate}
      surveyQuestions={surveyQuestions}
      readOnly={isReadOnly}
      isInterviewerPortal={!canReadRecruitment}
      onBack={handleBack}
    />
  );
}

interface InterviewWizardWorkspaceProps {
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'];
  interviewSheets: RecruitmentInterviewSheet[];
  interviewTemplate?: InterviewTemplateConfig | null;
  surveyQuestions?: SurveyQuestionItem[];
  readOnly: boolean;
  isInterviewerPortal: boolean;
  onBack: () => void;
}

function InterviewWizardWorkspace({
  application,
  transactions,
  endorsement,
  interviewSheets,
  interviewTemplate,
  surveyQuestions,
  readOnly,
  isInterviewerPortal,
  onBack,
}: InterviewWizardWorkspaceProps) {
  const latestAttempt = getLatestAttemptNumber(transactions, interviewSheets);
  const [selectedAttempt, setSelectedAttempt] = useState<number>(latestAttempt);
  const [currentStep, setCurrentStep] = useState<WizardStepNumber>(1);
  const [isReferenceOpen, setIsReferenceOpen] = useState<boolean>(false);
  const [referenceTab, setReferenceTab] = useState<'profile' | 'survey'>('profile');
  const [submitErrors, setSubmitErrors] = useState<SubmitValidationError[]>([]);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const activeStepRef = useRef<HTMLDivElement | null>(null);

  useWizardStepScroll(currentStep, [activeStepRef, activeStepRef, activeStepRef, activeStepRef]);

  const saveMutation = useSaveRecruitmentInterviewMutation();

  const attemptNumbers = Array.from(
    new Set([
      ...transactions.filter((t) => t.step_number === 2).map((t) => t.attempt_number),
      ...interviewSheets.map((s) => s.attempt_number),
      latestAttempt,
    ]),
  ).sort((a, b) => b - a);

  const currentSheet = interviewSheets.find((s) => s.attempt_number === selectedAttempt);
  const effectiveTemplate = resolveInterviewTemplate(
    currentSheet?.status === 'submitted' && currentSheet.template_snapshot
      ? currentSheet.template_snapshot
      : interviewTemplate,
  );

  const step2TxForAttempt = transactions
    .filter((t) => t.step_number === 2 && t.attempt_number === selectedAttempt)
    .sort((a, b) => (a.created_at > b.created_at ? -1 : 1))[0];

  const fallbackInterviewer = step2TxForAttempt?.assigned_reviewer_name || '';
  const fallbackDateLocal = toDatetimeLocal(
    step2TxForAttempt?.completed_at ?? step2TxForAttempt?.scheduled_at ?? new Date().toISOString(),
  );

  const isEffectiveReadOnly = readOnly || selectedAttempt !== latestAttempt;
  const formKey = `${application.id}:${selectedAttempt}:${currentSheet?.updated_at ?? 'new'}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label="Back to previous page"
            className="shrink-0 px-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Avatar
            name={application.full_name}
            avatarObjectKey={application.avatar_object_key}
            size="md"
            className="shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-base font-bold text-text truncate sm:text-lg">
                {application.full_name}
                {application.nickname ? ` (${application.nickname})` : ''}
              </h1>
              <Badge variant="outline">
                {application.confirmed_role ?? application.desired_role}
              </Badge>
              {currentSheet?.status === 'submitted' && <Badge variant="default">Submitted</Badge>}
              {currentSheet?.status === 'draft' && <Badge variant="accent">Draft</Badge>}
              {!currentSheet && <Badge variant="secondary">Not Started</Badge>}
            </div>
            <p className="text-xs text-muted">
              Step 2 Volunteer Interview Wizard
              {lastAutoSavedAt ? ` · Saved at ${lastAutoSavedAt}` : ''}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsReferenceOpen(true)}
          className="w-full sm:w-auto shrink-0"
        >
          <User className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" />
          Applicant Info & Survey
        </Button>
      </div>

      {/* Hub AI Interview Prep Brief */}
      <RecruitmentAiBriefCard
        applicationId={application.id}
        mode="interview_prep"
        defaultExpanded
        autoLoad
      />

      {/* Free-Jump 4-Step Progress Stepper */}
      <StepIndicator
        currentStep={currentStep}
        totalSteps={WIZARD_STEPS.length}
        labels={WIZARD_STEPS.map((s) => s.shortTitle)}
        categoryLabel="Interview steps"
        onStepClick={(step) => setCurrentStep(step as WizardStepNumber)}
      />

      {/* Active Wizard Form Body */}
      <div ref={activeStepRef} className="scroll-mt-24">
        <InterviewWizardFormBody
          key={formKey}
          application={application}
          currentStep={currentStep}
          onStepChange={setCurrentStep}
          selectedAttempt={selectedAttempt}
          attemptNumbers={attemptNumbers}
          onSelectAttempt={setSelectedAttempt}
          currentSheet={currentSheet}
          template={effectiveTemplate}
          fallbackInterviewer={fallbackInterviewer}
          fallbackDateLocal={fallbackDateLocal}
          submitErrors={submitErrors}
          onSetSubmitErrors={setSubmitErrors}
          readOnly={isEffectiveReadOnly}
          isInterviewerPortal={isInterviewerPortal}
          isPending={saveMutation.isPending}
          onSave={(mode, values, silent = false) => {
            const interviewDateIso = values.interview_date?.trim()
              ? localDateTimeToUTC8ISO(values.interview_date)
              : null;

            saveMutation.mutate(
              {
                application_id: application.id,
                attempt_number: selectedAttempt,
                mode,
                interviewer_name: values.interviewer_name.trim(),
                interview_date: interviewDateIso,
                checklist_responses: values.checklist_responses,
                question_responses: values.question_responses,
                show_role_specific_sections: values.show_role_specific_sections,
                recommendation: values.recommendation || null,
                overall_remarks: values.overall_remarks.trim() || null,
              },
              {
                onSuccess: () => {
                  setSubmitErrors([]);
                  setLastAutoSavedAt(
                    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  );
                  if (!silent) {
                    toast.success(
                      mode === 'submit'
                        ? 'Interview form submitted successfully'
                        : 'Interview draft saved',
                    );
                  }
                },
                onError: (err) => {
                  toast.error(err instanceof Error ? err.message : 'Failed to save interview form');
                },
              },
            );
          }}
        />
      </div>

      {/* Quick Applicant Info & Biblical Survey Drawer/Dialog */}
      <Dialog
        isOpen={isReferenceOpen}
        onClose={() => setIsReferenceOpen(false)}
        size="5xl"
        className="flex h-full flex-col sm:h-auto sm:max-h-[88vh]"
      >
        <Dialog.Header showCloseButton onClose={() => setIsReferenceOpen(false)}>
          <Dialog.Title>Applicant Reference — {application.full_name}</Dialog.Title>
          <Dialog.Description>
            Review Step 1 profile details and Biblical Survey responses without leaving the
            interview.
          </Dialog.Description>
        </Dialog.Header>

        <div className="mt-3 border-b border-border pb-3 shrink-0">
          <Tabs
            value={referenceTab}
            onValueChange={(val) => setReferenceTab(val as 'profile' | 'survey')}
          >
            <TabsList containerClassName="justify-center">
              <TabsTrigger value="profile">Applicant Profile</TabsTrigger>
              <TabsTrigger value="survey">
                Biblical Survey ({application.survey_score}/{application.survey_total})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <Dialog.Body className="flex flex-1 min-h-0 flex-col">
          <div className="flex-1 overflow-y-auto px-1 py-2">
            {referenceTab === 'profile' ? (
              <ApplicantProfilePanel
                application={application}
                endorsement={endorsement}
                readOnly={true}
              />
            ) : (
              <BiblicalSurveyReviewPanel
                application={application}
                surveyQuestions={surveyQuestions}
              />
            )}
          </div>
        </Dialog.Body>

        <Dialog.Footer className="shrink-0">
          <Button type="button" variant="outline" onClick={() => setIsReferenceOpen(false)}>
            Close Reference
          </Button>
        </Dialog.Footer>
      </Dialog>
    </div>
  );
}

interface InterviewWizardFormBodyProps {
  application: RecruitmentApplication;
  currentStep: WizardStepNumber;
  onStepChange: (step: WizardStepNumber) => void;
  selectedAttempt: number;
  attemptNumbers: number[];
  onSelectAttempt: (attempt: number) => void;
  currentSheet?: RecruitmentInterviewSheet;
  template: InterviewTemplateConfig;
  fallbackInterviewer: string;
  fallbackDateLocal: string;
  submitErrors: SubmitValidationError[];
  onSetSubmitErrors: (errors: SubmitValidationError[]) => void;
  readOnly: boolean;
  isInterviewerPortal: boolean;
  isPending: boolean;
  onSave: (mode: 'draft' | 'submit', values: InterviewFormValues, silent?: boolean) => void;
}

function InterviewWizardFormBody({
  application,
  currentStep,
  onStepChange,
  selectedAttempt,
  attemptNumbers,
  onSelectAttempt,
  currentSheet,
  template,
  fallbackInterviewer,
  fallbackDateLocal,
  submitErrors,
  onSetSubmitErrors,
  readOnly,
  isInterviewerPortal,
  isPending,
  onSave,
}: InterviewWizardFormBodyProps) {
  const {
    control,
    register,
    setValue,
    getValues,
    formState: { isDirty },
  } = useForm<InterviewFormValues>({
    defaultValues: buildInitialValues(
      currentSheet,
      template,
      fallbackInterviewer,
      fallbackDateLocal,
    ),
  });

  const interviewerName = useWatch({ control, name: 'interviewer_name' });
  const interviewDate = useWatch({ control, name: 'interview_date' });
  const checklistResponses = useWatch({ control, name: 'checklist_responses' });
  const questionResponses = useWatch({ control, name: 'question_responses' });
  const showRoleSpecificSections = useWatch({ control, name: 'show_role_specific_sections' });
  const recommendation = useWatch({ control, name: 'recommendation' });
  const overallRemarks = useWatch({ control, name: 'overall_remarks' });

  const effectiveRole = application.confirmed_role ?? application.desired_role;
  const activeChecklistItems = [...template.checklist_items]
    .filter((item) => item.is_active)
    .sort((a, b) => a.display_order - b.display_order);

  const activeQuestions = [...template.interview_questions]
    .filter((q) => q.is_active)
    .sort((a, b) => a.display_order - b.display_order);

  const hasHiddenRoleSpecificQuestions = activeQuestions.some(
    (q) => q.roles_only && q.roles_only.length > 0 && !q.roles_only.includes(effectiveRole),
  );

  const liveChecklistSummary = getInterviewChecklistSummary(
    {
      ...(currentSheet ?? ({} as RecruitmentInterviewSheet)),
      checklist_responses: checklistResponses ?? {},
    },
    template.checklist_items,
  );

  const visibleQuestions = activeQuestions.filter((q) => {
    const isRoleRestricted = Boolean(q.roles_only && q.roles_only.length > 0);
    const matchesApplicantRole =
      !isRoleRestricted || Boolean(q.roles_only?.includes(effectiveRole));
    return !isRoleRestricted || matchesApplicantRole || showRoleSpecificSections;
  });

  const answeredQuestionsCount = visibleQuestions.filter((q) => {
    const resp = questionResponses?.[q.question_key];
    return Boolean(resp?.notes?.trim() || (resp?.selected_methods?.length ?? 0) > 0);
  }).length;

  const unansweredChecklistCount =
    liveChecklistSummary.totalCount - liveChecklistSummary.answeredCount;

  const requiredFieldStatuses: Array<{
    key: string;
    label: string;
    step: WizardStepNumber;
    isComplete: boolean;
    valuePreview?: string;
    missingText: string;
  }> = [
    {
      key: 'interviewer_name',
      label: 'Name of Interviewer',
      step: 1,
      isComplete: Boolean(interviewerName?.trim()),
      valuePreview: interviewerName?.trim() || undefined,
      missingText: 'Required in Step 1',
    },
    {
      key: 'interview_date',
      label: 'Date & Time of Interview',
      step: 1,
      isComplete: Boolean(interviewDate?.trim()),
      valuePreview: interviewDate?.trim()
        ? new Date(interviewDate).toLocaleString([], {
            dateStyle: 'medium',
            timeStyle: 'short',
          })
        : undefined,
      missingText: 'Required in Step 1',
    },
    {
      key: 'requirement_checklist',
      label: 'Requirement Checklist',
      step: 2,
      isComplete: unansweredChecklistCount === 0,
      valuePreview: `All ${liveChecklistSummary.totalCount} items answered (${liveChecklistSummary.yesCount} Yes · ${liveChecklistSummary.noCount} No)`,
      missingText: `${unansweredChecklistCount} of ${liveChecklistSummary.totalCount} items unanswered in Step 2`,
    },
    {
      key: 'recommendation',
      label: 'Interview Recommendation',
      step: 4,
      isComplete: Boolean(recommendation),
      valuePreview: recommendation ? RECOMMENDATION_BADGE_MAP[recommendation].label : undefined,
      missingText: 'Select a recommendation below',
    },
    ...(recommendation === 'not_recommended'
      ? [
          {
            key: 'overall_remarks',
            label: 'Remarks (Not Recommended)',
            step: 4 as const,
            isComplete: Boolean(overallRemarks?.trim()),
            valuePreview: overallRemarks?.trim() ? 'Provided' : undefined,
            missingText: 'Please elaborate details when not recommended',
          },
        ]
      : []),
  ];

  const missingRequiredCount = requiredFieldStatuses.filter((item) => !item.isComplete).length;

  const handleNextStep = () => {
    if (!readOnly && isDirty) {
      onSave('draft', getValues(), true);
    }
    if (currentStep < 4) {
      onStepChange((currentStep + 1) as WizardStepNumber);
    }
  };

  const handlePreviousStep = () => {
    if (currentStep > 1) {
      onStepChange((currentStep - 1) as WizardStepNumber);
    }
  };

  const handleSaveDraft = () => {
    onSetSubmitErrors([]);
    onSave('draft', getValues(), false);
  };

  const handleSubmitForm = () => {
    const values = getValues();
    const validationErrors: SubmitValidationError[] = [];

    if (!values.interviewer_name.trim()) {
      validationErrors.push({
        step: 1,
        message: 'Name of Interviewer (Step 1) is required.',
      });
    }
    if (!values.interview_date.trim()) {
      validationErrors.push({
        step: 1,
        message: 'Date & Time of Interview (Step 1) is required.',
      });
    }
    const missingChecklistOnSubmit = activeChecklistItems.filter((item) => {
      const ans = values.checklist_responses?.[item.item_key]?.answer;
      return ans !== 'yes' && ans !== 'no';
    }).length;
    if (missingChecklistOnSubmit > 0) {
      validationErrors.push({
        step: 2,
        message: `Complete all ${activeChecklistItems.length} Requirement Checklist items in Step 2 (${missingChecklistOnSubmit} unanswered).`,
      });
    }
    if (!values.recommendation) {
      validationErrors.push({
        step: 4,
        message: 'Please select an Interview Recommendation.',
      });
    }
    if (values.recommendation === 'not_recommended' && !values.overall_remarks.trim()) {
      validationErrors.push({
        step: 4,
        message: 'Please elaborate details in Remarks when the applicant is Not Recommended.',
      });
    }

    if (validationErrors.length > 0) {
      onSetSubmitErrors(validationErrors);
      return;
    }

    onSetSubmitErrors([]);
    onSave('submit', values, false);
  };

  const toggleMethodChip = (questionKey: string, method: string) => {
    if (readOnly) return;
    const currentMethods = questionResponses?.[questionKey]?.selected_methods ?? [];
    const exists = currentMethods.includes(method);
    const nextMethods = exists
      ? currentMethods.filter((m) => m !== method)
      : [...currentMethods, method];
    setValue(`question_responses.${questionKey}.selected_methods`, nextMethods, {
      shouldDirty: true,
    });
  };

  // Group checklist items while preserving display order
  const groupedChecklist: Array<{ groupLabel: string | null; items: InterviewChecklistItem[] }> =
    [];
  for (const item of activeChecklistItems) {
    const groupLabel = item.group_label?.trim() || null;
    const lastGroup = groupedChecklist[groupedChecklist.length - 1];
    if (groupLabel && lastGroup && lastGroup.groupLabel === groupLabel) {
      lastGroup.items.push(item);
    } else {
      groupedChecklist.push({ groupLabel, items: [item] });
    }
  }

  let runningChecklistIndex = 0;

  let submitButtonIcon = <Send className="mr-2 h-4 w-4" aria-hidden="true" />;
  if (isPending) {
    submitButtonIcon = <Spinner size="sm" className="mr-2" aria-hidden="true" />;
  } else if (currentSheet?.status === 'submitted') {
    submitButtonIcon = <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />;
  }

  const activeStepMeta = WIZARD_STEPS[currentStep - 1];

  let stepHeaderAction: React.ReactNode = undefined;
  if (currentStep === 2) {
    stepHeaderAction = (
      <Badge variant="outline" className="w-fit shrink-0">
        {liveChecklistSummary.answeredCount} / {liveChecklistSummary.totalCount} Answered
      </Badge>
    );
  } else if (currentStep === 3 && hasHiddenRoleSpecificQuestions && !readOnly) {
    stepHeaderAction = (
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() =>
          setValue('show_role_specific_sections', !showRoleSpecificSections, {
            shouldDirty: true,
          })
        }
      >
        <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" aria-hidden="true" />
        {showRoleSpecificSections
          ? 'Hide Prayer Coach / Sharer Section'
          : 'Show Prayer Coach / Sharer Section'}
      </Button>
    );
  }

  return (
    <WizardStep
      title={activeStepMeta.title}
      subtitle={activeStepMeta.subtitle}
      headerAction={stepHeaderAction}
    >
      <div className="space-y-5">
        {isInterviewerPortal && currentSheet?.status === 'submitted' && (
          <AlertBanner
            variant="info"
            title="Interview Form Submitted"
            description="Your interview evaluation is recorded. Welcome Center Admin/VMT will review it and mark Step 2 complete."
          />
        )}

        {/* STEP 1: PREP & SETUP */}
        {currentStep === 1 && (
          <div className="space-y-4">
            {attemptNumbers.length > 1 && (
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-semibold text-text">Interview Attempt</span>
                <ButtonGroup<string>
                  size="sm"
                  value={String(selectedAttempt)}
                  onChange={(val) => onSelectAttempt(Number(val))}
                  options={attemptNumbers.map((num) => ({
                    value: String(num),
                    label: `Attempt #${num}`,
                  }))}
                />
              </div>
            )}

            {template.guidance_notes.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-primary/25 bg-primary/[0.04] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-text">
                  <BookOpen className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Importance of the Interview</span>
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-muted list-disc pl-5">
                  {template.guidance_notes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormInputField
                label="Name of Interviewer"
                placeholder="e.g. Coach Maria Santos"
                disabled={readOnly}
                registration={register('interviewer_name')}
              />
              <FormInputField
                label="Date & Time of Interview"
                type="datetime-local"
                disabled={readOnly}
                registration={register('interview_date')}
              />
            </div>
          </div>
        )}

        {/* STEP 2: REQUIREMENT CHECKLIST */}
        {currentStep === 2 && (
          <div className="space-y-3">
            {groupedChecklist.map((group, groupIndex) => {
              if (group.groupLabel) {
                runningChecklistIndex += 1;
                const groupNumber = runningChecklistIndex;
                return (
                  <div
                    key={`group-${groupIndex}`}
                    className="space-y-2.5 rounded-xl border border-border/80 bg-background p-3.5"
                  >
                    <p className="text-xs font-semibold text-text">
                      {groupNumber}. {group.groupLabel}
                    </p>
                    <div className="space-y-2.5 pl-0 sm:pl-3">
                      {group.items.map((item) => (
                        <WizardChecklistRow
                          key={item.item_key}
                          item={item}
                          application={application}
                          answer={checklistResponses?.[item.item_key]?.answer ?? null}
                          readOnly={readOnly}
                          onSelectAnswer={(val) =>
                            setValue(`checklist_responses.${item.item_key}.answer`, val, {
                              shouldDirty: true,
                            })
                          }
                          remarksRegistration={register(
                            `checklist_responses.${item.item_key}.remarks`,
                          )}
                        />
                      ))}
                    </div>
                  </div>
                );
              }

              return group.items.map((item) => {
                runningChecklistIndex += 1;
                return (
                  <div
                    key={item.item_key}
                    className="rounded-xl border border-border/80 bg-background p-3.5"
                  >
                    <WizardChecklistRow
                      item={item}
                      itemNumber={runningChecklistIndex}
                      application={application}
                      answer={checklistResponses?.[item.item_key]?.answer ?? null}
                      readOnly={readOnly}
                      onSelectAnswer={(val) =>
                        setValue(`checklist_responses.${item.item_key}.answer`, val, {
                          shouldDirty: true,
                        })
                      }
                      remarksRegistration={register(`checklist_responses.${item.item_key}.remarks`)}
                    />
                  </div>
                );
              });
            })}
          </div>
        )}

        {/* STEP 3: INTERVIEW QUESTIONS */}
        {currentStep === 3 && (
          <div className="space-y-4">
            {activeQuestions.map((question) => {
              const isRoleRestricted = Boolean(
                question.roles_only && question.roles_only.length > 0,
              );
              const matchesApplicantRole =
                !isRoleRestricted || Boolean(question.roles_only?.includes(effectiveRole));

              if (isRoleRestricted && !matchesApplicantRole && !showRoleSpecificSections) {
                return null;
              }

              const profileRef = resolveInterviewProfileReference(
                application,
                question.profile_ref_key,
              );
              const selectedMethods =
                questionResponses?.[question.question_key]?.selected_methods ?? [];

              return (
                <div
                  key={question.question_key}
                  className="space-y-2.5 rounded-xl border border-border/80 bg-background p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-text">{question.prompt}</p>
                      {isRoleRestricted && (
                        <Badge variant="accent" className="text-[10px]">
                          For {question.roles_only?.join(', ')}
                        </Badge>
                      )}
                    </div>
                    {question.help_text && (
                      <p className="text-xs text-muted">{question.help_text}</p>
                    )}
                    {profileRef && (
                      <div className="inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/[0.05] px-2 py-0.5 text-[11px] font-medium text-primary">
                        <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Step 1 Profile: {profileRef}</span>
                      </div>
                    )}
                  </div>

                  {question.methods_options && question.methods_options.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-muted">
                        Gospel Sharing Methods Demonstrated / Mentioned:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {question.methods_options.map((method) => {
                          const isSelected = selectedMethods.includes(method);
                          return (
                            <button
                              key={method}
                              type="button"
                              disabled={readOnly}
                              onClick={() => toggleMethodChip(question.question_key, method)}
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                                isSelected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-surface text-text hover:bg-surface-hover'
                              } ${readOnly ? 'cursor-default opacity-80' : ''}`}
                            >
                              {method}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <FormTextareaField
                    label="Interviewer Notes"
                    rows={3}
                    textareaClassName="resize-none"
                    placeholder="Capture key responses and observations..."
                    disabled={readOnly}
                    registration={register(`question_responses.${question.question_key}.notes`)}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* STEP 4: CLOSING & RECOMMENDATION */}
        {currentStep === 4 && (
          <div className="space-y-4">
            {/* Live Submission Readiness & Progress Summary */}
            <div className="space-y-3 rounded-xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <h3 className="font-heading text-sm font-bold text-text">
                    Submission Readiness Summary
                  </h3>
                </div>
                {missingRequiredCount === 0 ? (
                  <Badge variant="default">Ready to Submit</Badge>
                ) : (
                  <Badge variant="destructive">{missingRequiredCount} Required Missing</Badge>
                )}
              </div>

              {/* Required Fields List */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Required to Submit
                </p>
                <div className="divide-y divide-border/50 rounded-lg border border-border/70 bg-surface">
                  {requiredFieldStatuses.map((field) => (
                    <div
                      key={field.key}
                      className="flex flex-col gap-1.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {field.isComplete ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 text-danger shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-text">
                            {field.label}{' '}
                            <span className="font-normal text-muted">(Step {field.step})</span>
                          </p>
                          <p
                            className={`text-[11px] truncate ${
                              field.isComplete ? 'text-muted' : 'text-danger'
                            }`}
                          >
                            {field.isComplete ? field.valuePreview : field.missingText}
                          </p>
                        </div>
                      </div>
                      {!field.isComplete && field.step !== 4 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => onStepChange(field.step)}
                          className="w-full sm:w-auto shrink-0"
                        >
                          Go to Step {field.step}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional / Recommended Progress Overview */}
              <div className="grid gap-2 pt-1 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-text">Requirement Checklist</p>
                    <p className="text-[11px] text-muted">
                      {liveChecklistSummary.answeredCount}/{liveChecklistSummary.totalCount}{' '}
                      answered ({liveChecklistSummary.yesCount} Yes · {liveChecklistSummary.noCount}{' '}
                      No)
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => onStepChange(2)}
                    className="shrink-0"
                  >
                    <FileText className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Review Checklist
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-text">Interview Questions</p>
                    <p className="text-[11px] text-muted">
                      {answeredQuestionsCount}/{visibleQuestions.length} answered
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => onStepChange(3)}
                    className="shrink-0"
                  >
                    <FileText className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Review Questions
                  </Button>
                </div>
              </div>
            </div>

            {template.ending_note && (
              <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/[0.04] p-4 text-xs text-text">
                <HeartHandshake
                  className="mt-0.5 h-4 w-4 text-primary shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-semibold">Ending Reminder: </span>
                  <span className="text-muted">{template.ending_note}</span>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-text">
                  Interview Recommendation <span className="text-danger">*</span>
                </p>
                <ButtonGroup<InterviewRecommendation>
                  value={recommendation || undefined}
                  onChange={(val) => {
                    if (!readOnly) {
                      setValue('recommendation', val, { shouldDirty: true });
                    }
                  }}
                  options={INTERVIEW_RECOMMENDATION_OPTIONS}
                  disabled={readOnly}
                  fullWidth
                />
                {currentSheet?.recommendation && (
                  <div className="pt-1">
                    <Badge variant={RECOMMENDATION_BADGE_MAP[currentSheet.recommendation].variant}>
                      Current Saved: {RECOMMENDATION_BADGE_MAP[currentSheet.recommendation].label}
                    </Badge>
                  </div>
                )}
              </div>

              <FormTextareaField
                label={
                  recommendation === 'not_recommended'
                    ? 'Remarks (Required — Please elaborate details if not recommended)'
                    : 'Remarks (Please elaborate details if not recommended)'
                }
                rows={4}
                textareaClassName="resize-none"
                placeholder="Summarize overall impression, strengths, concerns, or follow-up items..."
                disabled={readOnly}
                registration={register('overall_remarks')}
              />
            </div>

            {submitErrors.length > 0 && (
              <FormErrorSummary
                errorCount={submitErrors.length}
                title="Please complete required fields before submitting"
                actionLabel={
                  submitErrors[0].step !== 4 ? `Go to Step ${submitErrors[0].step}` : undefined
                }
                onJumpToFirstError={
                  submitErrors[0].step !== 4 ? () => onStepChange(submitErrors[0].step) : undefined
                }
              >
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs">
                  {submitErrors.map((err, idx) => (
                    <li key={idx}>{err.message}</li>
                  ))}
                </ul>
              </FormErrorSummary>
            )}
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              onClick={handlePreviousStep}
              disabled={currentStep === 1}
              className="w-full sm:w-auto"
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Previous
            </Button>
            {!readOnly && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleSaveDraft}
                disabled={isPending}
                className="w-full sm:w-auto"
              >
                {isPending ? (
                  <Spinner size="sm" className="mr-2" aria-hidden="true" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                )}
                Save Draft
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {currentStep < 4 && (
              <Button type="button" onClick={handleNextStep} className="w-full sm:w-auto">
                Next Step
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            {currentStep === 4 && !readOnly && (
              <Button
                type="button"
                onClick={handleSubmitForm}
                disabled={isPending}
                className="w-full sm:w-auto"
              >
                {submitButtonIcon}
                {currentSheet?.status === 'submitted'
                  ? 'Update Submitted Interview'
                  : 'Submit Interview Form'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </WizardStep>
  );
}

interface WizardChecklistRowProps {
  item: InterviewChecklistItem;
  itemNumber?: number;
  application: RecruitmentApplication;
  answer: 'yes' | 'no' | null;
  readOnly: boolean;
  onSelectAnswer: (val: 'yes' | 'no') => void;
  remarksRegistration: ReturnType<ReturnType<typeof useForm<InterviewFormValues>>['register']>;
}

function WizardChecklistRow({
  item,
  itemNumber,
  application,
  answer,
  readOnly,
  onSelectAnswer,
  remarksRegistration,
}: WizardChecklistRowProps) {
  const profileRef = resolveInterviewProfileReference(application, item.profile_ref_key);

  return (
    <div className="grid gap-3 md:grid-cols-12 md:items-start">
      <div className="space-y-1 md:col-span-5">
        <p className="text-xs font-semibold text-text">
          {itemNumber !== undefined ? `${itemNumber}. ` : ''}
          {item.label} <span className="text-danger">*</span>
        </p>
        {item.help_text && <p className="text-[11px] text-muted">{item.help_text}</p>}
        {profileRef && (
          <div className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/[0.05] px-2 py-0.5 text-[11px] font-medium text-primary">
            <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Step 1: {profileRef}</span>
          </div>
        )}
      </div>

      <div className="md:col-span-3">
        <ButtonGroup<'yes' | 'no'>
          size="sm"
          value={answer ?? undefined}
          onChange={(val) => {
            if (!readOnly) onSelectAnswer(val);
          }}
          options={YES_NO_OPTIONS}
          disabled={readOnly}
          fullWidth
        />
      </div>

      <div className="md:col-span-4">
        <FormInputField
          placeholder="Remarks (optional)"
          disabled={readOnly}
          registration={remarksRegistration}
        />
      </div>
    </div>
  );
}

export default InterviewWizardPage;
