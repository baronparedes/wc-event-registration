import { useMutation } from '@tanstack/react-query';

import {
  type ExistingRegistrationState,
  type ExistingSubmissionState,
  type MemberLookupParams,
  type MemberLookupProfile,
  type MemberLookupResult,
  lookupMember,
} from '@/lib/domain/members';
import { logger } from '@/lib/infrastructure';

export type {
  MemberLookupParams,
  MemberLookupProfile,
  ExistingRegistrationState,
  ExistingSubmissionState,
  MemberLookupResult,
};

/**
 * Hook for member lookup in public registration flow.
 * Supports both ID-first lookup and name-based lookup.
 * Calls member-lookup Edge Function for member verification and profile retrieval.
 * Edge Function infers lookup type from which field is provided.
 *
 * @returns React Query mutation for looking up member by ID or name
 */
export function useMemberLookupQuery() {
  return useMutation<MemberLookupResult, Error, MemberLookupParams>({
    mutationFn: async ({ memberId, name, eventSlug, formSlug }) => {
      const normalizedMemberId = (memberId ?? '').trim();
      const normalizedName = (name ?? '').trim();

      if (!normalizedMemberId && !normalizedName) {
        return { profile: null, existing_registration: null, existing_submission: null };
      }

      logger.debug('Looking up member:', {
        memberId: normalizedMemberId || undefined,
        name: normalizedName || undefined,
      });
      return lookupMember({
        memberId: normalizedMemberId || undefined,
        name: normalizedName || undefined,
        eventSlug,
        formSlug,
      });
    },
    onError: (error) => {
      logger.error('Member lookup query error:', error);
    },
  });
}
