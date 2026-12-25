import { useMutation } from '@tanstack/react-query';

import {
  type ParseRecruitmentCsvResult,
  fetchExistingRecruitmentEmails,
  fetchRecruitmentSettings,
  parseRecruitmentCsvText,
} from '@/lib/domain/recruitment';

export function useParseRecruitmentCsvMutation() {
  return useMutation<ParseRecruitmentCsvResult, Error, File>({
    mutationFn: async (selectedFile: File) => {
      const [existingEmails, settings, csvText] = await Promise.all([
        fetchExistingRecruitmentEmails(),
        fetchRecruitmentSettings().catch(() => null),
        selectedFile.text(),
      ]);

      return parseRecruitmentCsvText(csvText, existingEmails, settings?.survey_questions ?? []);
    },
  });
}
