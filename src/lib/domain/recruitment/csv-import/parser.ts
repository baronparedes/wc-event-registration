import { VALIDATION_PATTERNS } from '@/config/constants';
import { parseCsvTextToRows } from '@/lib/infrastructure';

import type { SurveyQuestionItem } from '../types';
import {
  convertYearsToMonthYear,
  normalizeDateToYMD,
  normalizeHeaderKey,
  normalizeIsoTimestamp,
  normalizeRecruitmentRole,
  normalizeRecruitmentStatus,
  parseGlcStatus,
} from './normalizers';
import { inferRecruitmentPipelineStepAndTransactions } from './stepInference';
import { reconstructDoctrinalSurvey } from './surveyReconstructor';
import type {
  ParseRecruitmentCsvResult,
  RecruitmentImportApplicationPayload,
  RecruitmentImportPreviewRow,
} from './types';

function isAffirmativeFlag(value: string): boolean {
  return value.toLowerCase().startsWith('y') || value === 'true';
}

export function parseRecruitmentCsvText(
  csvText: string,
  existingEmails: Set<string> = new Set(),
  surveyQuestions: SurveyQuestionItem[] = [],
): ParseRecruitmentCsvResult {
  const normalized = csvText.trim();
  if (!normalized) {
    return {
      success: false,
      error: 'CSV file is empty.',
      rows: [],
      summary: { totalRows: 0, validRowsCount: 0, duplicateRowsCount: 0, errorRowsCount: 0 },
    };
  }

  let rawRows: string[][];
  try {
    rawRows = parseCsvTextToRows(normalized);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse CSV.',
      rows: [],
      summary: { totalRows: 0, validRowsCount: 0, duplicateRowsCount: 0, errorRowsCount: 0 },
    };
  }

  if (rawRows.length < 2) {
    return {
      success: false,
      error: 'CSV must include a header row and at least one data row.',
      rows: [],
      summary: { totalRows: 0, validRowsCount: 0, duplicateRowsCount: 0, errorRowsCount: 0 },
    };
  }

  const headers = rawRows[0].map(normalizeHeaderKey);
  const rows: RecruitmentImportPreviewRow[] = [];
  const seenEmailsInCsv = new Set<string>();

  let duplicateCount = 0;
  let errorCount = 0;
  let validCount = 0;

  for (let rowIndex = 1; rowIndex < rawRows.length; rowIndex += 1) {
    const cells = rawRows[rowIndex];
    if (cells.length === 0 || cells.every((c) => !c.trim())) {
      continue;
    }

    const rowMap: Record<string, string> = {};
    headers.forEach((h, i) => {
      rowMap[h] = cells[i] ?? '';
    });

    const getVal = (...keys: string[]): string => {
      for (const k of keys) {
        if (rowMap[k] !== undefined && rowMap[k].trim() !== '') {
          return rowMap[k].trim();
        }
      }
      return '';
    };

    const rowErrors: string[] = [];
    const rowWarnings: string[] = [];

    const legacyId = getVal('id', 'legacy_id', 'applicant_id');
    const email = getVal('email', 'email_address').toLowerCase();
    const firstName = getVal('first_name', 'firstname');
    const middleName = getVal('middle_name', 'middlename') || null;
    const lastName = getVal('last_name', 'lastname', 'surname');
    const nickname = getVal('nickname') || firstName;
    const phone = getVal('mobile_number', 'phone', 'mobile', 'contact_number');
    const dobRaw = getVal('dob', 'date_of_birth', 'birthdate');
    const genderRaw = getVal('gender');
    const lifeStage = getVal('life_stage') || 'Single';
    const roleRaw = getVal('role', 'desired_role');
    const statusRaw = getVal('status');

    if (!email) {
      rowErrors.push('Email is required');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      rowErrors.push('Invalid email format');
    }

    if (!firstName) rowErrors.push('First name is required');
    if (!lastName) rowErrors.push('Last name is required');
    if (!phone) {
      rowErrors.push('Mobile number is required');
    } else if (!VALIDATION_PATTERNS.phone.test(phone)) {
      rowWarnings.push('Mobile number does not match standard 11-digit Philippine pattern');
    }

    const dob = normalizeDateToYMD(dobRaw);
    if (!dob) {
      rowErrors.push('Valid date of birth (YYYY-MM-DD or MM/DD/YYYY) is required');
    }

    const gender: 'Male' | 'Female' = genderRaw.toLowerCase().startsWith('m') ? 'Male' : 'Female';
    const desiredRole = normalizeRecruitmentRole(roleRaw);
    const status = normalizeRecruitmentStatus(statusRaw);

    const isDuplicate = existingEmails.has(email) || seenEmailsInCsv.has(email);
    if (email) seenEmailsInCsv.add(email);

    const createdAt =
      normalizeIsoTimestamp(getVal('created', 'created_at', 'submission_date')) ??
      new Date().toISOString();
    const startedOn = normalizeDateToYMD(getVal('started_on', 'start_date'));

    const endorsementInfo = getVal('endorsement_info', 'endorsement_status', 'endorsement');
    const isEndorsed =
      endorsementInfo.toLowerCase().includes('endors') ||
      endorsementInfo.toLowerCase().includes('approv');

    const { inferredStep, transactions } = inferRecruitmentPipelineStepAndTransactions({
      status,
      desiredRole,
      createdAt,
      startedOn,
      scheduledInterview: normalizeIsoTimestamp(
        getVal('scheduled_interview_on', 'scheduled_interview', 'interview_on'),
      ),
      scheduledOrientation: normalizeIsoTimestamp(
        getVal('scheduled_orientation_on', 'scheduled_orientation', 'orientation_on'),
      ),
      scheduledObservation: normalizeIsoTimestamp(
        getVal('scheduled_observation_on', 'scheduled_observation', 'observation_on'),
      ),
      scheduledEvaluation: normalizeIsoTimestamp(
        getVal('scheduled_evaluation_on', 'scheduled_evaluation', 'evaluation_on'),
      ),
      scheduledOnboarding: normalizeIsoTimestamp(
        getVal(
          'scheduled_operations_onboarding_on',
          'scheduled_onboarding_on',
          'operations_onboarding_on',
        ),
      ),
    });

    const ccfYearsRaw = getVal('ccf_member_in_years', 'ccf_member_years', 'ccf_member_since');
    const dgroupMemberYearsRaw = getVal(
      'how_long_as_a_dgroup_member_in_years',
      'dgroup_member_in_years',
      'dgroup_member_years',
      'dgroup_member_since',
    );
    const dgroupLeaderYearsRaw = getVal(
      'how_long_as_a_dgroup_leader_in_years',
      'dgroup_leader_in_years',
      'dgroup_leader_years',
      'leader_since',
    );

    const isDgroupLeader = isAffirmativeFlag(
      getVal('is_a_dgroup_leader', 'is_dgroup_leader', 'is_leader'),
    );
    const parsedMemberCount = parseInt(
      getVal('how_many_members_do_you_have', 'dgroup_member_count', 'member_count'),
      10,
    );
    const dgroupMemberCount =
      isDgroupLeader && Number.isFinite(parsedMemberCount) && parsedMemberCount > 0
        ? parsedMemberCount
        : null;

    const rawLeaderEmail = getVal(
      'email_of_dgroup_leader',
      'dgroup_leader_email',
      'leader_email',
    ).toLowerCase();
    const leaderEmail = VALIDATION_PATTERNS.email.test(rawLeaderEmail)
      ? rawLeaderEmail
      : 'leader@example.com';

    const reconstructedSurvey = reconstructDoctrinalSurvey(
      getVal('doctrinal_survey_remarks', 'survey_remarks'),
      getVal('doctrinal_survey_score', 'survey_score'),
      surveyQuestions,
    );
    rowWarnings.push(...reconstructedSurvey.warnings);

    const glc1Raw = getVal(
      'gcl_1_course_status',
      'glc_1_course_status',
      'glc_1_status',
      'glc1_status',
    );
    const glc2Raw = getVal(
      'glc_2_course_status',
      'gcl_2_course_status',
      'glc_2_status',
      'glc2_status',
    );
    const parsedGlc1 = parseGlcStatus(glc1Raw);
    const parsedGlc2 = parseGlcStatus(glc2Raw);

    if (parsedGlc1.isUnrecognized) {
      rowWarnings.push(`Unrecognized GLC 1 status "${glc1Raw}" defaulted to None`);
    }
    if (parsedGlc2.isUnrecognized) {
      rowWarnings.push(`Unrecognized GLC 2 status "${glc2Raw}" defaulted to None`);
    }

    const payload: RecruitmentImportApplicationPayload = {
      email,
      first_name: firstName,
      middle_name: middleName,
      last_name: lastName,
      full_name: `${firstName} ${middleName ? `${middleName} ` : ''}${lastName}`,
      nickname,
      phone,
      date_of_birth: dob ?? '2000-01-01',
      gender,
      life_stage: lifeStage,
      desired_role: desiredRole,
      confirmed_role: status === 'deployed' ? desiredRole : null,
      status,
      current_step: inferredStep,
      created_at: createdAt,
      applicant_attested_at: createdAt,
      personal_details: {
        legacy_id: legacyId || null,
        occupation: getVal('occupation') || 'Unspecified',
        company_name: getVal('company_name', 'company') || null,
        wedding_anniversary: normalizeDateToYMD(getVal('wedding_anniversary', 'anniversary')),
        started_on: startedOn,
        imported_at: new Date().toISOString(),
      },
      emergency_contact: {
        name: getVal('emergency_contact_name', 'emergency_name') || 'Emergency Contact',
        phone: getVal('emergency_contact_number', 'emergency_phone') || phone,
        relation: getVal('relation_to_the_applicant', 'emergency_relation', 'relation') || 'Family',
      },
      application_history: {
        is_first_time_applicant: isAffirmativeFlag(
          getVal(
            'is_this_your_first_time_to_apply_in_the_welcome_center',
            'is_first_time_applicant',
          ),
        ),
        previous_application_notes:
          getVal('what_happened_to_previous_application', 'previous_application_notes') || null,
      },
      spiritual_background: {
        ccf_member_since: convertYearsToMonthYear(createdAt, ccfYearsRaw),
        other_ministries: getVal('other_ministries') || null,
        glc1_status: parsedGlc1.status,
        glc2_status: parsedGlc2.status,
      },
      dgroup_info: {
        is_constant_attendee: isAffirmativeFlag(
          getVal('constant_dgroup_attendee', 'is_constant_attendee'),
        ),
        member_since: convertYearsToMonthYear(createdAt, dgroupMemberYearsRaw),
        leader_name:
          getVal('name_of_dgroup_leader', 'dgroup_leader_name', 'leader_name') || 'DGroup Leader',
        leader_email: leaderEmail,
        leader_phone:
          getVal('mobile_of_dgroup_leader', 'dgroup_leader_phone', 'leader_phone') || phone,
        is_dgroup_leader: isDgroupLeader,
        leader_since: isDgroupLeader
          ? convertYearsToMonthYear(createdAt, dgroupLeaderYearsRaw)
          : null,
        dgroup_member_count: dgroupMemberCount,
      },
      is_endorsed: isEndorsed,
      survey_answers: reconstructedSurvey.survey_answers,
      survey_score: reconstructedSurvey.survey_score,
      survey_total: reconstructedSurvey.survey_total,
      transactions,
    };

    const isValid = rowErrors.length === 0 && !isDuplicate;
    if (isDuplicate) {
      duplicateCount += 1;
    } else if (rowErrors.length > 0) {
      errorCount += 1;
    } else {
      validCount += 1;
    }

    rows.push({
      rowNumber: rowIndex,
      fullName: payload.full_name ?? `${firstName} ${lastName}`,
      email,
      desiredRole,
      status,
      inferredStep,
      legacyId: legacyId || null,
      isValid,
      isDuplicate,
      errors: rowErrors,
      warnings: rowWarnings,
      payload,
    });
  }

  return {
    success: true,
    rows,
    summary: {
      totalRows: rows.length,
      validRowsCount: validCount,
      duplicateRowsCount: duplicateCount,
      errorRowsCount: errorCount,
    },
  };
}
