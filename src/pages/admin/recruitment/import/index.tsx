import { type DragEvent, useId, useMemo, useRef, useState } from 'react';

import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { AdminPageShell } from '@/components/layout';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  SearchInputField,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useBulkImportRecruitmentMutation } from '@/hooks/domain/recruitment';
import { useDebounceSearch } from '@/hooks/utils';
import {
  type RecruitmentImportPreviewRow,
  type RecruitmentImportPreviewSummary,
  fetchExistingRecruitmentEmails,
  fetchRecruitmentSettings,
  parseRecruitmentCsvText,
} from '@/lib/domain/recruitment';

import { ImportPreviewList } from './components';
import { downloadRecruitmentTemplateCsv } from './constants';

type FilterTab = 'all' | 'valid' | 'duplicates' | 'errors';

export function AdminRecruitmentImportPage() {
  const navigate = useNavigate();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<RecruitmentImportPreviewRow[]>([]);
  const [summary, setSummary] = useState<RecruitmentImportPreviewSummary | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [importComplete, setImportComplete] = useState(false);
  const [importedCounts, setImportedCounts] = useState<{
    inserted: number;
    skipped: number;
    total: number;
  } | null>(null);

  const { searchTerm, setSearchTerm, normalizedSearchTerm, clearSearch } = useDebounceSearch();
  const bulkImportMutation = useBulkImportRecruitmentMutation();

  const handleReset = () => {
    setFile(null);
    setIsDragging(false);
    setIsParsing(false);
    setParseError(null);
    setPreviewRows([]);
    setSummary(null);
    setFilterTab('all');
    setIsConfirmOpen(false);
    setImportComplete(false);
    setImportedCounts(null);
    clearSearch();
    bulkImportMutation.reset();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (selectedFile: File) => {
    setFile(selectedFile);
    setParseError(null);
    setIsParsing(true);
    setImportComplete(false);
    setImportedCounts(null);
    setFilterTab('all');
    clearSearch();
    bulkImportMutation.reset();

    try {
      const [existingEmails, settings, csvText] = await Promise.all([
        fetchExistingRecruitmentEmails(),
        fetchRecruitmentSettings().catch(() => null),
        selectedFile.text(),
      ]);

      const result = parseRecruitmentCsvText(
        csvText,
        existingEmails,
        settings?.survey_questions ?? [],
      );
      if (!result.success) {
        setParseError(result.error ?? 'Failed to parse CSV file.');
        setPreviewRows([]);
        setSummary(null);
      } else {
        setPreviewRows(result.rows);
        setSummary(result.summary);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Error processing CSV file.');
      setPreviewRows([]);
      setSummary(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      void handleFileChange(dropped);
    }
  };

  const filteredRows = useMemo(() => {
    let rows = previewRows;

    if (filterTab === 'valid') {
      rows = rows.filter((r) => r.isValid);
    } else if (filterTab === 'duplicates') {
      rows = rows.filter((r) => r.isDuplicate);
    } else if (filterTab === 'errors') {
      rows = rows.filter((r) => r.errors.length > 0 && !r.isDuplicate);
    }

    if (normalizedSearchTerm) {
      const term = normalizedSearchTerm.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.fullName.toLowerCase().includes(term) ||
          r.email.toLowerCase().includes(term) ||
          r.payload.phone.toLowerCase().includes(term) ||
          r.desiredRole.toLowerCase().includes(term),
      );
    }

    return rows;
  }, [previewRows, filterTab, normalizedSearchTerm]);

  const handleExecuteImport = async () => {
    const validRows = previewRows.filter((r) => r.isValid);
    if (validRows.length === 0) return;

    try {
      const response = await bulkImportMutation.mutateAsync(validRows.map((r) => r.payload));
      setIsConfirmOpen(false);
      setImportedCounts({
        inserted: response.inserted_count,
        skipped: response.skipped_count,
        total: response.total_count,
      });
      setImportComplete(true);
      toast.success(
        `Import complete. ${response.inserted_count} inserted, ${response.skipped_count} skipped.`,
      );
    } catch {
      setIsConfirmOpen(false);
    }
  };

  const canExecuteImport =
    Boolean(file) &&
    Boolean(summary) &&
    (summary?.validRowsCount ?? 0) > 0 &&
    !isParsing &&
    !bulkImportMutation.isPending;

  const renderMainContent = () => {
    if (importComplete && importedCounts) {
      return (
        <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-8 text-center space-y-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-semibold text-text">Import Successfully Completed</h2>
            <p className="text-sm text-muted">
              The applicant records, synthesized endorsements, and pipeline transaction logs have
              been created in the database.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-background p-4 text-center">
            <div>
              <div className="text-2xl font-bold text-text">{importedCounts.inserted}</div>
              <div className="text-xs text-muted">Newly Inserted</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                {importedCounts.skipped}
              </div>
              <div className="text-xs text-muted">Skipped (Duplicate)</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-primary">{importedCounts.total}</div>
              <div className="text-xs text-muted">Processed</div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-center justify-center gap-3">
            <Button variant="primaryOutline" onClick={handleReset} className="w-full sm:w-auto">
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import Another File
            </Button>
            <Button
              variant="default"
              onClick={() => navigate(ROUTE_PATHS.adminRecruitment)}
              className="w-full sm:w-auto"
            >
              Back to Recruitment
            </Button>
          </div>
        </div>
      );
    }

    if (!file) {
      return (
        <div className="space-y-4">
          <label
            htmlFor={fileInputId}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border bg-surface hover:border-primary hover:bg-surface-hover'
            }`}
          >
            <UploadCloud className="mb-3 h-12 w-12 text-muted" aria-hidden="true" />
            <span className="text-base font-semibold text-text">
              Click to upload or drag and drop legacy recruitment CSV
            </span>
            <span className="mt-1.5 text-sm text-muted">
              Supports the legacy 42-column applicant export or standard Welcome Center CSV
            </span>
            <input
              id={fileInputId}
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) {
                  void handleFileChange(selected);
                }
              }}
            />
          </label>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-muted">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
              <span>
                Need the legacy column structure reference? Download the 42-column template CSV with
                a sample row.
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={downloadRecruitmentTemplateCsv}
              className="text-primary hover:text-primary/80 shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Template CSV
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-5">
        {/* File banner + Primary Import CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <FileSpreadsheet className="h-6 w-6 text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text truncate">{file.name}</p>
              <p className="text-xs text-muted">
                {(file.size / 1024).toFixed(1)} KB • {previewRows.length}{' '}
                {previewRows.length === 1 ? 'row' : 'rows'} parsed
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              disabled={bulkImportMutation.isPending}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Change File
            </Button>
            {summary && summary.validRowsCount > 0 && (
              <Button
                variant="default"
                size="sm"
                onClick={() => setIsConfirmOpen(true)}
                disabled={!canExecuteImport}
              >
                {bulkImportMutation.isPending ? (
                  <>
                    <Spinner size="sm" />
                    Importing {summary.validRowsCount} applicants...
                  </>
                ) : (
                  `Import ${summary.validRowsCount} Applicants`
                )}
              </Button>
            )}
          </div>
        </div>

        {isParsing && (
          <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-border bg-surface">
            <Spinner size="md" />
            <span className="ml-3 text-sm text-muted">Validating and mapping rows...</span>
          </div>
        )}

        {parseError && (
          <AlertBanner variant="error" title="Unable to parse file">
            {parseError}
          </AlertBanner>
        )}

        {bulkImportMutation.isError && (
          <AlertBanner variant="error" title="Bulk import failed">
            {bulkImportMutation.error instanceof Error
              ? bulkImportMutation.error.message
              : 'Failed to complete bulk import. Please check your network and try again.'}
          </AlertBanner>
        )}

        {summary && !isParsing && (
          <div className="space-y-4">
            {/* Summary metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-border bg-surface p-4 text-center">
                <div className="text-2xl font-bold text-text">{summary.totalRows}</div>
                <div className="text-xs text-muted mt-0.5">Total Rows</div>
              </div>
              <div className="rounded-2xl border border-border bg-surface p-4 text-center">
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {summary.validRowsCount}
                </div>
                <div className="text-xs text-muted mt-0.5">Ready to Import</div>
              </div>
              <div className="rounded-2xl border border-border bg-surface p-4 text-center">
                <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {summary.duplicateRowsCount}
                </div>
                <div className="text-xs text-muted mt-0.5">Duplicate (Skip)</div>
              </div>
              <div className="rounded-2xl border border-border bg-surface p-4 text-center">
                <div className="text-2xl font-bold text-danger">{summary.errorRowsCount}</div>
                <div className="text-xs text-muted mt-0.5">Errors</div>
              </div>
            </div>

            {/* Filter tabs + search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
              <div className="min-w-0">
                <Tabs value={filterTab} onValueChange={(val) => setFilterTab(val as FilterTab)}>
                  <TabsList containerClassName="justify-center" className="w-auto">
                    <TabsTrigger value="all">All ({previewRows.length})</TabsTrigger>
                    <TabsTrigger value="valid">Ready ({summary.validRowsCount})</TabsTrigger>
                    <TabsTrigger value="duplicates">
                      Duplicates ({summary.duplicateRowsCount})
                    </TabsTrigger>
                    {summary.errorRowsCount > 0 && (
                      <TabsTrigger value="errors">Errors ({summary.errorRowsCount})</TabsTrigger>
                    )}
                  </TabsList>
                </Tabs>
              </div>

              <div className="w-full lg:w-80 shrink-0">
                <SearchInputField
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onClear={clearSearch}
                  placeholder="Filter by name, email, phone..."
                />
              </div>
            </div>

            {/* Full-width responsive preview list */}
            <ImportPreviewList rows={filteredRows} />
          </div>
        )}
      </div>
    );
  };

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Recruitment', to: ROUTE_PATHS.adminRecruitment },
          { label: 'Import Legacy CSV' },
        ]}
        title="Import Recruitment Applications"
        description="Migrate legacy applicant profiles, milestones, and endorsement history into the 9-step pipeline."
        actions={
          <>
            <Button
              variant="primaryOutline"
              onClick={downloadRecruitmentTemplateCsv}
              className="w-full md:w-auto"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Template CSV
            </Button>
            <Button
              variant="ghost"
              onClick={() => navigate(ROUTE_PATHS.adminRecruitment)}
              className="w-full md:w-auto"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Recruitment
            </Button>
          </>
        }
      />

      <AdminPageShell.Content>
        <div className="space-y-6">{renderMainContent()}</div>
      </AdminPageShell.Content>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title="Confirm Legacy Recruitment Import"
        description={
          summary && (
            <>
              You are about to import <strong>{summary.validRowsCount}</strong> valid{' '}
              {summary.validRowsCount === 1 ? 'applicant' : 'applicants'} into the recruitment
              pipeline.
              {summary.duplicateRowsCount > 0 && (
                <>
                  {' '}
                  <strong>{summary.duplicateRowsCount}</strong> duplicate{' '}
                  {summary.duplicateRowsCount === 1 ? 'record' : 'records'} will be skipped.
                </>
              )}
              {summary.errorRowsCount > 0 && (
                <>
                  {' '}
                  <strong>{summary.errorRowsCount}</strong> invalid{' '}
                  {summary.errorRowsCount === 1 ? 'row' : 'rows'} will not be imported.
                </>
              )}
            </>
          )
        }
        confirmLabel={`Import ${summary?.validRowsCount ?? 0} Applicants`}
        confirmLoadingLabel={`Importing ${summary?.validRowsCount ?? 0} applicants...`}
        isPending={bulkImportMutation.isPending}
        onConfirm={() => void handleExecuteImport()}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </AdminPageShell>
  );
}
