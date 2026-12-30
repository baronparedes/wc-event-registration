import { useState } from 'react';

import {
  Archive,
  ChevronRight,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Avatar, Badge, Button, ContactButtons, Dialog, Spinner } from '@/components/ui';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useRecruitmentSettingsQuery,
  useUpdateRecruitmentStageMutation,
} from '@/hooks/domain/recruitment';
import {
  RECRUITMENT_STEPS,
  type RecruitmentApplication,
  type RecruitmentStepNumber,
} from '@/lib/domain/recruitment';

import { ApplicantProfilePanel } from './ApplicantProfilePanel';
import { ArchiveApplicantConfirmDialog } from './ArchiveApplicantConfirmDialog';
import { BiblicalSurveyReviewPanel } from './BiblicalSurveyReviewPanel';
import { DGroupEndorsementPanel } from './DGroupEndorsementPanel';
import { PipelineHistoryPanel } from './PipelineHistoryPanel';
import { PipelineStepsPanel } from './PipelineStepsPanel';
import {
  type RecruitmentDialogRecordTab,
  RecruitmentDialogSidebar,
  type RecruitmentDialogView,
} from './RecruitmentDialogSidebar';
import { EvaluationSummaryView } from './evaluation';
import { InterviewSummaryView } from './interview';
import { isStep3CompletedInParallel as checkStep3CompletedInParallel } from './pipelineStepUtils';
import { ShareApplicantInfoDialog } from './share';

interface RecruitmentApplicantDetailDialogProps {
  application?: RecruitmentApplication | null;
  applicationId?: string | null;
  isOpen: boolean;
  onClose: () => void;
}

