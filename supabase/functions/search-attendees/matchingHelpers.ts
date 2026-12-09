import type {
  AnswerSummarySource,
  AttendanceAnswerRow,
  CheckInRow,
  PublicAttendanceAnswerRow,
  PublicRegistrationAnswerRow,
  PublicRegistrationSearchRow,
  RegistrationAnswerRow,
  RegistrationSearchRow,
  UserSearchRow,
} from './types.ts';

export function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const byId = new Map<string, T>();
  for (const row of rows) {
    byId.set(row.id, row);
  }
  return Array.from(byId.values());
}

export function normalizeAnswerValue(answer: {
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown;
}): {
  answer_text: string | null;
  answer_number: number | null;
} {
  if (answer.answer_text !== null) {
    return { answer_text: answer.answer_text, answer_number: null };
  }

  if (answer.answer_number !== null) {
    return { answer_text: null, answer_number: answer.answer_number };
  }

  if (answer.answer_boolean !== null) {
    return { answer_text: String(answer.answer_boolean), answer_number: null };
  }

  if (answer.answer_date !== null) {
    return { answer_text: answer.answer_date, answer_number: null };
  }

  if (answer.answer_json !== null && answer.answer_json !== undefined) {
    return { answer_text: JSON.stringify(answer.answer_json), answer_number: null };
  }

  return { answer_text: null, answer_number: null };
}

export function readOptionalText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : null;
}

export function buildPublicRegistrationFullName(registration: PublicRegistrationSearchRow): string {
  return `${registration.first_name} ${registration.last_name}`.trim();
}

export function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchesNicknameLastNameParts(
  nicknameValue: string | null | undefined,
  lastNameValue: string | null | undefined,
  normalizedToken: string,
): boolean {
  const nickname = normalizeSearchText(nicknameValue ?? '');
  if (!nickname) {
    return false;
  }

  const lastName = normalizeSearchText(lastNameValue ?? '');
  const aggregate = normalizeSearchText(`${nickname} ${lastName}`);

  if (aggregate.includes(normalizedToken)) {
    return true;
  }

  const tokenParts = normalizedToken.split(' ').filter(Boolean);
  if (tokenParts.length < 2) {
    return false;
  }

  const [firstPart, ...remainingParts] = tokenParts;
  if (!nickname.includes(firstPart)) {
    return false;
  }

  // Allow partial tail-token matching in the last name so combined searches still resolve
  // when users type incomplete or slightly off trailing terms.
  return remainingParts.some((part) => lastName.includes(part));
}

export function matchesNicknameLastNameAggregate(
  registration: PublicRegistrationSearchRow,
  normalizedToken: string,
): boolean {
  return matchesNicknameLastNameParts(
    registration.nickname,
    registration.last_name,
    normalizedToken,
  );
}

export function matchesUserNicknameLastNameAggregate(
  user: UserSearchRow,
  normalizedToken: string,
): boolean {
  return matchesNicknameLastNameParts(user.nickname, user.last_name, normalizedToken);
}

export function matchesDirectUserSearch(user: UserSearchRow, normalizedToken: string): boolean {
  const memberId = normalizeSearchText(user.member_id ?? '');
  const fullName = normalizeSearchText(user.full_name);
  const lastName = normalizeSearchText(user.last_name ?? '');
  const email = normalizeSearchText(user.email ?? '');

  return (
    memberId.includes(normalizedToken) ||
    fullName.includes(normalizedToken) ||
    lastName.includes(normalizedToken) ||
    email.includes(normalizedToken)
  );
}

export function isMissingPublicRegistrationColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const message =
    'message' in error && typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message
      : '';
  const code =
    'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';

  return code === '42703' || message.toLowerCase().includes('public_registration_id');
}

function summarizeAttendanceAnswers(answers: AnswerSummarySource[]) {
  return [...answers]
    .sort((a, b) => a.attendance_fields.display_order - b.attendance_fields.display_order)
    .map((answer) => ({
      attendance_field_id: answer.attendance_field_id,
      field_type: answer.attendance_fields.field_type,
      field_key: answer.attendance_fields.field_key,
      label: answer.attendance_fields.label,
      answer_text: answer.answer_text,
      answer_number: answer.answer_number,
    }));
}

function summarizeRegistrationAnswers(
  answers: Array<RegistrationAnswerRow | PublicRegistrationAnswerRow>,
) {
  return [...answers]
    .sort((a, b) => a.event_fields.display_order - b.event_fields.display_order)
    .map((answer) => {
      const normalizedAnswer = normalizeAnswerValue(answer);

      return {
        event_field_id: answer.event_field_id,
        field_type: answer.event_fields.field_type,
        field_key: answer.event_fields.field_key,
        label: answer.event_fields.label,
        answer_text: normalizedAnswer.answer_text,
        answer_number: normalizedAnswer.answer_number,
      };
    });
}

