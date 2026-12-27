import { useEffect, useRef } from 'react';

import { createPortal } from 'react-dom';

import type { RecruitmentApplicationDetail, SurveyQuestionItem } from '@/lib/domain/recruitment';
import { ensureResourcesReady } from '@/lib/infrastructure';
import { ApplicantInfoShareCard } from '@/pages/admin/recruitment/components/dialog/share';

export type PrintAllRecruitmentsJob = {
  isoDateKey: string;
  items: RecruitmentApplicationDetail[];
  surveyQuestions: SurveyQuestionItem[];
};

type PrintAllRecruitmentsPortalProps = {
  job: PrintAllRecruitmentsJob | null;
  onComplete: () => void;
};

const ALL_SECTIONS = {
  emergencyContact: true,
  pipelineProgress: true,
  surveySummary: true,
};

export function PrintAllRecruitmentsPortal({ job, onComplete }: PrintAllRecruitmentsPortalProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const previousTitleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!job) return;

    let cancelled = false;
    document.body.classList.add('printing-sheet');

    if (previousTitleRef.current === null) {
      previousTitleRef.current = document.title;
    }
    document.title = `Scheduled Applicants — ${job.isoDateKey}`;

    const restore = () => {
      document.body.classList.remove('printing-sheet');
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
    };

    const handleAfterPrint = () => {
      restore();
      onComplete();
    };

    window.addEventListener('afterprint', handleAfterPrint);

    const triggerPrint = async () => {
      const element = sheetRef.current;
      if (element) {
        await ensureResourcesReady(element);
      }
      if (cancelled) return;
      window.print();
    };

    const rafId = window.requestAnimationFrame(() => {
      void triggerPrint();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('afterprint', handleAfterPrint);
      restore();
    };
  }, [job, onComplete]);

  if (!job || typeof document === 'undefined') return null;

  return createPortal(
    <div ref={sheetRef} className="print-only-sheet hidden print:block theme-light">
      {job.items.map((detail, index) => (
        <div
          key={detail.application.id}
          className={index < job.items.length - 1 ? 'print-page-break' : undefined}
        >
          <ApplicantInfoShareCard
            application={detail.application}
            transactions={detail.transactions}
            endorsement={detail.dgroup_endorsement}
            surveyQuestions={job.surveyQuestions}
            sections={ALL_SECTIONS}
            fluidWidth
          />
        </div>
      ))}
    </div>,
    document.body,
  );
}
