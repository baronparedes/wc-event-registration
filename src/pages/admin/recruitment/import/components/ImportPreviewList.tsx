import { AlertCircle, AlertTriangle, CheckCircle2, FileText } from 'lucide-react';

import {
  Avatar,
  Badge,
  EmptyState,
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
  MobileCardContentItem,
  MobileCardDivider,
  MobileCardHeader,
} from '@/components/ui';
import { useIsMobileViewport } from '@/hooks/utils';
import type { GlcStatus, RecruitmentImportPreviewRow } from '@/lib/domain/recruitment';

export interface ImportPreviewListProps {
  rows: RecruitmentImportPreviewRow[];
}

function getGlcBadgeVariant(status: GlcStatus): 'secondary' | 'accent' | 'outline' {
  if (status === 'Completed') return 'secondary';
  if (status === 'Ongoing') return 'accent';
  return 'outline';
}

function ValidationStatusPill({ row }: { row: RecruitmentImportPreviewRow }) {
  if (row.isValid) {
    return (
      <Badge variant="secondary" className="gap-1">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Ready
      </Badge>
    );
  }

  if (row.isDuplicate) {
    return (
      <Badge variant="accent" className="gap-1">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Duplicate (Skip)
      </Badge>
    );
  }

  return (
    <Badge variant="destructive" className="gap-1">
      <AlertCircle className="h-3 w-3" aria-hidden="true" />
      Invalid
    </Badge>
  );
}

function ValidationStatusBadge({ row }: { row: RecruitmentImportPreviewRow }) {
  return (
    <div className="space-y-1">
      <ValidationStatusPill row={row} />
      {!row.isValid && !row.isDuplicate && row.errors.length > 0 && (
        <p className="text-xs text-danger">{row.errors.join(', ')}</p>
      )}
      {row.isValid && row.warnings.length > 0 && (
        <p className="text-xs text-amber-600 dark:text-amber-400">{row.warnings.join(' • ')}</p>
      )}
    </div>
  );
}

