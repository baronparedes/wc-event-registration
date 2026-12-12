import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type { CreateMemberInput } from '../schemas';
import type {
  ExistingRegistrationState,
  ExistingSubmissionState,
  MemberLookupProfile,
  MemberLookupResult,
} from '../types';
import type {
  BulkUpsertMembersInput,
  BulkUpsertMembersResponse,
  CreateMemberResponse,
  MemberAttributeFilter,
  MemberImportSnapshotRow,
  MemberLatestServiceAttendanceRow,
  MemberLookupParams,
  MemberMetadataRow,
  MemberStatusFilter,
  MemberUpdatePayload,
  MemberUserListRow,
  MemberUserRow,
  UpdateMemberIdRequest,
  UpdateMemberIdResponse,
  UploadMemberAvatarRequest,
  UploadMemberAvatarResponse,
} from './types';

const MEMBER_USER_SELECT =
  'id, member_id, avatar_object_key, is_active, full_name, first_name, last_name, nickname, email, phone, date_of_birth, role, category, metadata, notes, created_at, updated_at, has_account';

function escapeOrFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (char) => `\\${char}`);
}

export async function fetchAdminMembersPage(params: {
  offset: number;
  pageSize: number;
  searchTerm: string;
  searchTokens: string[];
  statusFilter: MemberStatusFilter;
  attributeFilter?: MemberAttributeFilter;
}): Promise<{ rows: MemberUserListRow[]; count: number | null }> {
  const {
    offset,
    pageSize,
    searchTerm,
    searchTokens,
    statusFilter,
    attributeFilter = 'all',
  } = params;
  let query = supabase
    .from('users')
    .select(
      'id, member_id, avatar_object_key, is_active, full_name, first_name, last_name, nickname, email, phone, date_of_birth, role, category, metadata, notes, created_at, updated_at, last_activity, has_account',
      { count: 'exact' },
    );

  if (statusFilter === 'active') {
    query = query.eq('is_active', true);
  } else if (statusFilter === 'deleted') {
    query = query.eq('is_active', false);
  }

  if (attributeFilter === 'verified_email') {
    query = query.eq('has_account', true).not('email', 'is', null).neq('email', '');
  } else if (attributeFilter === 'no_mobile') {
    query = query.or('phone.is.null,phone.eq.');
  } else if (attributeFilter === 'no_email') {
    query = query.or('email.is.null,email.eq.');
  } else if (attributeFilter === 'with_mobile') {
    query = query.not('phone', 'is', null).neq('phone', '');
  } else if (attributeFilter === 'with_email') {
    query = query.not('email', 'is', null).neq('email', '');
  }

  query = query
    .order('full_name', { ascending: true })
    .order('member_id', { ascending: true })
    .range(offset, offset + pageSize - 1);

  if (searchTokens.length > 0) {
    const escapedSearchTerm = escapeOrFilterValue(searchTerm);
    const escapedTokenPattern = `%${searchTokens
      .map((token) => escapeOrFilterValue(token))
      .join('%')}%`;

    query = query.or(
      `first_name.ilike.%${escapedSearchTerm}%,last_name.ilike.%${escapedSearchTerm}%,nickname.ilike.%${escapedSearchTerm}%,member_id.ilike.%${escapedSearchTerm}%,full_name.ilike.${escapedTokenPattern},email.ilike.${escapedTokenPattern}`,
    );
  }

  const { data, error, count } = await query;

  if (error) throw error;
  return { rows: (data ?? []) as MemberUserListRow[], count };
}

export async function fetchAdminMemberById(
  memberId: string,
  includeInactive: boolean,
): Promise<MemberUserRow | null> {
  let query = supabase.from('users').select(MEMBER_USER_SELECT).eq('id', memberId);

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query.maybeSingle();

  if (error) throw error;
  return (data ?? null) as MemberUserRow | null;
}

export async function fetchMemberByEmail(email: string): Promise<MemberUserRow | null> {
  const { data, error } = await supabase
    .from('users')
    .select(MEMBER_USER_SELECT)
    .ilike('email', email)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as MemberUserRow | null;
}

