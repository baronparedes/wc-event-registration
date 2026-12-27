import { useState } from 'react';

import { CheckCircle2, UserCheck } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';

import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  EmptyState,
  FormSelectField,
  FormTextareaField,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
  MobileCard,
  MobileCardBody,
  MobileCardContent,
  MobileCardHeader,
} from '@/components/ui';
import {
  useBulkSetAppAccessMutation,
  useReconcileAppMembersMutation,
} from '@/hooks/domain/connected-apps';
import { useIsMobileViewport } from '@/hooks/utils';
import type { ConnectedApp, ReconcileMemberRow } from '@/lib/domain/connected-apps';

interface ReconcileFormValues {
  appSlug: string;
  emailsText: string;
}

interface ReconcileMembersTabProps {
  apps: ConnectedApp[];
}

function getStatusBadgeVariant(
  status: ReconcileMemberRow['status'],
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'matched') return 'default';
  if (status === 'inactive') return 'secondary';
  if (status === 'ambiguous') return 'destructive';
  return 'outline';
}

function getStatusLabel(status: ReconcileMemberRow['status']): string {
  if (status === 'matched') return 'Matched';
  if (status === 'inactive') return 'Inactive';
  if (status === 'ambiguous') return 'Ambiguous';
  return 'No Match';
}

