import { useState } from 'react';

import { AlertBanner } from '@/components/ui';
import { ActionButton } from '@/components/ui/ActionLink';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { areAllRequirementsMet, getPublishRequirements } from '@/lib/domain/events';
import type { AdminEvent } from '@/lib/domain/events';

type PublishEventModalProps = {
  eventData: AdminEvent | null;
  isPending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

function PublishEventModal({ eventData, isPending, onConfirm, onClose }: PublishEventModalProps) {
  if (!eventData) return null;

  const requirements = getPublishRequirements(eventData);
  const allFilled = areAllRequirementsMet(eventData);
  const filledCount = requirements.filter((req) => req.filled).length;

  const handleCancel = () => {
    onClose();
  };

  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  return (
    <ConfirmDialog
      isOpen={true}
      title="Publish Event"
      description={
        <div className="space-y-4">
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-800/60 dark:bg-blue-950/45">
            <h4 className="mb-2 font-semibold text-sm text-blue-900 dark:text-blue-200">
              Requirements ({filledCount}/{requirements.length})
            </h4>
            <ul className="space-y-2">
              {requirements.map((req) => (
                <li key={req.key} className="flex items-center gap-2 text-sm">
                  {req.filled ? (
                    <span className="text-emerald-600 dark:text-emerald-400">✓</span>
                  ) : (
                    <span className="text-rose-500 dark:text-rose-400">✗</span>
                  )}
                  <span className={req.filled ? 'text-text' : 'text-rose-600 dark:text-rose-400'}>
                    {req.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {!allFilled && (
            <AlertBanner
              variant="warning"
              description="Event is missing required fields. Please edit and complete before publishing."
            />
          )}
        </div>
      }
      confirmLabel="Publish Event"
      confirmLoadingLabel="Publishing..."
      confirmVariant={allFilled ? 'default' : 'outline'}
      isPending={isPending}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
      disabled={!allFilled}
    />
  );
}

type PublishActionButtonProps = {
  event: AdminEvent;
  isPending: boolean;
  onPublish: (eventId: string, eventTitle: string) => void;
  triggerStyle?: 'action' | 'button';
};

/**
 * Publish button that opens a dialog showing requirements checklist.
 * Manages both button rendering and dialog state internally.
 */
export function PublishActionButton({
  event,
  isPending,
  onPublish,
  triggerStyle = 'action',
}: PublishActionButtonProps) {
  const [selectedEvent, setSelectedEvent] = useState<AdminEvent | null>(null);

  return (
    <>
      {triggerStyle === 'button' ? (
        <Button
          type="button"
          variant="default"
          disabled={isPending}
          onClick={() => setSelectedEvent(event)}
        >
          Publish
        </Button>
      ) : (
        <ActionButton variant="default" onClick={() => setSelectedEvent(event)}>
          Publish
        </ActionButton>
      )}
      <PublishEventModal
        eventData={selectedEvent}
        isPending={isPending}
        onConfirm={() => onPublish(event.id, event.title)}
        onClose={() => setSelectedEvent(null)}
      />
    </>
  );
}