export function assembleAttendeeSearchResults(params: {
  filteredRegistrationRows: RegistrationSearchRow[];
  publicRegistrationRows: PublicRegistrationSearchRow[];
  registeredIdSet: Set<string>;
  publicIdSet: Set<string>;
  checkIns: CheckInRow[];
  publicCheckIns: CheckInRow[];
  attendanceAnswers: AttendanceAnswerRow[];
  publicAttendanceAnswers: PublicAttendanceAnswerRow[];
  registrationAnswers: RegistrationAnswerRow[];
  publicRegistrationAnswers: PublicRegistrationAnswerRow[];
}) {
  const {
    filteredRegistrationRows,
    publicRegistrationRows,
    registeredIdSet,
    publicIdSet,
    checkIns,
    publicCheckIns,
    attendanceAnswers,
    publicAttendanceAnswers,
    registrationAnswers,
    publicRegistrationAnswers,
  } = params;

  const checkInByAttendeeRef = new Map<string, string>();
  for (const checkIn of checkIns) {
    if (checkIn.registration_id && registeredIdSet.has(checkIn.registration_id)) {
      checkInByAttendeeRef.set(
        `registered:${checkIn.registration_id}`,
        checkIn.first_checked_in_at,
      );
    }

    if (checkIn.registration_id && publicIdSet.has(checkIn.registration_id)) {
      checkInByAttendeeRef.set(`public:${checkIn.registration_id}`, checkIn.first_checked_in_at);
    }
  }

  for (const checkIn of publicCheckIns) {
    if (checkIn.public_registration_id && publicIdSet.has(checkIn.public_registration_id)) {
      checkInByAttendeeRef.set(
        `public:${checkIn.public_registration_id}`,
        checkIn.first_checked_in_at,
      );
    }
  }

  const attendanceAnswersByAttendeeRef = new Map<string, AnswerSummarySource[]>();
  for (const answer of attendanceAnswers) {
    const key = `registered:${answer.registration_id}`;
    const current = attendanceAnswersByAttendeeRef.get(key) ?? [];
    current.push(answer);
    attendanceAnswersByAttendeeRef.set(key, current);
  }

  for (const answer of publicAttendanceAnswers) {
    const key = `public:${answer.public_registration_id}`;
    const current = attendanceAnswersByAttendeeRef.get(key) ?? [];
    current.push(answer);
    attendanceAnswersByAttendeeRef.set(key, current);
  }

  const registrationAnswersByRegistrationId = new Map<string, RegistrationAnswerRow[]>();
  for (const answer of registrationAnswers) {
    const current = registrationAnswersByRegistrationId.get(answer.registration_id) ?? [];
    current.push(answer);
    registrationAnswersByRegistrationId.set(answer.registration_id, current);
  }

  const publicRegistrationAnswersByRegistrationId = new Map<
    string,
    PublicRegistrationAnswerRow[]
  >();
  for (const answer of publicRegistrationAnswers) {
    const current =
      publicRegistrationAnswersByRegistrationId.get(answer.public_registration_id) ?? [];
    current.push(answer);
    publicRegistrationAnswersByRegistrationId.set(answer.public_registration_id, current);
  }

  const registeredResults = filteredRegistrationRows.map((registration) => {
    const user = registration.users;
    const checkInTime = checkInByAttendeeRef.get(`registered:${registration.id}`) ?? null;

    return {
      attendee_kind: 'registered',
      registration_id: registration.id,
      public_registration_id: null,
      user_id: registration.user_id,
      avatar_object_key: user.avatar_object_key,
      member_id: user.member_id,
      nickname: user.nickname ?? '',
      last_name: user.last_name ?? '',
      full_name: user.full_name,
      email: user.email,
      role: readOptionalText(user.role),
      category: readOptionalText(user.category),
      registration_status: registration.status,
      submitted_at: registration.submitted_at,
      check_in_status: checkInTime ? 'checked_in' : 'not_checked_in',
      official_check_in_time: checkInTime,
      registration_answers: summarizeRegistrationAnswers(
        registrationAnswersByRegistrationId.get(registration.id) ?? [],
      ),
      attendance_answers: summarizeAttendanceAnswers(
        attendanceAnswersByAttendeeRef.get(`registered:${registration.id}`) ?? [],
      ),
    };
  });

  const publicResults = publicRegistrationRows.map((registration) => {
    const checkInTime = checkInByAttendeeRef.get(`public:${registration.id}`) ?? null;

    return {
      attendee_kind: 'public',
      registration_id: registration.id,
      public_registration_id: registration.id,
      user_id: null,
      avatar_object_key: null,
      member_id: 'Guest',
      nickname: registration.nickname ?? '',
      last_name: registration.last_name ?? '',
      full_name: buildPublicRegistrationFullName(registration),
      email: registration.email,
      role: null,
      category: null,
      registration_status: registration.status,
      submitted_at: registration.submitted_at,
      check_in_status: checkInTime ? 'checked_in' : 'not_checked_in',
      official_check_in_time: checkInTime,
      registration_answers: summarizeRegistrationAnswers(
        publicRegistrationAnswersByRegistrationId.get(registration.id) ?? [],
      ),
      attendance_answers: summarizeAttendanceAnswers(
        attendanceAnswersByAttendeeRef.get(`public:${registration.id}`) ?? [],
      ),
    };
  });

  return [...registeredResults, ...publicResults].sort((a, b) =>
    a.full_name.localeCompare(b.full_name),
  );
}
