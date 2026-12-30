import { useState } from 'react';

import { Check, Copy, ExternalLink, Loader2, Mail, MessageSquare, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import {
  Badge,
  Button,
  ButtonGroup,
  type ButtonGroupOption,
  Dialog,
  FormInputField,
  FormTextareaField,
  ViberIcon,
} from '@/components/ui';
import { useGenerateRecruitmentDraftMutation } from '@/hooks/domain/recruitment/mutations/useGenerateRecruitmentDraftMutation';
import type { OutreachDraft, RecruitmentDraftTone } from '@/lib/domain/recruitment/aiDraftApi';
import { buildMailtoUri, buildSmsUri, buildViberChatUri } from '@/lib/infrastructure';

type OutreachChannel = 'viber' | 'sms' | 'email';

const TONE_OPTIONS: ButtonGroupOption<RecruitmentDraftTone>[] = [
  { value: 'encouraging', label: 'Encouraging' },
  { value: 'pastoral', label: 'Pastoral' },
  { value: 'direct', label: 'Direct' },
];

const CHANNEL_OPTIONS: ButtonGroupOption<OutreachChannel>[] = [
  { value: 'viber', label: 'Viber', icon: <ViberIcon className="h-3.5 w-3.5" /> },
  { value: 'sms', label: 'SMS', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { value: 'email', label: 'Email', icon: <Mail className="h-3.5 w-3.5" /> },
];

export interface RecruitmentFollowUpDraftDialogProps {
  isOpen: boolean;
  onClose: () => void;
  applicationId: string;
  mode: 'applicant_nudge' | 'endorsement_reminder';
  stepNumber?: number;
  recipientName: string;
  applicantName: string;
  recipientPhone?: string | null;
  recipientEmail?: string | null;
}

interface EditableOutreachState {
  viber: string;
  sms: string;
  emailSubject: string;
  emailBody: string;
}

function hydratePlaceholders(
  template: string,
  applicantName: string,
  recipientName: string,
): string {
  return template
    .replaceAll('{{applicant_name}}', applicantName)
    .replaceAll('{{leader_name}}', recipientName);
}

function hydrateOutreachDraft(
  draft: OutreachDraft,
  applicantName: string,
  recipientName: string,
): EditableOutreachState {
  return {
    viber: hydratePlaceholders(draft.viber, applicantName, recipientName),
    sms: hydratePlaceholders(draft.sms, applicantName, recipientName),
    emailSubject: hydratePlaceholders(draft.email.subject, applicantName, recipientName),
    emailBody: hydratePlaceholders(draft.email.body, applicantName, recipientName),
  };
}

function getChannelMessage(draft: EditableOutreachState | null, channel: OutreachChannel): string {
  if (!draft) return '';
  if (channel === 'viber') return draft.viber;
  if (channel === 'sms') return draft.sms;
  return draft.emailBody;
}

function getChannelMessageLabel(channel: OutreachChannel): string {
  if (channel === 'email') return 'Email Body';
  if (channel === 'sms') return 'SMS Message';
  return 'Viber Message';
}

function getContactAvailabilityHint(
  channel: OutreachChannel,
  recipientPhone?: string | null,
  recipientEmail?: string | null,
): string {
  if (channel === 'email') {
    return recipientEmail
      ? `Email: ${recipientEmail}`
      : 'No email address on file for this recipient.';
  }
  return recipientPhone
    ? `Phone: ${recipientPhone}`
    : 'No phone number on file for this recipient.';
}

export function RecruitmentFollowUpDraftDialog({
  isOpen,
  onClose,
  applicationId,
  mode,
  stepNumber,
  recipientName,
  applicantName,
  recipientPhone,
  recipientEmail,
}: RecruitmentFollowUpDraftDialogProps) {
  const [tone, setTone] = useState<RecruitmentDraftTone>('encouraging');
  const [activeChannel, setActiveChannel] = useState<OutreachChannel>('viber');
  const [editableDraft, setEditableDraft] = useState<EditableOutreachState | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  const generateMutation = useGenerateRecruitmentDraftMutation();

  const dialogTitle =
    mode === 'endorsement_reminder' ? 'Draft DGroup Leader Reminder' : 'Draft Applicant Follow-Up';

  const dialogSubtitle =
    mode === 'endorsement_reminder'
      ? `Recipient: ${recipientName} (for ${applicantName})`
      : `Recipient: ${applicantName}`;

  const handleClose = () => {
    setEditableDraft(null);
    setIsCopied(false);
    generateMutation.reset();
    onClose();
  };

  const handleGenerate = async () => {
    setIsCopied(false);
    try {
      const response = await generateMutation.mutateAsync({
        applicationId,
        mode,
        tone,
        stepNumber,
      });

      if (response.draft.mode === 'coaching_feedback') {
        throw new Error('Unexpected draft format returned');
      }

      setEditableDraft(hydrateOutreachDraft(response.draft, applicantName, recipientName));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to generate follow-up draft');
    }
  };

  const activeMessage = getChannelMessage(editableDraft, activeChannel);
  const activeSubject = editableDraft?.emailSubject ?? '';

  const handleMessageChange = (nextValue: string) => {
    setEditableDraft((prev) => {
      if (!prev) return prev;
      if (activeChannel === 'viber') return { ...prev, viber: nextValue };
      if (activeChannel === 'sms') return { ...prev, sms: nextValue };
      return { ...prev, emailBody: nextValue };
    });
  };

  const handleSubjectChange = (nextValue: string) => {
    setEditableDraft((prev) => (prev ? { ...prev, emailSubject: nextValue } : prev));
  };

  const handleCopy = async () => {
    if (!editableDraft) return;
    const textToCopy =
      activeChannel === 'email' && activeSubject.trim()
        ? `Subject: ${activeSubject.trim()}\n\n${activeMessage}`
        : activeMessage;

    if (!textToCopy.trim()) {
      toast.error('Nothing to copy');
      return;
    }

    try {
      await navigator.clipboard.writeText(textToCopy);
      setIsCopied(true);
      toast.success('Draft copied to clipboard');
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const directViberHref =
    recipientPhone && activeMessage.trim()
      ? buildViberChatUri(recipientPhone, { text: activeMessage.trim() })
      : '';
  const viberHref =
    directViberHref ||
    (activeMessage.trim()
      ? `viber://forward?text=${encodeURIComponent(activeMessage.trim())}`
      : '');
  const smsHref =
    recipientPhone && activeMessage.trim()
      ? buildSmsUri(recipientPhone, { body: activeMessage.trim() })
      : '';
  const mailtoHref =
    recipientEmail && activeMessage.trim()
      ? buildMailtoUri(recipientEmail, {
          subject: activeSubject.trim(),
          body: activeMessage.trim(),
        })
      : '';

  const hasDraft = editableDraft !== null;
  const isGenerating = generateMutation.isPending;
  let generateButtonLabel = 'Draft with Hub AI';
  if (isGenerating) {
    generateButtonLabel = 'Drafting...';
  } else if (hasDraft) {
    generateButtonLabel = 'Regenerate';
  }

  return (
    <Dialog isOpen={isOpen} onClose={handleClose} size="lg">
      <Dialog.Header onClose={handleClose}>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <Dialog.Title>{dialogTitle}</Dialog.Title>
          <Badge variant="secondary" className="text-[10px]">
            Hub AI
          </Badge>
        </div>
        <Dialog.Description>{dialogSubtitle}</Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        {/* Tone Selector & Generate Control */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-border bg-surface-subtle p-3">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-text block">Tone</span>
            <ButtonGroup<RecruitmentDraftTone>
              value={tone}
              onChange={setTone}
              options={TONE_OPTIONS}
              size="sm"
            />
          </div>

          <Button
            type="button"
            variant={hasDraft ? 'outline' : 'default'}
            size="sm"
            onClick={handleGenerate}
            disabled={isGenerating}
            className="gap-1.5 self-start sm:self-end"
          >
            {isGenerating && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {!isGenerating && hasDraft && <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            {!isGenerating && !hasDraft && (
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {generateButtonLabel}
          </Button>
        </div>

        {/* Error feedback */}
        {generateMutation.isError && (
          <div
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
          >
            {generateMutation.error?.message || 'Unable to generate draft. Please try again.'}
          </div>
        )}

        {/* Empty prompt state before generation */}
        {!hasDraft && !isGenerating && (
          <div className="rounded-lg border border-dashed border-border bg-background/50 p-6 text-center space-y-2">
            <p className="text-sm font-medium text-text">Ready to draft a personalized follow-up</p>
            <p className="text-xs text-muted">
              Choose a tone above and click <strong>Draft with Hub AI</strong> to create Viber, SMS,
              and Email messages tailored to this applicant&apos;s current pipeline stage.
            </p>
          </div>
        )}

        {/* Draft Editor & Channel Controls */}
        {hasDraft && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <ButtonGroup<OutreachChannel>
                value={activeChannel}
                onChange={(channel) => {
                  setActiveChannel(channel);
                  setIsCopied(false);
                }}
                options={CHANNEL_OPTIONS}
                size="sm"
              />

              <div className="flex items-center gap-2 text-xs text-muted">
                <Badge variant="outline">{activeMessage.length} chars</Badge>
              </div>
            </div>

            {activeChannel === 'email' && (
              <FormInputField
                id="recruitment-followup-subject"
                label="Email Subject"
                value={activeSubject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                placeholder="Enter email subject"
              />
            )}

            <FormTextareaField
              id="recruitment-followup-message"
              label={getChannelMessageLabel(activeChannel)}
              value={activeMessage}
              onChange={(e) => handleMessageChange(e.target.value)}
              rows={activeChannel === 'email' ? 6 : 4}
              textareaClassName="resize-none"
              placeholder="Edit your message before sending"
            />

            {/* Recipient contact availability hint */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs">
              <span className="text-muted">
                {getContactAvailabilityHint(activeChannel, recipientPhone, recipientEmail)}
              </span>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopy}
                  className="gap-1.5"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isCopied ? 'Copied' : 'Copy'}
                </Button>

                {activeChannel === 'viber' &&
                  (viberHref ? (
                    <Button asChild size="sm" variant="default" className="gap-1.5">
                      <a href={viberHref}>
                        <ViberIcon className="h-3.5 w-3.5" />
                        Open Viber
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </Button>
                  ) : (
                    <Button type="button" size="sm" variant="default" disabled className="gap-1.5">
                      <ViberIcon className="h-3.5 w-3.5" />
                      Open Viber
                    </Button>
                  ))}

                {activeChannel === 'sms' &&
                  (smsHref ? (
                    <Button asChild size="sm" variant="default" className="gap-1.5">
                      <a href={smsHref}>
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        Open SMS
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled
                      title="Phone number is required to open SMS"
                      className="gap-1.5"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      Open SMS
                    </Button>
                  ))}

                {activeChannel === 'email' &&
                  (mailtoHref ? (
                    <Button asChild size="sm" variant="default" className="gap-1.5">
                      <a href={mailtoHref}>
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Email
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled
                      title="Email address is required to open email client"
                      className="gap-1.5"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Open Email
                    </Button>
                  ))}
              </div>
            </div>
          </div>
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
