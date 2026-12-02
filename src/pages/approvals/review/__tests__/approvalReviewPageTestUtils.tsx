import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import type { ApprovalReviewData } from '@/lib/domain/approvals';

import { ApprovalReviewPage } from '../[token]';

export function renderApprovalReviewPage(token = 'token-123') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/approvals/review/${token}`]}>
        <Routes>
          <Route path="/approvals/review/:token" element={<ApprovalReviewPage />} />
          <Route path="/approvals/review" element={<ApprovalReviewPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export const mockReviewData: ApprovalReviewData = {
  approval: {
    id: 'req-1',
    entity_type: 'form_submission',
    entity_id: 'sub-1',
    status: 'pending',
    title: 'Volunteer Application',
    summary: 'Submitted volunteer form',
    requester_name: 'Alex Johnson',
    requester_email: 'alex@example.com',
    requester_avatar_object_key: 'avatars/alex.jpg',
    assigned_to_email: 'approver@example.com',
    decided_at: null,
    decided_by_email: null,
    decision_notes: null,
    token_expires_at: '2026-11-01T00:00:00Z',
    is_expired: false,
    created_at: '2026-10-18T10:00:00Z',
    metadata: {},
  },
  entity_details: {
    form_title: 'Volunteer Ministry Sign-up',
    submitted_at: '2026-10-18T10:00:00Z',
    form_submission_answers: [
      {
        id: 'ans-1',
        answer_text: 'Audio / Tech',
        form_fields: { label: 'Preferred Team', field_type: 'text' },
      },
      {
        id: 'ans-2',
        answer_text: null,
        form_fields: undefined,
      },
    ],
  },
};

export function createMockAvatarQueryResult(key?: string | null) {
  return {
    data: key
      ? {
          url: `https://example.com/${key}`,
          fallbackUrl: `https://example.com/${key}`,
        }
      : null,
  };
}

export function createEndorsementReviewData(overrides?: {
  approval?: Partial<ApprovalReviewData['approval']>;
  entityDetails?: Record<string, unknown>;
}): ApprovalReviewData {
  return {
    ...mockReviewData,
    approval: {
      ...mockReviewData.approval,
      entity_type: 'recruitment_endorsement',
      title: 'DGroup Leader Endorsement',
      ...overrides?.approval,
    },
    entity_details: {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'Test Taylor Member',
      nickname: 'Test Tay',
      desired_role: 'Usher',
      created_at: '2026-10-18T10:00:00Z',
      attestation_answers: {},
      ...overrides?.entityDetails,
    },
  };
}
