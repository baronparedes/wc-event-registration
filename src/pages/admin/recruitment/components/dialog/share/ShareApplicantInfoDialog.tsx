import { useEffect, useRef, useState } from 'react';

import { createPortal } from 'react-dom';

import { Printer } from 'lucide-react';

import { Button, Dialog, ImageCanvas, Spinner } from '@/components/ui';
import { useRecruitmentBriefQuery, useRecruitmentSettingsQuery } from '@/hooks/domain/recruitment';
import type {
  RecruitmentApplication,
  RecruitmentApplicationDetail,
  RecruitmentBriefMode,
  RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';
import { isMobileDevice } from '@/lib/infrastructure';

import { ApplicantInfoShareCard, type ApplicantInfoShareSections } from './ApplicantInfoShareCard';

export interface ShareApplicantInfoDialogProps {
  isOpen: boolean;
  onClose: () => void;
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'];
}

const EXPORT_WIDTH_PX = 920;

const SECTION_TOGGLES: Array<{
  key: 'emergencyContact' | 'pipelineProgress' | 'surveySummary';
  label: string;
}> = [
  { key: 'emergencyContact', label: 'Emergency Contact' },
  { key: 'pipelineProgress', label: '9-Step Pipeline Progress' },
  { key: 'surveySummary', label: 'Biblical Survey Summary' },
];

function resolveShareBriefMode(currentStep: number): RecruitmentBriefMode {
  if (currentStep <= 2) return 'interview_prep';
  if (currentStep <= 5) return 'evaluation_prep';
  return 'deployment_handoff';
}

function buildExportFilename(fullName: string): string {
  const slug = fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `applicant-info-${slug || 'profile'}-${dateStamp}.jpg`;
}

export function ShareApplicantInfoDialog({
  isOpen,
  onClose,
  application,
  transactions,
  endorsement,
}: ShareApplicantInfoDialogProps) {
  const [sections, setSections] = useState<ApplicantInfoShareSections>({
    emergencyContact: true,
    pipelineProgress: true,
    surveySummary: true,
  });
  const [hubAiBriefOverride, setHubAiBriefOverride] = useState<boolean | null>(null);
  const previousTitleRef = useRef<string | null>(null);
  const { data: settings } = useRecruitmentSettingsQuery();
  const surveyQuestions = settings?.survey_questions ?? [];

  const briefMode = resolveShareBriefMode(application.current_step);
  const savedBriefQuery = useRecruitmentBriefQuery(isOpen ? application.id : '', briefMode, {
    readOnly: true,
  });
  const generateBriefQuery = useRecruitmentBriefQuery(isOpen ? application.id : '', briefMode, {
    autoLoad: false,
  });

  const activeBrief = generateBriefQuery.data?.brief ?? savedBriefQuery.data?.brief ?? null;
  const includeHubAiBrief = hubAiBriefOverride ?? Boolean(activeBrief);
  const effectiveSections: ApplicantInfoShareSections = {
    ...sections,
    hubAiBrief: includeHubAiBrief,
  };

  useEffect(() => {
    if (!isOpen) return;

    document.body.classList.add('printing-sheet');

    const restoreTitle = () => {
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
    };

    window.addEventListener('afterprint', restoreTitle);

    return () => {
      document.body.classList.remove('printing-sheet');
      window.removeEventListener('afterprint', restoreTitle);
      restoreTitle();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isMobile = isMobileDevice();
  const exportFilename = buildExportFilename(application.full_name);

  const handleToggleSection = (key: 'emergencyContact' | 'pipelineProgress' | 'surveySummary') => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleHubAiBrief = () => {
    const nextValue = !includeHubAiBrief;
    setHubAiBriefOverride(nextValue);
    if (nextValue && !activeBrief && !generateBriefQuery.isFetching) {
      void generateBriefQuery.refetch();
    }
  };

  const handlePrint = () => {
    if (previousTitleRef.current === null) {
      previousTitleRef.current = document.title;
    }
    document.title = `${application.full_name} — Applicant Info`;
    window.print();
  };

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="print-only-sheet hidden print:block theme-light">
            <ApplicantInfoShareCard
              application={application}
              transactions={transactions}
              endorsement={endorsement}
              surveyQuestions={surveyQuestions}
              aiBrief={activeBrief}
              sections={effectiveSections}
              fluidWidth
            />
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <ImageCanvas.Provider
        filename={exportFilename}
        shareTitle={`${application.full_name} — Applicant Info`}
        messages={{
          downloadSuccess: 'Applicant info image saved',
          downloadError: 'Failed to save applicant info image',
          copySuccess: 'Applicant info image copied to clipboard',
          copyGenerateError: 'Failed to generate applicant info image',
          shareFallbackSuccess: 'Applicant info image downloaded',
          shareError: 'Failed to generate shareable image',
        }}
      >
        <Dialog isOpen={isOpen} onClose={onClose} size="5xl">
          <Dialog.Header showCloseButton onClose={onClose}>
            <Dialog.Title>Share / Print Applicant Info</Dialog.Title>
            <Dialog.Description>
              {isMobile
                ? 'Customize sections, share as an image, or print / save as PDF'
                : 'Customize sections, download or copy as an image, or print / save as PDF'}
            </Dialog.Description>
          </Dialog.Header>

          <Dialog.Body>
            <div className="flex flex-col gap-4">
              {/* Optional Section Toggles */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-surface-subtle px-4 py-3">
                <span className="text-xs font-semibold text-muted">Include sections:</span>
                {SECTION_TOGGLES.map((toggle) => (
                  <label
                    key={toggle.key}
                    className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-text select-none"
                  >
                    <input
                      type="checkbox"
                      checked={sections[toggle.key]}
                      onChange={() => handleToggleSection(toggle.key)}
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    <span>{toggle.label}</span>
                  </label>
                ))}
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-text select-none">
                  <input
                    type="checkbox"
                    checked={includeHubAiBrief}
                    onChange={handleToggleHubAiBrief}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>Hub AI Prep Brief</span>
                  {generateBriefQuery.isFetching && <Spinner size="sm" />}
                </label>
              </div>

              {/* Scrollable Preview Surface */}
              <div className="max-h-[58vh] overflow-auto rounded-xl border border-border bg-surface-subtle p-3 sm:p-5">
                <div className="mx-auto w-fit theme-light shadow-sm">
                  <ApplicantInfoShareCard
                    application={application}
                    transactions={transactions}
                    endorsement={endorsement}
                    surveyQuestions={surveyQuestions}
                    aiBrief={activeBrief}
                    sections={effectiveSections}
                  />
                </div>
              </div>

              {/* Offscreen Fixed-Width Capture Surface */}
              <ImageCanvas hidden width={EXPORT_WIDTH_PX}>
                <ApplicantInfoShareCard
                  application={application}
                  transactions={transactions}
                  endorsement={endorsement}
                  surveyQuestions={surveyQuestions}
                  aiBrief={activeBrief}
                  sections={effectiveSections}
                />
              </ImageCanvas>
            </div>
          </Dialog.Body>

          <Dialog.Footer className="w-full sm:justify-end gap-2.5 sm:gap-3">
            <ImageCanvas.CancelButton onClick={onClose} className="w-full sm:w-auto" />

            <Button
              type="button"
              variant="outline"
              onClick={handlePrint}
              className="w-full sm:w-auto justify-center"
            >
              <Printer className="mr-2 h-4 w-4" />
              Print / Save as PDF
            </Button>

            {isMobile ? (
              <ImageCanvas.Actions
                actions={['copy', 'share']}
                labels={{ copy: 'Copy Image', share: 'Share Image' }}
                buttonClassName="w-full sm:w-auto justify-center"
              />
            ) : (
              <ImageCanvas.Actions
                actions={['copy', 'download', 'share']}
                labels={{ copy: 'Copy Image', download: 'Download Image', share: 'Share' }}
                buttonClassName="w-full sm:w-auto justify-center"
              />
            )}
          </Dialog.Footer>
        </Dialog>
      </ImageCanvas.Provider>

      {printPortal}
    </>
  );
}
