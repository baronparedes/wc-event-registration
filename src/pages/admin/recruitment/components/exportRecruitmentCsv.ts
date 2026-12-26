import { toast } from 'sonner';

import {
  type RecruitmentApplicationStatus,
  buildRecruitmentCsvExport,
  fetchAdminRecruitmentApplicationsForExport,
} from '@/lib/domain/recruitment';

export async function exportRecruitmentCsv(filters: {
  searchTerm?: string;
  status?: RecruitmentApplicationStatus;
  currentStep?: number;
  role?: string;
}): Promise<void> {
  let url: string | null = null;
  let link: HTMLAnchorElement | null = null;

  try {
    const records = await fetchAdminRecruitmentApplicationsForExport(filters);

    if (records.length === 0) {
      toast.info('No recruitment applications to export.');
      return;
    }

    const { csvText, filename } = buildRecruitmentCsvExport(records);
    const blob = new Blob([csvText], { type: 'text/csv; charset=utf-8' });
    url = URL.createObjectURL(blob);
    link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();

    const countLabel = records.length === 1 ? '1 application' : `${records.length} applications`;
    toast.success(`Successfully exported ${countLabel} to CSV.`);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to export recruitment applications CSV.';
    toast.error(message);
  } finally {
    if (link && document.body.contains(link)) {
      document.body.removeChild(link);
    }
    if (url) URL.revokeObjectURL(url);
  }
}