export function ReconcileMembersTab({ apps }: ReconcileMembersTabProps) {
  const isMobile = useIsMobileViewport();
  const reconcileMutation = useReconcileAppMembersMutation();
  const bulkMutation = useBulkSetAppAccessMutation();

  const [results, setResults] = useState<ReconcileMemberRow[]>([]);
  const [reconciledAppSlug, setReconciledAppSlug] = useState<string>('');
  const [bulkSuccessCount, setBulkSuccessCount] = useState<number | null>(null);

  const defaultSlug = apps[0]?.slug ?? '';
  const { control, register, handleSubmit } = useForm<ReconcileFormValues>({
    defaultValues: {
      appSlug: defaultSlug,
      emailsText: '',
    },
  });

  const appOptions = apps.map((app) => ({
    value: app.slug,
    label: app.name,
  }));

  const onSubmit = async (values: ReconcileFormValues) => {
    const slug = values.appSlug || defaultSlug;
    if (!slug) return;
    setBulkSuccessCount(null);

    const emails = values.emailsText
      .split(/[\r\n,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    if (emails.length === 0) {
      setResults([]);
      return;
    }

    const rows = await reconcileMutation.mutateAsync({ appSlug: slug, emails });
    setReconciledAppSlug(slug);
    setResults(rows);
  };

  const matchedToGrantIds = results
    .filter((row) => row.status === 'matched' && row.user_id && !row.currently_enabled)
    .map((row) => row.user_id as string);

  const handleBulkGrant = async () => {
    if (!reconciledAppSlug || matchedToGrantIds.length === 0) return;
    const count = await bulkMutation.mutateAsync({
      appSlug: reconciledAppSlug,
      userIds: matchedToGrantIds,
      enabled: true,
    });
    setBulkSuccessCount(count);
    setResults((prev) =>
      prev.map((row) =>
        row.user_id && matchedToGrantIds.includes(row.user_id)
          ? { ...row, currently_enabled: true }
          : row,
      ),
    );
  };

  if (apps.length === 0) {
    return (
      <EmptyState
        icon={<UserCheck className="h-8 w-8" aria-hidden="true" />}
        title="No connected apps registered"
        description="Register a connected app first to reconcile member emails and bulk-grant access."
      />
    );
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-xl border border-border bg-surface p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Controller
            control={control}
            name="appSlug"
            render={({ field }) => (
              <FormSelectField
                label="Connected App"
                placeholder=""
                options={appOptions}
                value={field.value || defaultSlug}
                onChange={field.onChange}
              />
            )}
          />
          <div className="sm:col-span-2">
            <FormTextareaField
              label="Member Emails (one per line or comma-separated)"
              rows={4}
              textareaClassName="resize-none font-mono text-xs"
              placeholder={'volunteer1@example.com\nvolunteer2@example.com'}
              registration={register('emailsText')}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="submit" variant="default" disabled={reconcileMutation.isPending}>
            <UserCheck className="h-4 w-4 mr-1.5" aria-hidden="true" />
            {reconcileMutation.isPending ? 'Checking Emails…' : 'Check Against Welcome Hub'}
          </Button>
        </div>
      </form>

      {reconcileMutation.isError && (
        <AlertBanner
          variant="error"
          title="Reconciliation failed"
          description={reconcileMutation.error.message}
        />
      )}

      {bulkMutation.isError && (
        <AlertBanner
          variant="error"
          title="Bulk grant failed"
          description={bulkMutation.error.message}
        />
      )}

      {bulkSuccessCount !== null && (
        <AlertBanner
          variant="success"
          title="Access enabled"
          description={`Enabled access for ${bulkSuccessCount} matched member(s).`}
        />
      )}

      {results.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">
              Checked <span className="font-semibold text-text">{results.length}</span> email(s) •{' '}
              <span className="font-semibold text-text">{matchedToGrantIds.length}</span> ready to
              enable
            </p>
            {matchedToGrantIds.length > 0 && (
              <Button
                type="button"
                variant="default"
                disabled={bulkMutation.isPending}
                onClick={handleBulkGrant}
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" aria-hidden="true" />
                {bulkMutation.isPending
                  ? 'Enabling…'
                  : `Enable Access for ${matchedToGrantIds.length} Matched`}
              </Button>
            )}
          </div>

          {isMobile ? (
            <div className="space-y-3">
              {results.map((row) => (
                <MobileCard key={row.email}>
                  <MobileCardHeader>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {row.full_name && (
                        <Avatar
                          size="xs"
                          name={row.full_name}
                          avatarObjectKey={row.avatar_object_key}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-text truncate">{row.email}</p>
                        {row.full_name && (
                          <p className="text-xs text-muted truncate">
                            {row.full_name} {row.member_id ? `(${row.member_id})` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge variant={getStatusBadgeVariant(row.status)}>
                      {getStatusLabel(row.status)}
                    </Badge>
                  </MobileCardHeader>
                  <MobileCardBody>
                    <MobileCardContent>
                      <span className="text-xs text-muted">
                        Access: {row.currently_enabled ? 'Enabled' : 'Not enabled'}
                      </span>
                    </MobileCardContent>
                  </MobileCardBody>
                </MobileCard>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              <ListTable>
                <ListTableHead>
                  <ListTableHeaderRow>
                    <ListTableHeaderCell>Email</ListTableHeaderCell>
                    <ListTableHeaderCell>Match Status</ListTableHeaderCell>
                    <ListTableHeaderCell>Member</ListTableHeaderCell>
                    <ListTableHeaderCell>App Access</ListTableHeaderCell>
                  </ListTableHeaderRow>
                </ListTableHead>
                <ListTableBody>
                  {results.map((row) => (
                    <ListTableRow key={row.email}>
                      <ListTableCell className="font-mono text-xs">{row.email}</ListTableCell>
                      <ListTableCell>
                        <Badge variant={getStatusBadgeVariant(row.status)}>
                          {getStatusLabel(row.status)}
                        </Badge>
                      </ListTableCell>
                      <ListTableCell>
                        {row.full_name ? (
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar
                              size="xs"
                              name={row.full_name}
                              avatarObjectKey={row.avatar_object_key}
                            />
                            <span className="text-sm text-text truncate">
                              {row.full_name}{' '}
                              {row.member_id && (
                                <span className="text-muted text-xs">({row.member_id})</span>
                              )}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </ListTableCell>
                      <ListTableCell>
                        <Badge variant={row.currently_enabled ? 'default' : 'outline'}>
                          {row.currently_enabled ? 'Enabled' : 'Not enabled'}
                        </Badge>
                      </ListTableCell>
                    </ListTableRow>
                  ))}
                </ListTableBody>
              </ListTable>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
