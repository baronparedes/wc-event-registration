import { useState } from 'react';

import { Check, Copy, Mail, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';

import {
  Button,
  ButtonGroup,
  type ButtonGroupOption,
  ContactButtons,
  ViberIcon,
} from '@/components/ui';
import type { TimeSlot } from '@/hooks/domain/members';
import type { RecommendStandInResponse } from '@/lib/domain/hub-calendar';
import type { AdminMember } from '@/lib/domain/members';

import { ServiceScheduleAvatar } from '../ServiceScheduleAvatar';
import { type ChannelTab, cleanPhoneNumber, getPersonalizedStandInMessage } from './standInUtils';

const CHANNEL_OPTIONS: ButtonGroupOption<ChannelTab>[] = [
  { value: 'viber', label: 'Viber', icon: <ViberIcon className="h-3.5 w-3.5" /> },
  { value: 'sms', label: 'SMS', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { value: 'email', label: 'Email', icon: <Mail className="h-3.5 w-3.5" /> },
];

export interface StandInOutreachPanelProps {
  recommendationData: RecommendStandInResponse;
  selectedMembers: AdminMember[];
  targetDate: string;
  timeSlot: TimeSlot;
  role: string;
}

export function StandInOutreachPanel({
  recommendationData,
  selectedMembers,
  targetDate,
  timeSlot,
  role,
}: StandInOutreachPanelProps) {
  const [activeChannel, setActiveChannel] = useState<ChannelTab>('viber');
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);
  const [isCopiedTemplate, setIsCopiedTemplate] = useState(false);

  const getMessage = (member?: AdminMember | null) =>
    getPersonalizedStandInMessage({
      recommendationData,
      activeChannel,
      targetDate,
      timeSlot,
      role,
      member,
    });

  const previewMember = selectedMembers[0] ?? null;
  const previewMessage = getMessage(previewMember);

  const handleCopyTemplate = async () => {
    const textToCopy =
      activeChannel === 'email' && previewMessage.subject
        ? `Subject: ${previewMessage.subject}\n\n${previewMessage.text}`
        : previewMessage.text;

    try {
      await navigator.clipboard.writeText(textToCopy);
      setIsCopiedTemplate(true);
      toast.success('Invitation template copied to clipboard');
      setTimeout(() => setIsCopiedTemplate(false), 2000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleCopyIndividualMessage = async (member: AdminMember) => {
    const { text, subject } = getMessage(member);
    const textToCopy =
      activeChannel === 'email' && subject ? `Subject: ${subject}\n\n${text}` : text;
    const memberLabel = member.nickname || member.first_name;

    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMemberId(member.id);
      toast.success(`Copied invite for ${memberLabel}`);
      setTimeout(() => setCopiedMemberId(null), 2000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleCopyAllMessages = async () => {
    if (selectedMembers.length === 0) {
      toast.error('No volunteers selected');
      return;
    }

    const combined = selectedMembers
      .map((m) => {
        const { text, subject } = getMessage(m);
        const name = m.full_name;
        const phone = m.phone ? ` (${m.phone})` : '';
        const header = `--- ${name}${phone} ---`;
        return activeChannel === 'email' && subject
          ? `${header}\nSubject: ${subject}\n\n${text}`
          : `${header}\n${text}`;
      })
      .join('\n\n');
    const volunteerCountLabel = `${selectedMembers.length} volunteer${
      selectedMembers.length === 1 ? '' : 's'
    }`;

    try {
      await navigator.clipboard.writeText(combined);
      toast.success(`Copied personalized invites for ${volunteerCountLabel}`);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleCopyRecipientList = async () => {
    if (selectedMembers.length === 0) {
      toast.error('No volunteers selected');
      return;
    }

    if (activeChannel === 'email') {
      const emails = selectedMembers
        .map((m) => m.email)
        .filter((e): e is string => Boolean(e))
        .join(', ');
      if (!emails) {
        toast.error('No email addresses found for selected volunteers');
        return;
      }
      try {
        await navigator.clipboard.writeText(emails);
        toast.success(`Copied ${selectedMembers.length} email addresses`);
      } catch {
        toast.error('Failed to copy to clipboard');
      }
    } else {
      const numbers = selectedMembers
        .map((m) => cleanPhoneNumber(m.phone) || m.phone)
        .filter((p): p is string => Boolean(p))
        .join(', ');
      if (!numbers) {
        toast.error('No phone numbers found for selected volunteers');
        return;
      }
      try {
        await navigator.clipboard.writeText(numbers);
        toast.success(`Copied ${selectedMembers.length} contact numbers`);
      } catch {
        toast.error('Failed to copy to clipboard');
      }
    }
  };

  return (
    <div className="rounded-xl border border-border bg-background/50 p-4 space-y-4">
      {/* Channel Tabs & Bulk Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-text">Channel</span>
          <ButtonGroup<ChannelTab>
            value={activeChannel}
            onChange={(val) => setActiveChannel(val)}
            options={CHANNEL_OPTIONS}
            size="sm"
          />
        </div>

        <div className="text-xs text-muted">
          Recipients:{' '}
          <strong className="text-text font-semibold">{selectedMembers.length} selected</strong>
        </div>
      </div>

      {/* Message Preview */}
      <div className="space-y-3">
        {activeChannel === 'email' && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted">Subject</label>
            <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text">
              {previewMessage.subject}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted">
              Message Preview{' '}
              {previewMember ? `(for ${previewMember.nickname || previewMember.first_name})` : ''}
            </label>
            <span className="text-[11px] text-muted">{previewMessage.text.length} chars</span>
          </div>
          <div className="rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed text-text whitespace-pre-wrap font-sans">
            {previewMessage.text}
          </div>
        </div>

        {/* Bulk Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyAllMessages}
              disabled={selectedMembers.length === 0}
              className="gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy All Messages ({selectedMembers.length})
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyRecipientList}
              disabled={selectedMembers.length === 0}
              className="gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" />
              {activeChannel === 'email' ? 'Copy Email List' : 'Copy Numbers'}
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopyTemplate}
            className="gap-1.5 text-xs text-muted hover:text-text"
          >
            {isCopiedTemplate ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {isCopiedTemplate ? 'Copied' : 'Copy Template'}
          </Button>
        </div>
      </div>

      {/* Individual 1-Click Outreach List */}
      {selectedMembers.length > 0 && (
        <div className="pt-3 border-t border-border space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-text block">
            1-Click Direct Outreach ({selectedMembers.length})
          </span>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {selectedMembers.map((member) => {
              const { text, subject } = getMessage(member);
              const isCopied = copiedMemberId === member.id;

              return (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ServiceScheduleAvatar
                      size="sm"
                      name={member.full_name}
                      avatarObjectKey={member.avatar_object_key}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-semibold text-text truncate block">
                        {member.full_name}
                      </span>
                      <span className="text-[11px] text-muted truncate block">
                        {activeChannel === 'email'
                          ? member.email || 'No email'
                          : member.phone || 'No phone'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => handleCopyIndividualMessage(member)}
                      className="h-7 w-7 p-0 text-muted hover:text-text"
                      title="Copy personalized invite"
                      aria-label={`Copy invite for ${member.full_name}`}
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>

                    {activeChannel === 'email'
                      ? member.email && (
                          <Button
                            asChild
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2.5 text-xs gap-1.5"
                          >
                            <a
                              href={`mailto:${member.email}?subject=${encodeURIComponent(
                                subject,
                              )}&body=${encodeURIComponent(text)}`}
                            >
                              <Mail className="h-3 w-3" />
                              Email
                            </a>
                          </Button>
                        )
                      : member.phone && (
                          <ContactButtons
                            phone={member.phone}
                            message={text}
                            size="sm"
                            variant="default"
                            showCopyFallback={false}
                          />
                        )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
