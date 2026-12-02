import { vi } from 'vitest';

import type {
  RecruitmentApplication,
  RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

import { mockApplication, mockTransaction, renderDialog } from './testDetailDialogHelpers';

export { mockApplication, mockTransaction, renderDialog };

export const mockRecruitmentSettingsResult = {
  data: {
    survey_questions: [
      {
        id: 'sq_1',
        field_key: 'survey_q1',
        label: 'Jesus Christ is God.',
        correct_answer: 'true',
        explanation: 'John 1:1',
      },
    ],
  },
  isLoading: false,
};

export const mockReviewerUsersResult = {
  data: [
    {
      id: 'user-1',
      name: 'Test Lead Usher',
      full_name: 'Test Lead Usher',
      nickname: null,
      email: 'usher@example.com',
      role: 'OIC',
      avatar_object_key: null,
    },
  ],
  isLoading: false,
  isFetching: false,
};

export function getMockReviewerUserByIdResult(id?: string) {
  return {
    data:
      id === 'user-pastor'
        ? {
            id: 'user-pastor',
            name: 'Test Pastor Dave',
            full_name: 'Test Pastor Dave',
            nickname: null,
            email: 'pastor@example.com',
            role: 'Pastor',
            avatar_object_key: null,
          }
        : {
            id: 'user-1',
            name: 'Test Lead Usher',
            full_name: 'Test Lead Usher',
            nickname: null,
            email: 'usher@example.com',
            role: 'OIC',
            avatar_object_key: null,
          },
    isLoading: false,
  };
}

export const mockAdminAuthResult = {
  data: { adminRole: 'admin' },
  adminRole: 'admin',
  can: () => true,
  user: { id: 'admin-1' },
};

export const mockApproverUsersResult = {
  data: [{ id: 'user-1', name: 'Test Lead Usher', role: 'slod' }],
};

export function createMockDetailQueryValue(
  overrides: {
    application?: RecruitmentApplication;
    transactions?: RecruitmentPipelineTransaction[];
    step_notes?: Array<Record<string, unknown>>;
    dgroup_endorsement?: {
      approval_id: string;
      status: string;
      attestation_answers: Record<string, unknown> | null;
    };
    isError?: boolean;
  } = {},
) {
  const {
    application = mockApplication,
    transactions = [mockTransaction],
    isError,
    ...rest
  } = overrides;
  return {
    data: {
      application,
      transactions,
      ...rest,
    },
    isLoading: false,
    ...(isError !== undefined ? { isError } : {}),
  };
}

export function createUnusedUploadMutation() {
  return {
    mutate: vi.fn(),
    isPending: false,
  };
}