export function ImportPreviewList({ rows }: ImportPreviewListProps) {
  const isMobile = useIsMobileViewport();

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface px-6 py-12">
        <EmptyState
          icon={<FileText className="h-8 w-8 text-muted" aria-hidden="true" />}
          title="No matching rows"
          description="No parsed CSV records match the current filter criteria."
        />
      </div>
    );
  }

  if (isMobile) {
    return (
      <div className="space-y-3">
        {rows.map((row) => (
          <MobileCard key={row.rowNumber}>
            <MobileCardBody>
              <MobileCardHeader>
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Avatar name={row.fullName} className="h-9 w-9 shrink-0 ring-1 ring-border" />
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold text-text">
                      <span className="mr-1.5 font-mono text-xs text-muted">#{row.rowNumber}</span>
                      {row.fullName}
                    </p>
                    {row.email && <p className="break-all text-xs text-muted">{row.email}</p>}
                    {row.payload.phone && <p className="text-xs text-muted">{row.payload.phone}</p>}
                  </div>
                </div>
                <div className="shrink-0">
                  <ValidationStatusPill row={row} />
                </div>
              </MobileCardHeader>

              {!row.isValid && !row.isDuplicate && row.errors.length > 0 && (
                <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-xs text-danger break-words">
                  {row.errors.join(', ')}
                </div>
              )}

              {row.isValid && row.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300 break-words">
                  {row.warnings.join(' • ')}
                </div>
              )}

              <MobileCardDivider />

              <MobileCardContent>
                <MobileCardContentItem label="Role">
                  <Badge variant="outline">{row.desiredRole}</Badge>
                </MobileCardContentItem>
                <MobileCardContentItem label="Inferred Step">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-primary">Step {row.inferredStep}</span>
                    <span className="text-xs capitalize text-muted">({row.status})</span>
                  </div>
                </MobileCardContentItem>
                <MobileCardContentItem label="Endorsement">
                  {row.payload.is_endorsed ? (
                    <Badge variant="secondary">Endorsed</Badge>
                  ) : (
                    <Badge variant="outline">Pending</Badge>
                  )}
                </MobileCardContentItem>
                <MobileCardContentItem label="GLC Status">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={getGlcBadgeVariant(
                        row.payload.spiritual_background.glc1_status ?? 'None',
                      )}
                    >
                      GLC 1: {row.payload.spiritual_background.glc1_status ?? 'None'}
                    </Badge>
                    <Badge
                      variant={getGlcBadgeVariant(
                        row.payload.spiritual_background.glc2_status ?? 'None',
                      )}
                    >
                      GLC 2: {row.payload.spiritual_background.glc2_status ?? 'None'}
                    </Badge>
                  </div>
                </MobileCardContentItem>
                <MobileCardContentItem
                  label="Survey"
                  value={
                    row.payload.survey_total > 0
                      ? `${row.payload.survey_score}/${row.payload.survey_total}`
                      : '—'
                  }
                />
                <MobileCardContentItem
                  label="Milestones"
                  value={`${row.payload.transactions.length} ${row.payload.transactions.length === 1 ? 'log' : 'logs'}`}
                />
              </MobileCardContent>
            </MobileCardBody>
          </MobileCard>
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
      <ListTable>
        <ListTableHead>
          <ListTableHeaderRow>
            <ListTableHeaderCell className="w-16 whitespace-nowrap">Row</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Applicant</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Role</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Inferred Step</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Endorsement</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">GLC</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Survey</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Milestones</ListTableHeaderCell>
            <ListTableHeaderCell className="whitespace-nowrap">Validation</ListTableHeaderCell>
          </ListTableHeaderRow>
        </ListTableHead>
        <ListTableBody>
          {rows.map((row) => (
            <ListTableRow key={row.rowNumber}>
              <ListTableCell className="font-mono text-xs text-muted">
                {row.rowNumber}
              </ListTableCell>
              <ListTableCell>
                <div className="flex items-center gap-3">
                  <Avatar name={row.fullName} className="h-9 w-9 shrink-0 ring-1 ring-border" />
                  <div className="min-w-0">
                    <div className="font-medium text-text">{row.fullName}</div>
                    {row.email && <div className="text-xs text-muted">{row.email}</div>}
                    {row.payload.phone && (
                      <div className="text-xs text-muted">{row.payload.phone}</div>
                    )}
                  </div>
                </div>
              </ListTableCell>
              <ListTableCell className="whitespace-nowrap">
                <Badge variant="outline">{row.desiredRole}</Badge>
              </ListTableCell>
              <ListTableCell className="whitespace-nowrap">
                <div className="flex flex-col items-start gap-0.5">
                  <span className="font-semibold text-primary">Step {row.inferredStep}</span>
                  <span className="text-xs capitalize text-muted">{row.status}</span>
                </div>
              </ListTableCell>
              <ListTableCell className="whitespace-nowrap">
                {row.payload.is_endorsed ? (
                  <Badge variant="secondary">Endorsed</Badge>
                ) : (
                  <Badge variant="outline">Pending</Badge>
                )}
              </ListTableCell>
              <ListTableCell className="whitespace-nowrap">
                <div className="flex flex-col items-start gap-1">
                  <Badge
                    variant={getGlcBadgeVariant(
                      row.payload.spiritual_background.glc1_status ?? 'None',
                    )}
                  >
                    GLC 1: {row.payload.spiritual_background.glc1_status ?? 'None'}
                  </Badge>
                  <Badge
                    variant={getGlcBadgeVariant(
                      row.payload.spiritual_background.glc2_status ?? 'None',
                    )}
                  >
                    GLC 2: {row.payload.spiritual_background.glc2_status ?? 'None'}
                  </Badge>
                </div>
              </ListTableCell>
              <ListTableCell className="whitespace-nowrap">
                <span className="font-mono text-xs text-text">
                  {row.payload.survey_total > 0
                    ? `${row.payload.survey_score}/${row.payload.survey_total}`
                    : '—'}
                </span>
              </ListTableCell>
              <ListTableCell className="whitespace-nowrap">
                <span className="text-sm text-muted">
                  {row.payload.transactions.length}{' '}
                  {row.payload.transactions.length === 1 ? 'log' : 'logs'}
                </span>
              </ListTableCell>
              <ListTableCell className="min-w-[220px]">
                <ValidationStatusBadge row={row} />
              </ListTableCell>
            </ListTableRow>
          ))}
        </ListTableBody>
      </ListTable>
    </div>
  );
}
