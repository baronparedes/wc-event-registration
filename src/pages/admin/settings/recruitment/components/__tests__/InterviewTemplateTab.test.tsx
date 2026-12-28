import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_INTERVIEW_TEMPLATE,
  DEFAULT_REACTIVATION_RULES,
  type RecruitmentSettingsInput,
} from '@/lib/domain/recruitment';

import { InterviewTemplateTab } from '../InterviewTemplateTab';

function InterviewTemplateTabHarness() {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = useForm<RecruitmentSettingsInput>({
    defaultValues: {
      is_recruitment_open: true,
      eligibility_rules: {
        min_age: 18,
        max_age: 45,
        min_dgroup_months: 6,
        requires_glc1_completed: true,
      },
      reactivation_rules: { ...DEFAULT_REACTIVATION_RULES },
      vmt_registration_url: '',
      orientation_instructions: '',
      survey_questions: [],
      endorsement_questions: [],
      interview_template: structuredClone(DEFAULT_INTERVIEW_TEMPLATE),
    },
  });

  return (
    <InterviewTemplateTab
      control={control}
      register={register}
      setValue={setValue}
      errors={errors}
    />
  );
}

describe('InterviewTemplateTab', () => {
  it('renders seeded WC interview template items and allows adding, editing, removing, and resetting', async () => {
    const user = userEvent.setup();
    render(<InterviewTemplateTabHarness />);

    expect(screen.getByText('WC Volunteer Interview Form Template')).toBeInTheDocument();
    expect(screen.getByText('Requirement Checklist Items (10)')).toBeInTheDocument();
    expect(screen.getByText('Interview Questions (8)')).toBeInTheDocument();

    // Add and remove a guidance tip
    await user.click(screen.getByRole('button', { name: /Add Guidance Tip/i }));
    expect(screen.getByText('Guidance Bullet #4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove guidance bullet 4' }));
    expect(screen.queryByText('Guidance Bullet #4')).not.toBeInTheDocument();

    // Add and remove a checklist item and a question
    await user.click(screen.getByRole('button', { name: /Add Checklist Item/i }));
    expect(screen.getByText('Requirement Checklist Items (11)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove checklist item 11' }));
    expect(screen.getByText('Requirement Checklist Items (10)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add Question/i }));
    expect(screen.getByText('Interview Questions (9)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove question 9' }));
    expect(screen.getByText('Interview Questions (8)')).toBeInTheDocument();

    // Update a profile reference dropdown and role visibility dropdown (both set and clear)
    await user.click(screen.getByRole('button', { name: /Step 1: GLC 1 Status/i }));
    await user.click(screen.getAllByRole('option', { name: 'Step 1: Occupation & Company' })[0]);
    await user.click(screen.getAllByRole('button', { name: /Step 1: Occupation & Company/i })[0]);
    await user.click(screen.getAllByRole('option', { name: 'None' })[0]);

    await user.click(screen.getAllByRole('button', { name: /All Applicant Roles/i })[0]);
    await user.click(screen.getAllByRole('option', { name: 'Prayer Coach Only' })[0]);
    await user.click(screen.getAllByRole('button', { name: /Prayer Coach Only/i })[0]);
    await user.click(screen.getAllByRole('option', { name: 'All Applicant Roles' })[0]);

    // Update a question profile reference dropdown as well
    await user.click(screen.getByRole('button', { name: /Step 1: Life Stage \/ Civil Status/i }));
    await user.click(screen.getAllByRole('option', { name: 'None' })[0]);

    // Add one item then reset to default WC form
    await user.click(screen.getByRole('button', { name: /Add Checklist Item/i }));
    expect(screen.getByText('Requirement Checklist Items (11)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reset to Default WC Form/i }));
    expect(screen.getByText('Requirement Checklist Items (10)')).toBeInTheDocument();
    expect(screen.getByText('Interview Questions (8)')).toBeInTheDocument();
  });
});
