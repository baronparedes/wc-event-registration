import { Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';

export interface ImportRecruitmentCsvButtonProps {
  disabled?: boolean;
}

export function ImportRecruitmentCsvButton({ disabled = false }: ImportRecruitmentCsvButtonProps) {
  const navigate = useNavigate();

  return (
    <Button
      variant="primaryOutline"
      onClick={() => navigate(ROUTE_PATHS.adminRecruitmentImport)}
      disabled={disabled}
      className="w-full sm:w-auto"
    >
      <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
      Import Legacy CSV
    </Button>
  );
}
