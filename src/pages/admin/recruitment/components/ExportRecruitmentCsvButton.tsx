import { useState } from 'react';

import { Download } from 'lucide-react';

import { Button, Spinner } from '@/components/ui';
import type { RecruitmentApplicationStatus } from '@/lib/domain/recruitment';

import { exportRecruitmentCsv } from './exportRecruitmentCsv';

interface ExportRecruitmentCsvButtonProps {
  searchTerm?: string;
  status?: RecruitmentApplicationStatus;
  currentStep?: number;
  role?: string;
  disabled?: boolean;
}

export function ExportRecruitmentCsvButton({
  searchTerm,
  status,
  currentStep,
  role,
  disabled = false,
}: ExportRecruitmentCsvButtonProps) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    if (disabled || isExporting) return;

    setIsExporting(true);
    await exportRecruitmentCsv({ searchTerm, status, currentStep, role });
    setIsExporting(false);
  };

  return (
    <Button
      type="button"
      variant="primaryOutline"
      onClick={handleExport}
      disabled={disabled || isExporting}
      className="w-full sm:w-auto"
    >
      {isExporting ? (
        <>
          <Spinner size="sm" className="mr-2" aria-hidden="true" />
          Exporting CSV...
        </>
      ) : (
        <>
          <Download className="mr-2 h-4 w-4" aria-hidden="true" />
          Export CSV
        </>
      )}
    </Button>
  );
}