export async function fetchMemberLatestServiceAttendance(
  userId: string,
): Promise<MemberLatestServiceAttendanceRow | null> {
  const { data } = await supabase
    .from('service_attendance')
    .select('checked_in_at')
    .eq('user_id', userId)
    .order('checked_in_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data ?? null) as MemberLatestServiceAttendanceRow | null;
}

export async function fetchActiveMembers(): Promise<MemberUserRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select(`${MEMBER_USER_SELECT}, last_activity`)
    .eq('is_active', true)
    .order('full_name', { ascending: true })
    .order('member_id', { ascending: true });

  if (error) throw error;
  return (data ?? []) as MemberUserRow[];
}

export async function fetchMembersImportSnapshot(): Promise<MemberImportSnapshotRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select(
      'id, member_id, first_name, last_name, nickname, is_active, email, phone, date_of_birth, role, category, metadata',
    )
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as MemberImportSnapshotRow[];
}

export async function fetchMemberEventHistory(userId: string): Promise<unknown> {
  const { data, error } = await supabase.rpc('get_member_event_history', {
    p_user_id: userId,
  });

  if (error) throw error;
  return data as unknown;
}

export async function fetchMemberMetadata(id: string): Promise<MemberMetadataRow | null> {
  const { data, error } = await supabase
    .from('users')
    .select('metadata')
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as MemberMetadataRow | null;
}

export async function updateMember(id: string, values: MemberUpdatePayload): Promise<void> {
  const { error } = await supabase.from('users').update(values).eq('id', id);

  if (error) throw error;
}

export async function setMemberActiveStatus(
  id: string,
  isActive: boolean,
): Promise<{ id: string } | null> {
  const { data, error } = await supabase
    .from('users')
    .update({ is_active: isActive })
    .eq('id', id)
    .eq('is_active', !isActive)
    .select('id')
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as { id: string } | null;
}

export async function addMemberNote(
  memberId: string,
  text: string,
  authorId: string,
  authorName: string,
): Promise<void> {
  const { error } = await supabase.rpc('add_member_note', {
    p_user_id: memberId,
    p_text: text,
    p_author_id: authorId,
    p_author_name: authorName,
  });

  if (error) throw error;
}

export async function deleteMemberNote(memberId: string, noteId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_member_note', {
    p_user_id: memberId,
    p_note_id: noteId,
  });

  if (error) throw error;
}

export async function bulkUpsertMembers(
  input: BulkUpsertMembersInput,
): Promise<BulkUpsertMembersResponse> {
  const caller = createEdgeFunctionCaller<BulkUpsertMembersInput, BulkUpsertMembersResponse>(
    'bulk-upsert-members',
  );
  return caller(input);
}

export async function createMember(input: CreateMemberInput): Promise<CreateMemberResponse> {
  const caller = createEdgeFunctionCaller<CreateMemberInput, CreateMemberResponse>('create-member');
  return caller(input);
}

export async function updateMemberId(
  payload: UpdateMemberIdRequest,
): Promise<UpdateMemberIdResponse> {
  const caller = createEdgeFunctionCaller<UpdateMemberIdRequest, UpdateMemberIdResponse>(
    'update-member-id',
  );
  return caller(payload);
}

export async function uploadMemberAvatar(
  payload: UploadMemberAvatarRequest,
): Promise<UploadMemberAvatarResponse> {
  const caller = createEdgeFunctionCaller<UploadMemberAvatarRequest, UploadMemberAvatarResponse>(
    'upload-member-avatar',
  );
  return caller(payload);
}

interface MemberLookupResponse {
  success: true;
  profile: MemberLookupProfile | null;
  existing_registration: ExistingRegistrationState | null;
  existing_submission: ExistingSubmissionState | null;
}

export async function lookupMember(params: MemberLookupParams): Promise<MemberLookupResult> {
  const caller = createEdgeFunctionCaller<MemberLookupParams, MemberLookupResponse>(
    'member-lookup',
  );
  const response = await caller(params);
  return {
    profile: response.profile,
    existing_registration: response.existing_registration ?? null,
    existing_submission: response.existing_submission ?? null,
  };
}
