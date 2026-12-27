import { useState } from 'react';

import { Check, Copy, ExternalLink, Filter } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { Avatar, Badge, Button, Dialog, UnderlineTabs } from '@/components/ui';
import {
  AUDIT_SOURCE_META,
  type AdminAuditLogItem,
  extractAuditDiffEntries,
  formatAuditSlugLabel,
  getAuditActionMeta,
  getAuditResourceTypeLabel,
  resolveAuditResourceRoute,
} from '@/lib/domain/admin-audit';
import { formatDateTime } from '@/lib/infrastructure';

export interface AuditLogDetailDialogProps {
  log: AdminAuditLogItem | null;
  isOpen: boolean;
  onClose: () => void;
  onFilterByRequestId: (requestId: string) => void;
}

type DetailTab = 'changes' | 'json';

function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.length > 0 ? value : '""';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function AuditLogDetailDialog({
  log,
  isOpen,
  onClose,
  onFilterByRequestId,
}: AuditLogDetailDialogProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('changes');
  const [copiedField, setCopiedField] = useState<'request_id' | 'json' | null>(null);

  if (!log) {
    return null;
  }

  const actionMeta = getAuditActionMeta(log.action);
  const resourceTypeLabel = getAuditResourceTypeLabel(log.resource_type);
  const sourceMeta = AUDIT_SOURCE_META[log.source] ?? AUDIT_SOURCE_META.trigger;
  const resourceRoute = resolveAuditResourceRoute(log.resource_type, log.resource_id, log.metadata);
  const diffEntries = extractAuditDiffEntries(log.metadata);
  const actorDisplayName =
    log.actor_name ||
    log.actor_email ||
    (log.source === 'cron' ? 'Automated Cron' : 'System Process');

  const topLevelContextEntries = Object.entries(log.metadata).filter(
    ([key]) => key !== 'changed_fields',
  );

  const rawJsonText = JSON.stringify(log.metadata, null, 2);

  async function handleCopyText(value: string, field: 'request_id' | 'json', label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(`${label} copied to clipboard.`);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      toast.error(`Unable to copy ${label.toLowerCase()}.`);
    }
  }

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="3xl">
      <Dialog.Header showCloseButton onClose={onClose}>
        <div className="flex flex-wrap items-center gap-2">
          <Dialog.Title>{actionMeta.label}</Dialog.Title>
          <Badge variant={actionMeta.variant}>{log.action}</Badge>
          <Badge variant={sourceMeta.variant}>{sourceMeta.label}</Badge>
        </div>
        <Dialog.Description>
          Recorded {formatDateTime(log.created_at)} &bull; Log ID:{' '}
          <code className="font-mono text-xs">{log.id}</code>
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        {/* Actor & Resource Summary Grid */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-subtle p-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Actor</p>
            <div className="flex items-center gap-2.5">
              <Avatar
                avatarObjectKey={log.actor_avatar_object_key}
                name={actorDisplayName}
                className="h-9 w-9 ring-1 ring-border"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-text">{actorDisplayName}</p>
                  {log.actor_role && (
                    <Badge variant="secondary">{formatAuditSlugLabel(log.actor_role)}</Badge>
                  )}
                </div>
                {log.actor_email && (
                  <p className="truncate text-xs text-muted">{log.actor_email}</p>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Target Resource
            </p>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{resourceTypeLabel}</Badge>
                {resourceRoute && (
                  <Link
                    to={resourceRoute}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Open Resource
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
              {log.resource_id && (
                <p className="break-all font-mono text-xs text-muted">{log.resource_id}</p>
              )}
            </div>
          </div>
        </div>

        {/* Correlation Request ID Bar */}
        {log.request_id && (
          <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted">Request Correlation ID</p>
              <p className="truncate font-mono text-xs text-text">{log.request_id}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primaryOutline"
                size="sm"
                onClick={() => void handleCopyText(log.request_id!, 'request_id', 'Request ID')}
              >
                {copiedField === 'request_id' ? (
                  <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                )}
                Copy ID
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  onFilterByRequestId(log.request_id!);
                  onClose();
                }}
              >
                <Filter className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Filter by Request ID
              </Button>
            </div>
          </div>
        )}

        {/* Section Tabs: Structured Changes vs Raw JSON */}
        <UnderlineTabs
          value={activeTab}
          onChange={(next) => setActiveTab(next)}
          ariaLabel="Audit payload view"
          options={[
            {
              value: 'changes',
              label: 'Details & Field Changes',
              badge: diffEntries.length > 0 ? diffEntries.length : undefined,
            },
            {
              value: 'json',
              label: 'Raw Metadata JSON',
            },
          ]}
        />

        {activeTab === 'changes' ? (
          <div className="max-h-[45vh] space-y-4 overflow-y-auto pr-1">
            {diffEntries.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-left text-xs">
                  <thead className="bg-surface-subtle">
                    <tr>
                      <th className="px-3 py-2 font-semibold text-muted">Field</th>
                      <th className="px-3 py-2 font-semibold text-muted">Before</th>
                      <th className="px-3 py-2 font-semibold text-muted">After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-surface">
                    {diffEntries.map((entry) => (
                      <tr key={entry.path} className="align-top">
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-text">
                          {entry.path}
                        </td>
                        <td className="max-w-[16rem] break-words px-3 py-2 font-mono text-muted">
                          <pre className="whitespace-pre-wrap font-mono text-xs">
                            {formatDiffValue(entry.before)}
                          </pre>
                        </td>
                        <td className="max-w-[16rem] break-words px-3 py-2 font-mono text-text">
                          <pre className="whitespace-pre-wrap font-mono text-xs">
                            {formatDiffValue(entry.after)}
                          </pre>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {topLevelContextEntries.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Action Context
                </p>
                <dl className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2">
                  {topLevelContextEntries.map(([key, value]) => (
                    <div key={key} className="min-w-0 space-y-0.5">
                      <dt className="text-xs font-medium text-muted">
                        {formatAuditSlugLabel(key)}
                      </dt>
                      <dd className="break-words font-mono text-xs text-text">
                        {formatDiffValue(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              diffEntries.length === 0 && (
                <p className="rounded-xl border border-border bg-surface-subtle px-4 py-6 text-center text-sm text-muted">
                  No additional field changes or metadata recorded for this entry.
                </p>
              )
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex justify-end">
              <Button
                type="button"
                variant="primaryOutline"
                size="sm"
                onClick={() => void handleCopyText(rawJsonText, 'json', 'Metadata JSON')}
              >
                {copiedField === 'json' ? (
                  <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                )}
                Copy JSON
              </Button>
            </div>
            <pre className="max-h-[42vh] overflow-auto rounded-xl border border-border bg-surface-subtle p-4 font-mono text-xs text-text">
              {rawJsonText}
            </pre>
          </div>
        )}
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="primaryOutline" size="sm" onClick={onClose}>
          Close
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