const RECORD_TAB_LABELS: Record<RecruitmentDialogRecordTab, string> = {
  interview: 'Interview Form',
  evaluation: 'Evaluation Form',
  survey: 'Biblical Survey',
  endorsement: 'DGroup Endorsement',
  profile: 'Applicant Profile',
  history: 'Transaction History',
};

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function RecruitmentApplicantDetailDialog({
  application = null,
  applicationId = null,
  isOpen,
  onClose,
}: RecruitmentApplicantDetailDialogProps) {
  const [activeView, setActiveView] = useState<RecruitmentDialogView>('pipeline');
  const [selectedStepState, setSelectedStepState] = useState<{
    appId: string;
    step: RecruitmentStepNumber;
  } | null>(null);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [archiveMode, setArchiveMode] = useState<'archive' | 'restore'>('archive');
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);

  const { can } = useAdminAuthQuery();
  const canManageRecruitment = can('canManageRecruitment');
  const updateStageMutation = useUpdateRecruitmentStageMutation();

  const targetApplicationId = application?.id ?? applicationId ?? '';

  const { data: detailData, isLoading } = useAdminRecruitmentApplicationDetailQuery(
    targetApplicationId,
    isOpen && !!targetApplicationId,
  );
  const { data: recruitmentSettings } = useRecruitmentSettingsQuery();

  // Use fresh detail data when available, otherwise initial application prop
  const currentApp = detailData?.application ?? application;

  if (!targetApplicationId) return null;

  if (!currentApp) {
    if (!isOpen) return null;

    return (
      <Dialog isOpen={isOpen} onClose={onClose} size="6xl">
        <Dialog.Header showCloseButton onClose={onClose}>
          <Dialog.Title>Recruitment Applicant</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body className="flex min-h-[240px] items-center justify-center">
          {isLoading ? (
            <Spinner size="lg" />
          ) : (
            <p className="text-sm text-muted">Unable to load recruitment applicant details.</p>
          )}
        </Dialog.Body>
      </Dialog>
    );
  }

  const transactions = detailData?.transactions ?? [];
  const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === currentApp.current_step);
  const role = currentApp.confirmed_role ?? currentApp.desired_role;
  const isArchived = currentApp.status === 'archived';
  const isDeployed = currentApp.status === 'deployed';

  const selectedStep: RecruitmentStepNumber =
    selectedStepState?.appId === currentApp.id ? selectedStepState.step : currentApp.current_step;

  const isStep3CompletedInParallel = checkStep3CompletedInParallel(currentApp, transactions);

  const selectedStepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === selectedStep);
  const activeSectionLabel =
    activeView === 'pipeline'
      ? `Step ${selectedStep}: ${selectedStepMeta?.shortLabel ?? ''}`
      : RECORD_TAB_LABELS[activeView];

  const handleSelectStep = (step: RecruitmentStepNumber) => {
    setSelectedStepState({ appId: currentApp.id, step });
    setActiveView('pipeline');
    setIsMobileDrawerOpen(false);
  };

  const handleSelectRecord = (tab: RecruitmentDialogRecordTab) => {
    setActiveView(tab);
    setIsMobileDrawerOpen(false);
  };

  const handleOpenArchiveDialog = (mode: 'archive' | 'restore') => {
    setArchiveMode(mode);
    setIsArchiveDialogOpen(true);
  };

  const handleConfirmArchive = async (notes?: string) => {
    const action = archiveMode === 'archive' ? 'archive_applicant' : 'restore_applicant';
    const normalizedNotes = notes || undefined;
    const successMessage =
      archiveMode === 'archive'
        ? `Archived ${currentApp.full_name}`
        : `Restored ${currentApp.full_name} to active`;

    try {
      await updateStageMutation.mutateAsync({
        action,
        application_id: currentApp.id,
        notes: normalizedNotes,
      });
      toast.success(successMessage);
      setIsArchiveDialogOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Action failed'));
    }
  };

  const sidebarProps = {
    application: currentApp,
    activeView,
    selectedStep,
    isStep3CompletedInParallel,
    endorsement: detailData?.dgroup_endorsement,
    transactionCount: transactions.length,
    onSelectStep: handleSelectStep,
    onSelectRecord: handleSelectRecord,
  };

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onClose={onClose}
        size="6xl"
        className="flex flex-col overflow-hidden p-0 sm:p-0 lg:flex-row"
      >
        {/* Desktop Collapsible Left Sidebar */}
        {isDesktopSidebarOpen && (
          <aside className="hidden shrink-0 flex-col border-r border-border bg-surface-subtle lg:flex lg:w-72">
            <RecruitmentDialogSidebar {...sidebarProps} />
          </aside>
        )}

        {/* Right Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <Dialog.Header
            showCloseButton={false}
            className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6 sm:py-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar
                  name={currentApp.full_name}
                  avatarObjectKey={currentApp.avatar_object_key}
                  size="sm"
                  className="ring-1 ring-border sm:h-12 sm:w-12"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <Dialog.Title>
                      {currentApp.full_name} {currentApp.nickname ? `(${currentApp.nickname})` : ''}
                    </Dialog.Title>
                    {currentApp.application_type === 'reactivation_orientation' && (
                      <Badge variant="accent">Reactivation · Orientation</Badge>
                    )}
                    {currentApp.application_type === 'reactivation_full' && (
                      <Badge variant="secondary">Reactivation · Full</Badge>
                    )}
                    {currentApp.application_type === 'role_upgrade' && (
                      <Badge variant="accent">Dual Role</Badge>
                    )}
                    <Badge variant="outline">{role}</Badge>
                    {isArchived ? (
                      <Badge variant="destructive">Archived</Badge>
                    ) : (
                      <Badge variant="secondary">
                        Step {currentApp.current_step}: {stepMeta?.shortLabel}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Dialog.Description className="mt-0 truncate">
                      {currentApp.email && (
                        <a
                          href={`mailto:${currentApp.email}`}
                          className="hover:text-primary hover:underline"
                        >
                          {currentApp.email}
                        </a>
                      )}
                      {currentApp.email && currentApp.phone ? ' · ' : ''}
                      {currentApp.phone}
                    </Dialog.Description>
                    {(currentApp.phone || currentApp.email) && (
                      <ContactButtons
                        phone={currentApp.phone || undefined}
                        email={currentApp.email || undefined}
                        size="sm"
                        variant="icon"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen((prev) => !prev)}
                  aria-label={
                    isDesktopSidebarOpen ? 'Collapse navigation menu' : 'Expand navigation menu'
                  }
                  aria-expanded={isDesktopSidebarOpen}
                  title={isDesktopSidebarOpen ? 'Collapse menu' : 'Expand menu'}
                  className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-hover hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  {isDesktopSidebarOpen ? (
                    <PanelLeftClose aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
                <Dialog.CloseButton onClick={onClose} />
              </div>
            </div>
          </Dialog.Header>

          {/* Mobile Section Switcher Bar */}
          <div className="shrink-0 border-b border-border bg-surface-subtle/70 px-4 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={isMobileDrawerOpen}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm font-medium text-text shadow-xs transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <span className="flex min-w-0 items-center gap-2">
                <PanelLeft aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate font-semibold">{activeSectionLabel}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-muted">
                <span>Menu</span>
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>

          <Dialog.Body className="mt-0 flex-1 px-4 py-4 sm:px-6 sm:py-5">
            {isLoading && !detailData ? (
              <div className="flex min-h-[250px] items-center justify-center">
                <Spinner size="lg" />
              </div>
            ) : (
              <>
                {activeView === 'pipeline' && (
                  <PipelineStepsPanel
                    application={currentApp}
                    transactions={transactions}
                    endorsement={detailData?.dgroup_endorsement}
                    stepNotes={detailData?.step_notes}
                    interviewSheets={detailData?.interview_sheets}
                    interviewTemplate={recruitmentSettings?.interview_template}
                    onOpenInterviewTab={() => handleSelectRecord('interview')}
                    evaluationSheets={detailData?.evaluation_sheets}
                    evaluationTemplates={recruitmentSettings?.evaluation_templates}
                    onOpenEvaluationTab={() => handleSelectRecord('evaluation')}
                    selectedStep={selectedStep}
                    onSelectStep={handleSelectStep}
                    hideStepperNav={true}
                  />
                )}
                {activeView === 'interview' && (
                  <InterviewSummaryView
                    application={currentApp}
                    transactions={transactions}
                    interviewSheets={detailData?.interview_sheets}
                    interviewTemplate={recruitmentSettings?.interview_template}
                    canEdit={canManageRecruitment}
                  />
                )}
                {activeView === 'evaluation' && (
                  <EvaluationSummaryView
                    application={currentApp}
                    transactions={transactions}
                    evaluationSheets={detailData?.evaluation_sheets}
                    evaluationTemplates={recruitmentSettings?.evaluation_templates}
                    canEdit={canManageRecruitment}
                  />
                )}
                {activeView === 'survey' && <BiblicalSurveyReviewPanel application={currentApp} />}
                {activeView === 'endorsement' && (
                  <DGroupEndorsementPanel
                    application={currentApp}
                    endorsement={detailData?.dgroup_endorsement}
                    endorsementHistory={detailData?.dgroup_endorsement_history}
                  />
                )}
                {activeView === 'profile' && (
                  <ApplicantProfilePanel
                    application={currentApp}
                    endorsement={detailData?.dgroup_endorsement}
                  />
                )}
                {activeView === 'history' && (
                  <PipelineHistoryPanel application={currentApp} transactions={transactions} />
                )}
              </>
            )}
          </Dialog.Body>

          <Dialog.Footer className="mt-0 shrink-0 px-4 py-3 sm:px-6 sm:py-4">
            {canManageRecruitment && isArchived && (
              <Button
                type="button"
                variant="primaryOutline"
                size="md"
                onClick={() => handleOpenArchiveDialog('restore')}
                className="justify-center gap-1.5 sm:mr-auto"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restore to Active</span>
              </Button>
            )}
            {canManageRecruitment && !isArchived && !isDeployed && (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => handleOpenArchiveDialog('archive')}
                className="justify-center gap-1.5 border-danger/40 text-danger hover:bg-danger/10 hover:text-danger sm:mr-auto"
              >
                <Archive className="h-4 w-4" />
                <span>Archive</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setIsShareDialogOpen(true)}
              className="justify-center gap-1.5"
            >
              <Printer className="h-4 w-4" />
              <span>Share / Print</span>
            </Button>

            <Button
              type="button"
              variant="primaryOutline"
              size="md"
              onClick={onClose}
              className="justify-center"
            >
              Close
            </Button>
          </Dialog.Footer>
        </div>

        {/* Mobile Slide-Over Navigation Drawer */}
        {isMobileDrawerOpen && (
          <div className="fixed inset-0 z-[60] flex lg:hidden">
            <div
              role="region"
              aria-label="Recruitment navigation drawer"
              className="relative z-10 flex h-full w-[min(85%,320px)] flex-col border-r border-border bg-surface-subtle shadow-xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
                <span className="font-heading text-sm font-semibold text-text">Navigation</span>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-hover hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <RecruitmentDialogSidebar {...sidebarProps} />
              </div>
            </div>
            <button
              type="button"
              aria-label="Close navigation overlay"
              onClick={() => setIsMobileDrawerOpen(false)}
              className="flex-1 cursor-default bg-black/40 outline-none"
            />
          </div>
        )}
      </Dialog>

      {isArchiveDialogOpen && (
        <ArchiveApplicantConfirmDialog
          isOpen={isArchiveDialogOpen}
          onClose={() => setIsArchiveDialogOpen(false)}
          onConfirm={handleConfirmArchive}
          isPending={updateStageMutation.isPending}
          mode={archiveMode}
          applicant={{
            name: `${currentApp.full_name}${currentApp.nickname ? ` (${currentApp.nickname})` : ''}`,
            email: currentApp.email,
            phone: currentApp.phone || undefined,
            role,
            currentStep: currentApp.current_step,
            avatarObjectKey: currentApp.avatar_object_key,
          }}
        />
      )}

      {isShareDialogOpen && (
        <ShareApplicantInfoDialog
          isOpen={isShareDialogOpen}
          onClose={() => setIsShareDialogOpen(false)}
          application={currentApp}
          transactions={transactions}
          endorsement={detailData?.dgroup_endorsement}
        />
      )}
    </>
  );
}
