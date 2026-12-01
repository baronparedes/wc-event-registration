import { MessageSquare } from 'lucide-react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import type { RecruiterNote } from '@/lib/domain/recruitment';

import { StepRecruiterNotesThread } from './StepRecruiterNotesThread';

export interface StepRecruiterNotesDialogProps {
  isOpen: boolean;
  onClose: () => void;
  applicationId: string;
  stepNumber: number;
  stepTitle: string;
  notes: RecruiterNote[];
  isCompletedStep?: boolean;
  autoFocusComposer?: boolean;
}

export function StepRecruiterNotesDialog({
  isOpen,
  onClose,
  applicationId,
  stepNumber,
  stepTitle,
  notes,
  isCompletedStep = false,
  autoFocusComposer = false,
}: StepRecruiterNotesDialogProps) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      role="dialog"
      aria-label={`Recruiter Notes for Step ${stepNumber}`}
    >
      <Dialog.Header showCloseButton onClose={onClose}>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <Dialog.Title className="text-base sm:text-lg">
            Recruiter Notes — Step {stepNumber}: {stepTitle}
          </Dialog.Title>
          <Badge variant="secondary" className="text-[10px] py-0 px-1.5 font-normal">
            {notes.length}
          </Badge>
        </div>
        <Dialog.Description className="mt-0.5 text-xs text-muted">
          Internal feedback and candidate observations recorded for this step.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="mt-3">
        <StepRecruiterNotesThread
          applicationId={applicationId}
          stepNumber={stepNumber}
          stepTitle={stepTitle}
          notes={notes}
          isCompletedStep={isCompletedStep}
          hideHeader
          hideBorder
          autoFocusComposer={autoFocusComposer}
        />
      </Dialog.Body>

      <Dialog.Footer bordered className="mt-4 pt-3">
        <Button variant="primaryOutline" size="sm" onClick={onClose} className="w-full sm:w-auto">
          Close
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
