import { useState } from 'react';

import { Archive, Printer, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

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
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useRecruitmentSettingsQuery,
  useUpdateRecruitmentStageMutation,
} from '@/hooks/domain/recruitment';
import { RECRUITMENT_STEPS, type RecruitmentApplication } from '@/lib/domain/recruitment';

import { ApplicantProfilePanel } from './ApplicantProfilePanel';
import { ArchiveApplicantConfirmDialog } from './ArchiveApplicantConfirmDialog';
import { BiblicalSurveyReviewPanel } from './BiblicalSurveyReviewPanel';
import { DGroupEndorsementPanel } from './DGroupEndorsementPanel';
import { PipelineHistoryPanel } from './PipelineHistoryPanel';
import { PipelineStepsPanel } from './PipelineStepsPanel';
import { EvaluationSummaryView } from './evaluation';
import { InterviewSummaryView } from './interview';
import { ShareApplicantInfoDialog } from './share';

interface RecruitmentApplicantDetailDialogProps {
  application?: RecruitmentApplication | null;
  applicationId?: string | null;
  isOpen: boolean;
  onClose: () => void;
}

type DialogTab =
  | 'pipeline'
  | 'interview'
  | 'evaluation'
  | 'survey'
  | 'endorsement'
  | 'profile'
  | 'history';

const TAB_OPTIONS: Array<{ value: DialogTab; label: string }> = [
  { value: 'pipeline', label: '9-Step Pipeline' },
  { value: 'interview', label: 'Interview Form' },
  { value: 'evaluation', label: 'Evaluation Form' },
  { value: 'survey', label: 'Biblical Survey' },
  { value: 'endorsement', label: 'DGroup Endorsement' },
  { value: 'profile', label: 'Applicant Profile' },
  { value: 'history', label: 'Transaction History' },
];

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function RecruitmentApplicantDetailDialog({
  application = null,
  applicationId = null,
  isOpen,
  onClose,
}: RecruitmentApplicantDetailDialogProps) {
  const [activeTab, setActiveTab] = useState<DialogTab>('pipeline');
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
      <Dialog
        isOpen={isOpen}
        onClose={onClose}
        size="6xl"
        className="flex h-full flex-col sm:h-auto sm:max-h-[90vh]"
        containerClassName="overflow-hidden sm:overflow-y-auto"
      >
        <Dialog.Header showCloseButton onClose={onClose} className="shrink-0">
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

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onClose={onClose}
        size="6xl"
        className="flex flex-col h-full sm:h-auto sm:max-h-[90vh]"
        containerClassName="overflow-hidden sm:overflow-y-auto"
      >
        <Dialog.Header showCloseButton onClose={onClose} className="shrink-0">
          <div className="flex items-center gap-3 w-full pr-6">
            <Avatar
              name={currentApp.full_name}
              avatarObjectKey={currentApp.avatar_object_key}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Dialog.Title>
                  {currentApp.full_name} {currentApp.nickname ? `(${currentApp.nickname})` : ''}
                </Dialog.Title>
                {currentApp.application_type === 'reactivation_orientation' && (
                  <Badge variant="accent">Reactivation · Orientation</Badge>
                )}
                {currentApp.application_type === 'reactivation_full' && (
                  <Badge variant="secondary">Reactivation · Full</Badge>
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
                <Dialog.Description className="truncate">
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
        </Dialog.Header>

        <div className="mt-4 border-b border-border pb-3 shrink-0">
          <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as DialogTab)}>
            <TabsList containerClassName="justify-center" className="w-auto">
              {TAB_OPTIONS.filter(
                (tab) =>
                  tab.value !== 'interview' ||
                  currentApp.application_type !== 'reactivation_orientation',
              ).map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <Dialog.Body className="flex flex-1 min-h-0 flex-col">
          <div className="flex-1 overflow-y-auto px-1.5 py-1">
            {isLoading && !detailData ? (
              <div className="flex min-h-[250px] items-center justify-center">
                <Spinner size="lg" />
              </div>
            ) : (
              <>
                {activeTab === 'pipeline' && (
                  <PipelineStepsPanel
                    application={currentApp}
                    transactions={transactions}
                    endorsement={detailData?.dgroup_endorsement}
                    stepNotes={detailData?.step_notes}
                    interviewSheets={detailData?.interview_sheets}
                    interviewTemplate={recruitmentSettings?.interview_template}
                    onOpenInterviewTab={() => setActiveTab('interview')}
                    evaluationSheets={detailData?.evaluation_sheets}
                    evaluationTemplates={recruitmentSettings?.evaluation_templates}
                    onOpenEvaluationTab={() => setActiveTab('evaluation')}
                  />
                )}
                {activeTab === 'interview' && (
                  <InterviewSummaryView
                    application={currentApp}
                    transactions={transactions}
                    interviewSheets={detailData?.interview_sheets}
                    interviewTemplate={recruitmentSettings?.interview_template}
                    canEdit={canManageRecruitment}
                  />
                )}
                {activeTab === 'evaluation' && (
                  <EvaluationSummaryView
                    application={currentApp}
                    transactions={transactions}
                    evaluationSheets={detailData?.evaluation_sheets}
                    evaluationTemplates={recruitmentSettings?.evaluation_templates}
                    canEdit={canManageRecruitment}
                  />
                )}
                {activeTab === 'survey' && <BiblicalSurveyReviewPanel application={currentApp} />}
                {activeTab === 'endorsement' && (
                  <DGroupEndorsementPanel
                    application={currentApp}
                    endorsement={detailData?.dgroup_endorsement}
                    endorsementHistory={detailData?.dgroup_endorsement_history}
                  />
                )}
                {activeTab === 'profile' && (
                  <ApplicantProfilePanel
                    application={currentApp}
                    endorsement={detailData?.dgroup_endorsement}
                  />
                )}
                {activeTab === 'history' && (
                  <PipelineHistoryPanel application={currentApp} transactions={transactions} />
                )}
              </>
            )}
          </div>
        </Dialog.Body>

        <Dialog.Footer className="shrink-0 mt-4">
          {canManageRecruitment && isArchived && (
            <Button
              type="button"
              variant="primaryOutline"
              size="md"
              onClick={() => handleOpenArchiveDialog('restore')}
              className="gap-1.5 justify-center sm:mr-auto"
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
              className="gap-1.5 text-danger hover:text-danger hover:bg-danger/10 border-danger/40 justify-center sm:mr-auto"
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
            className="gap-1.5 justify-center"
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
