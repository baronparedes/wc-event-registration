import { describe, expect, it } from 'vitest';

import {
  convertYearsToMonthYear,
  normalizeDateToYMD,
  normalizeGlcStatus,
  normalizeRecruitmentRole,
  normalizeRecruitmentStatus,
  parseCsvTextToRows,
  parseGlcStatus,
  parseRecruitmentCsvText,
  reconstructDoctrinalSurvey,
} from '../importCsv';
import { recruitmentApplicationRecordSchema } from '../schemas';
import type { SurveyQuestionItem } from '../types';

describe('recruitment importCsv helpers', () => {
  describe('normalizeDateToYMD', () => {
    it('normalizes ISO YYYY-MM-DD strings', () => {
      expect(normalizeDateToYMD('1995-04-20')).toBe('1995-04-20');
    });

    it('normalizes M/D/YYYY strings', () => {
      expect(normalizeDateToYMD('4/5/1990')).toBe('1990-04-05');
      expect(normalizeDateToYMD('12/25/1992')).toBe('1992-12-25');
    });

    it('returns null for empty or invalid strings', () => {
      expect(normalizeDateToYMD('')).toBeNull();
      expect(normalizeDateToYMD(null)).toBeNull();
      expect(normalizeDateToYMD('invalid-date')).toBeNull();
    });
  });

  describe('convertYearsToMonthYear', () => {
    it('preserves existing YYYY MMM format', () => {
      expect(convertYearsToMonthYear('2024-01-01', '2019 Jun')).toBe('2019 Jun');
    });

    it('subtracts years from created year and defaults to Jan', () => {
      expect(convertYearsToMonthYear('2024-05-10', '3')).toBe('2021 Jan');
      expect(convertYearsToMonthYear('2024-05-10', 5)).toBe('2019 Jan');
    });

    it('handles non-numeric or empty strings safely', () => {
      const currentYear = new Date().getUTCFullYear();
      expect(convertYearsToMonthYear(null, '')).toBe(`${currentYear} Jan`);
    });
  });

  describe('normalizeRecruitmentRole', () => {
    it('maps variations of role names accurately', () => {
      expect(normalizeRecruitmentRole('Prayer Coach')).toBe('Prayer Coach');
      expect(normalizeRecruitmentRole('prayer')).toBe('Prayer Coach');
      expect(normalizeRecruitmentRole('Backroom Support')).toBe('Backroom Support');
      expect(normalizeRecruitmentRole('IMT Support')).toBe('IMT Support');
      expect(normalizeRecruitmentRole('VMT Support')).toBe('VMT Support');
      expect(normalizeRecruitmentRole('usher')).toBe('Usher');
      expect(normalizeRecruitmentRole('something else')).toBe('Usher');
    });
  });

  describe('normalizeRecruitmentStatus', () => {
    it('maps legacy statuses to domain statuses', () => {
      expect(normalizeRecruitmentStatus('deployed')).toBe('deployed');
      expect(normalizeRecruitmentStatus('active')).toBe('active');
      expect(normalizeRecruitmentStatus('declined')).toBe('declined');
      expect(normalizeRecruitmentStatus('rejected')).toBe('declined');
      expect(normalizeRecruitmentStatus('on hold')).toBe('on_hold');
      expect(normalizeRecruitmentStatus('withdrawn')).toBe('withdrawn');
      expect(normalizeRecruitmentStatus('archived')).toBe('archived');
    });
  });

  describe('normalizeGlcStatus & parseGlcStatus', () => {
    it('maps affirmative and completion legacy values to Completed', () => {
      for (const value of [
        'Yes',
        'yes',
        'Y',
        'true',
        'Done',
        'Finished',
        'Complete',
        'Completed',
        'GLC 1 Completed',
        'Graduated',
        'Passed',
      ]) {
        expect(parseGlcStatus(value)).toEqual({ status: 'Completed', isUnrecognized: false });
        expect(normalizeGlcStatus(value)).toBe('Completed');
      }
    });

    it('maps in-progress legacy values to Ongoing', () => {
      for (const value of [
        'Ongoing',
        'On-going',
        'On going',
        'In Progress',
        'in-progress',
        'Currently Taking',
        'Taking',
        'Enrolled',
        'Active',
      ]) {
        expect(parseGlcStatus(value)).toEqual({ status: 'Ongoing', isUnrecognized: false });
        expect(normalizeGlcStatus(value)).toBe('Ongoing');
      }
    });

    it('maps negative or empty values to None without flagging as unrecognized', () => {
      for (const value of [
        '',
        '   ',
        'No',
        'N',
        'None',
        'false',
        'N/A',
        'NA',
        'Not yet',
        'Not started',
        'Not completed',
        'Incomplete',
        '-',
      ]) {
        expect(parseGlcStatus(value)).toEqual({ status: 'None', isUnrecognized: false });
        expect(normalizeGlcStatus(value)).toBe('None');
      }
    });

    it('defaults unrecognized non-empty values to None and flags them as unrecognized', () => {
      expect(parseGlcStatus('Maybe later')).toEqual({ status: 'None', isUnrecognized: true });
      expect(parseGlcStatus('Pending')).toEqual({ status: 'None', isUnrecognized: true });
      expect(normalizeGlcStatus('Pending')).toBe('None');
    });
  });

  describe('parseCsvTextToRows', () => {
    it('handles commas, quotes, and escaped quotes properly', () => {
      const csv = 'Name,Bio,Role\n"Doe, John","He said ""Hello""",Usher';
      const rows = parseCsvTextToRows(csv);
      expect(rows).toEqual([
        ['Name', 'Bio', 'Role'],
        ['Doe, John', 'He said "Hello"', 'Usher'],
      ]);
    });
  });

  describe('parseRecruitmentCsvText', () => {
    const legacyHeaders = [
      'ID',
      'Created',
      'Role',
      'Status',
      'First Name',
      'Middle Name',
      'Last Name',
      'Nickname',
      'DOB',
      'Age',
      'Mobile Number',
      'Email',
      'Gender',
      'Attestation',
      'Endorsement Info',
      'Scheduled Orientation On',
      'Scheduled Evaluation On',
      'Scheduled Observation On',
      'Scheduled Interview On',
      'Scheduled Operations Onboarding On',
      'Started On',
      'Constant DGroup Attendee?',
      'GCL 1 Course Status',
      'GLC 2 Course Status',
      'Is this your first time to apply in the Welcome Center?',
      'What happened to previous application?',
      'Life Stage',
      'Wedding Anniversary',
      'Occupation',
      'Company Name',
      'Emergency Contact Name',
      'Emergency Contact Number',
      'Relation to the Applicant',
      'CCF Member in Years',
      'Other Ministries',
      'How long as a DGroup Member (In Years)',
      'Name of DGroup Leader',
      'Email of DGroup Leader',
      'Mobile of DGroup Leader',
      'Is a DGroup Leader?',
      'How long as a DGroup Leader (In Years)',
      'How many members do you have?',
    ].join(',');

    it('correctly maps 42-column legacy records and infers steps for scheduled applicants', () => {
      const legacyRow = [
        '101',
        '2024-01-10T08:00:00Z',
        'Prayer Coach',
        'active',
        'Grace',
        'Cruz',
        'Santos',
        'Gigi',
        '1992-08-14',
        '32',
        '09171112233',
        'grace.santos@example.com',
        'Female',
        '2024-01-10T08:00:00Z',
        'Endorsed',
        '2024-02-15T14:00:00Z',
        '',
        '',
        '2024-01-20T10:00:00Z',
        '',
        '',
        'Yes',
        'Completed',
        'Ongoing',
        'Yes',
        '',
        'Married',
        '2018-12-08',
        'Teacher',
        'Bright Academy',
        'Mark Santos',
        '09175556677',
        'Spouse',
        '4',
        'Choir',
        '3',
        'Pastor Joel',
        'joel@example.com',
        '09189998877',
        'Yes',
        '1',
        '6',
      ].join(',');

      const csvContent = `${legacyHeaders}\n${legacyRow}`;
      const result = parseRecruitmentCsvText(csvContent);

      expect(result.success).toBe(true);
      expect(result.summary.totalRows).toBe(1);
      expect(result.summary.validRowsCount).toBe(1);

      const parsedRow = result.rows[0];
      expect(parsedRow.legacyId).toBe('101');
      expect(parsedRow.fullName).toBe('Grace Cruz Santos');
      expect(parsedRow.email).toBe('grace.santos@example.com');
      expect(parsedRow.desiredRole).toBe('Prayer Coach');
      expect(parsedRow.inferredStep).toBe(3); // Has interview & orientation scheduled
      expect(parsedRow.payload.spiritual_background.ccf_member_since).toBe('2020 Jan'); // 2024 - 4
      expect(parsedRow.payload.dgroup_info.member_since).toBe('2021 Jan'); // 2024 - 3
      expect(parsedRow.payload.dgroup_info.is_dgroup_leader).toBe(true);
      expect(parsedRow.payload.dgroup_info.leader_since).toBe('2023 Jan'); // 2024 - 1
      expect(parsedRow.payload.dgroup_info.dgroup_member_count).toBe(6);
      expect(parsedRow.payload.is_endorsed).toBe(true);
      expect(parsedRow.payload.transactions.length).toBe(3); // Step 1 (reg), 2 (interview), 3 (orientation)
    });

    it('infers step 9 and backfills completed transactions for deployed applicants', () => {
      const deployedRow = [
        '102',
        '2023-05-01T08:00:00Z',
        'Usher',
        'deployed',
        'Juan',
        '',
        'Reyes',
        'Johnny',
        '1990-01-01',
        '34',
        '09170001122',
        'juan.reyes@example.com',
        'Male',
        '2023-05-01T08:00:00Z',
        'Approved',
        '',
        '',
        '',
        '',
        '',
        '2023-08-01',
        'Yes',
        'Completed',
        'None',
        'No',
        'Previous applied in 2021',
        'Single',
        '',
        'Developer',
        'Acme Inc',
        'Ana Reyes',
        '09172223344',
        'Sister',
        '2',
        'None',
        '2',
        'Leader Tim',
        'tim@example.com',
        '09178887766',
        'No',
        '',
        '',
      ].join(',');

      const csvContent = `${legacyHeaders}\n${deployedRow}`;
      const result = parseRecruitmentCsvText(csvContent);

      expect(result.success).toBe(true);
      expect(result.summary.validRowsCount).toBe(1);

      const parsedRow = result.rows[0];
      expect(parsedRow.status).toBe('deployed');
      expect(parsedRow.inferredStep).toBe(9);
      expect(parsedRow.payload.confirmed_role).toBe('Usher');

      // For Usher, Step 6 (Onboarding) is skipped
      const step6Tx = parsedRow.payload.transactions.find((tx) => tx.step_number === 6);
      expect(step6Tx?.status).toBe('skipped');

      // Step 9 is completed
      const step9Tx = parsedRow.payload.transactions.find((tx) => tx.step_number === 9);
      expect(step9Tx?.status).toBe('completed');
    });

    it('flags duplicate emails and records with missing required fields', () => {
      const existingEmails = new Set(['existing@example.com']);

      const duplicateRow = [
        '103',
        '2024-01-01T00:00:00Z',
        'Usher',
        'active',
        'Existing',
        '',
        'User',
        'Exist',
        '1995-01-01',
        '29',
        '09171234567',
        'existing@example.com',
      ].join(',');

      const invalidRow = [
        '104',
        '2024-01-01T00:00:00Z',
        'Usher',
        'active',
        '', // missing first name
        '',
        'User',
        'U',
        'invalid-dob',
        '',
        '',
        'no-name@example.com',
      ].join(',');

      const csvContent = `${legacyHeaders}\n${duplicateRow}\n${invalidRow}`;
      const result = parseRecruitmentCsvText(csvContent, existingEmails);

      expect(result.summary.totalRows).toBe(2);
      expect(result.summary.validRowsCount).toBe(0);
      expect(result.summary.duplicateRowsCount).toBe(1);
      expect(result.summary.errorRowsCount).toBe(1);

      expect(result.rows[0].isDuplicate).toBe(true);
      expect(result.rows[1].isValid).toBe(false);
      expect(result.rows[1].errors).toContain('First name is required');
      expect(result.rows[1].errors).toContain(
        'Valid date of birth (YYYY-MM-DD or MM/DD/YYYY) is required',
      );
    });

    it('produces payloads that satisfy recruitmentApplicationRecordSchema when glc2 and leader_email are blank or invalid', () => {
      const minimalHeaders = [
        'First Name',
        'Last Name',
        'Nickname',
        'DOB',
        'Mobile Number',
        'Email',
        'Gender',
        'Role',
        'GLC 2 Course Status',
        'Email of DGroup Leader',
      ].join(',');
      const row = [
        'Juan',
        'Dela Cruz',
        'Juan',
        '1995-04-20',
        '09171234567',
        'juan@example.com',
        'Male',
        'Usher',
        '',
        'N/A',
      ].join(',');

      const result = parseRecruitmentCsvText(`${minimalHeaders}\n${row}`);
      expect(result.summary.validRowsCount).toBe(1);

      const { payload } = result.rows[0];
      expect(payload.current_step).toBe(2);
      expect(payload.spiritual_background.glc2_status).toBe('None');
      expect(payload.dgroup_info.leader_email).toBe('leader@example.com');

      const recordCheck = recruitmentApplicationRecordSchema.safeParse({
        id: '00000000-0000-4000-8000-000000000001',
        auth_user_id: null,
        email: payload.email,
        first_name: payload.first_name,
        middle_name: payload.middle_name ?? null,
        last_name: payload.last_name,
        full_name: payload.full_name,
        nickname: payload.nickname,
        phone: payload.phone,
        date_of_birth: payload.date_of_birth,
        gender: payload.gender,
        life_stage: payload.life_stage,
        avatar_object_key: null,
        desired_role: payload.desired_role,
        confirmed_role: payload.confirmed_role ?? null,
        personal_details: payload.personal_details,
        emergency_contact: payload.emergency_contact,
        application_history: payload.application_history,
        spiritual_background: payload.spiritual_background,
        dgroup_info: payload.dgroup_info,
        applicant_attested_at: payload.applicant_attested_at,
        survey_answers: {},
        survey_score: 0,
        survey_total: 0,
        current_step: payload.current_step,
        status: payload.status,
        dgroup_approval_id: null,
        dgroup_approval_status: null,
        vmt_registered: false,
        ccf_vmt_id: null,
        ccf_vmt_date: null,
        vmt_registered_at: null,
        vmt_verified_by: null,
        service_commitments: {},
        assigned_rfid_member_id: null,
        promoted_user_id: null,
        deployed_at: null,
        created_at: payload.created_at,
        updated_at: payload.created_at,
      });

      expect(recordCheck.success).toBe(true);
    });
  });

  describe('reconstructDoctrinalSurvey', () => {
    const sampleQuestions: SurveyQuestionItem[] = [
      {
        field_key: 'survey_q1',
        label: 'Jesus Christ is God.',
        field_type: 'radio',
        is_required: true,
        is_active: true,
        correct_answer: 'true',
      },
      {
        field_key: 'survey_q3',
        label: 'Salvation means that the believer will no longer commit any sin.',
        field_type: 'radio',
        is_required: true,
        is_active: true,
        correct_answer: 'false',
      },
      {
        field_key: 'survey_q10',
        label: 'The Holy Spirit is God, equal with the Father and the Son.',
        field_type: 'radio',
        is_required: true,
        is_active: true,
        correct_answer: 'true',
      },
      {
        field_key: 'survey_q17',
        label: 'Worship is our proper response to who God is and what He has done through Christ.',
        field_type: 'radio',
        is_required: true,
        is_active: true,
        correct_answer: 'true',
      },
    ];

    it('reconstructs wrong answers from multiline remarks and matches score', () => {
      const remarks =
        'Answered False on The Holy Spirit is God, equal with the Father and the Son.\r\rAnswered False on Worship is our proper response to who God is and what He has done through Christ.\r\r';

      const result = reconstructDoctrinalSurvey(remarks, '2', sampleQuestions);

      expect(result.warnings).toEqual([]);
      expect(result.survey_score).toBe(2);
      expect(result.survey_total).toBe(4);
      expect(result.survey_answers).toEqual({
        survey_q1: 'true',
        survey_q3: 'false',
        survey_q10: 'false',
        survey_q17: 'false',
      });
    });

    it('fills all correct answers when score is perfect and remarks are empty', () => {
      const result = reconstructDoctrinalSurvey('', '4', sampleQuestions);

      expect(result.warnings).toEqual([]);
      expect(result.survey_score).toBe(4);
      expect(result.survey_total).toBe(4);
      expect(result.survey_answers).toEqual({
        survey_q1: 'true',
        survey_q3: 'false',
        survey_q10: 'true',
        survey_q17: 'true',
      });
    });

    it('stores score/total with empty answers and warning when score < total and remarks are blank', () => {
      const result = reconstructDoctrinalSurvey('', '3', sampleQuestions);

      expect(result.survey_answers).toEqual({});
      expect(result.survey_score).toBe(3);
      expect(result.survey_total).toBe(4);
      expect(result.warnings[0]).toContain('3/4');
    });

    it('keeps reconstructed score and warns when CSV score differs from remarks', () => {
      const remarks =
        'Answered False on The Holy Spirit is God, equal with the Father and the Son.';
      const result = reconstructDoctrinalSurvey(remarks, '1', sampleQuestions);

      expect(result.survey_score).toBe(3);
      expect(result.survey_total).toBe(4);
      expect(result.survey_answers.survey_q10).toBe('false');
      expect(result.warnings[0]).toContain('differs from reconstructed score');
    });

    it('matches remarks with minor grammar/wording differences via token overlap fallback', () => {
      const grammarQuestions: SurveyQuestionItem[] = [
        ...sampleQuestions,
        {
          field_key: 'survey_q13',
          label:
            'The Bible is the highest and final authority in all things, not religious traditions or human authority.',
          field_type: 'radio',
          is_required: true,
          is_active: true,
          correct_answer: 'true',
        },
        {
          field_key: 'survey_q14',
          label: 'The Church is the genuine believers in Christ, not a place or a building.',
          field_type: 'radio',
          is_required: true,
          is_active: true,
          correct_answer: 'true',
        },
      ];

      const remarks = [
        'Answered False on The Bible is the highest and final authority on all things, not religious tradition or human authority.',
        'Answered False on The Church are the genuine believers in Christ, not a place or building.',
      ].join('\n');

      const result = reconstructDoctrinalSurvey(remarks, '4', grammarQuestions);

      expect(result.warnings).toEqual([]);
      expect(result.survey_score).toBe(4);
      expect(result.survey_total).toBe(6);
      expect(result.survey_answers.survey_q13).toBe('false');
      expect(result.survey_answers.survey_q14).toBe('false');
    });

    it('handles empty inputs, partial substring matches, and unrecognized/unmatched remarks', () => {
      expect(reconstructDoctrinalSurvey('', '', sampleQuestions)).toEqual({
        survey_answers: {},
        survey_score: 0,
        survey_total: 0,
        warnings: [],
      });

      const remarks = [
        'Some free-form note without Answered prefix',
        'Answered False on Completely unknown theological statement',
        'Answered True on believer will no longer commit any sin',
      ].join('\n');

      const result = reconstructDoctrinalSurvey(remarks, '3', sampleQuestions);
      expect(result.survey_answers.survey_q3).toBe('true');
      expect(result.warnings.some((w) => w.includes('Unrecognized'))).toBe(true);
      expect(result.warnings.some((w) => w.includes('Could not match'))).toBe(true);
    });
  });

  describe('additional parser edge cases', () => {
    it('handles empty, header-only, and unterminated quote CSV inputs', () => {
      expect(parseRecruitmentCsvText('   ').success).toBe(false);
      expect(parseRecruitmentCsvText('First Name,Last Name').success).toBe(false);
      expect(parseRecruitmentCsvText('First Name\n"unterminated').success).toBe(false);
    });

    it('infers Prayer Coach onboarding step, ongoing GLC statuses, dgroup leader fields, and intra-CSV duplicates', () => {
      const headers = [
        'Created',
        'Role',
        'Status',
        'First Name',
        'Last Name',
        'Nickname',
        'DOB',
        'Mobile Number',
        'Email',
        'Gender',
        'Scheduled Interview On',
        'Scheduled Orientation On',
        'Scheduled Observation On',
        'Scheduled Evaluation On',
        'Scheduled Operations Onboarding On',
        'GCL 1 Course Status',
        'GLC 2 Course Status',
        'Is a DGroup Leader?',
        'How long as a DGroup Leader (In Years)',
        'How many members do you have?',
      ].join(',');

      const row1 = [
        '2024-01-10T08:00:00Z',
        'Prayer Coach',
        'on_hold',
        'Ana',
        'Reyes',
        'Ana',
        '03/15/92',
        '09171112222',
        'ana@example.com',
        'Female',
        '2024-01-15T08:00:00Z',
        '2024-01-20T08:00:00Z',
        '2024-01-25T08:00:00Z',
        '2024-02-01T08:00:00Z',
        '2024-02-10T08:00:00Z',
        'Ongoing',
        'Ongoing',
        'Yes',
        '2',
        '8',
      ].join(',');

      const row2Duplicate = [
        '2024-01-11T08:00:00Z',
        'VMT Support',
        'withdrawn',
        'Ana',
        'Reyes',
        'Ana',
        '1992-03-15',
        '09171112222',
        'ana@example.com',
        'Female',
        '',
        '',
        '',
        '',
        '',
        'None',
        'Completed',
        'No',
        '',
        '',
      ].join(',');

      const result = parseRecruitmentCsvText(`${headers}\n${row1}\n${row2Duplicate}`);

      expect(result.summary.validRowsCount).toBe(1);
      expect(result.summary.duplicateRowsCount).toBe(1);

      const first = result.rows[0];
      expect(first.inferredStep).toBe(6);
      expect(first.status).toBe('on_hold');
      expect(first.payload.date_of_birth).toBe('1992-03-15');
      expect(first.payload.spiritual_background.glc1_status).toBe('Ongoing');
      expect(first.payload.spiritual_background.glc2_status).toBe('Ongoing');
      expect(first.payload.dgroup_info.is_dgroup_leader).toBe(true);
      expect(first.payload.dgroup_info.dgroup_member_count).toBe(8);
      expect(first.payload.transactions.some((tx) => tx.step_key === 'onboarding')).toBe(true);

      expect(result.rows[1].isDuplicate).toBe(true);
      expect(result.rows[1].status).toBe('withdrawn');
      expect(result.rows[1].desiredRole).toBe('VMT Support');
    });

    it('captures legacy Yes/On-going/No GLC values, supports GCL 2 alias, and warns on unrecognized GLC values', () => {
      const headers = [
        'ID',
        'Created',
        'Role',
        'Status',
        'First Name',
        'Last Name',
        'DOB',
        'Mobile Number',
        'Email',
        'Gender',
        'GCL 1 Course Status',
        'GCL 2 Course Status',
      ].join(',');

      const legacyYesRow = [
        '54',
        '4/7/24 14:33',
        'Prayer Coach (Gospel Sharer)',
        'Completed',
        'ALEX',
        'REYES',
        '10/12/80',
        '09171112233',
        'alex.reyes@example.com',
        'Male',
        'Yes',
        'Yes',
      ].join(',');

      const ongoingAndUnknownRow = [
        '55',
        '4/8/24 10:00',
        'Usher',
        'active',
        'Jane',
        'Doe',
        '1995-05-10',
        '09171234567',
        'jane.doe@example.com',
        'Female',
        'On-going',
        'Waitlisted',
      ].join(',');

      const result = parseRecruitmentCsvText(
        `${headers}\n${legacyYesRow}\n${ongoingAndUnknownRow}`,
      );

      expect(result.success).toBe(true);
      expect(result.summary.validRowsCount).toBe(2);

      const first = result.rows[0];
      expect(first.payload.spiritual_background.glc1_status).toBe('Completed');
      expect(first.payload.spiritual_background.glc2_status).toBe('Completed');
      expect(first.warnings).toEqual([]);

      const second = result.rows[1];
      expect(second.payload.spiritual_background.glc1_status).toBe('Ongoing');
      expect(second.payload.spiritual_background.glc2_status).toBe('None');
      expect(second.warnings).toContain('Unrecognized GLC 2 status "Waitlisted" defaulted to None');
    });
  });
});
