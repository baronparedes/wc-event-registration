import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_EVALUATION_TEMPLATES,
  DEFAULT_INTERVIEW_TEMPLATE,
  DEFAULT_REACTIVATION_RULES,
  type RecruitmentSettingsInput,
} from '@/lib/domain/recruitment';

import { EvaluationTemplatesTab } from '../EvaluationTemplatesTab';

function Harness() {
  const { control, setValue } = useForm<RecruitmentSettingsInput>({
    defaultValues: {
      is_recruitment_open: true,
      eligibility_rules: {
        min_age: 18,
        max_age: 45,
        min_dgroup_months: 6,
        requires_glc1_completed: true,
      },
      reactivation_rules: DEFAULT_REACTIVATION_RULES,
      vmt_registration_url: '',
      orientation_instructions: '',
      survey_questions: [],
      endorsement_questions: [],
      interview_template: DEFAULT_INTERVIEW_TEMPLATE,
      evaluation_templates: structuredClone(DEFAULT_EVALUATION_TEMPLATES),
    },
  });

  return <EvaluationTemplatesTab control={control} setValue={setValue} />;
}

describe('EvaluationTemplatesTab', () => {
  it('edits Prayer Coach template fields, guidance notes, metadata, sections, criteria, and resets to default', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    // Edit form title
    const titleInput = screen.getByDisplayValue('Evaluation Report for Prayer Coach');
    await user.clear(titleInput);
    await user.type(titleInput, 'Custom PC Eval');
    expect(screen.getByDisplayValue('Custom PC Eval')).toBeInTheDocument();

    // Add, edit, and remove a guidance note
    await user.click(screen.getByRole('button', { name: /Add Note/i }));
    const note3 = screen.getByDisplayValue('New guidance note');
    await user.type(note3, ' extra');
    await user.click(screen.getByRole('button', { name: 'Remove guidance note 3' }));

    // Add, edit, toggle, and remove metadata field
    await user.click(screen.getByRole('button', { name: /Add Metadata Field/i }));
    const newFieldInput = screen.getByDisplayValue('New Field');
    await user.clear(newFieldInput);
    await user.type(newFieldInput, 'Service Slot');
    // Toggle field type select and checkboxes on the metadata row
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.click(screen.getByRole('option', { name: 'Long Text' }));
    const requiredCheckboxes = screen.getAllByLabelText('Required');
    await user.click(requiredCheckboxes[0]);
    const activeCheckboxes = screen.getAllByLabelText('Active');
    await user.click(activeCheckboxes[0]);
    await user.click(screen.getByRole('button', { name: 'Remove metadata field Service Slot' }));

    // Add a section, edit numeral & title, toggle Allow NA & Active, add/edit/toggle/remove a criterion, then remove section
    await user.click(screen.getByRole('button', { name: /Add Section/i }));
    const newSecNumeral = screen.getByDisplayValue('V');
    await user.clear(newSecNumeral);
    await user.type(newSecNumeral, 'V1');
    const newSecTitle = screen.getByDisplayValue('NEW SECTION');
    await user.clear(newSecTitle);
    await user.type(newSecTitle, 'FOLLOW UP');
    const allowNaCheckboxes = screen.getAllByLabelText('Allow NA');
    await user.click(allowNaCheckboxes[allowNaCheckboxes.length - 1]);
    await user.click(screen.getByRole('button', { name: /Add Criterion to FOLLOW UP/i }));
    const crit2 = screen.getByDisplayValue('New criterion');
    await user.type(crit2, ' updated');
    const allActiveCheckboxes = screen.getAllByLabelText('Active');
    await user.click(allActiveCheckboxes[allActiveCheckboxes.length - 1]);
    await user.click(allActiveCheckboxes[allActiveCheckboxes.length - 3]);
    const removeCrit2Buttons = screen.getAllByRole('button', { name: 'Remove criterion 2' });
    await user.click(removeCrit2Buttons[removeCrit2Buttons.length - 1]);
    await user.click(screen.getByRole('button', { name: 'Remove section FOLLOW UP' }));

    // Reset Prayer Coach to default and open/close Preview Form modal
    await user.click(screen.getByRole('button', { name: /Reset to Default/i }));
    expect(screen.getByDisplayValue('Evaluation Report for Prayer Coach')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Preview Form/i }));
    expect(screen.getByText('Interactive Preview')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close dialog$/i }));
  });

  it('creates and removes a template for another role', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    // Switch role to IMT Support (unconfigured) via FormSelectField custom dropdown
    await user.click(screen.getByRole('button', { name: /Prayer Coach \(Configured\)/i }));
    await user.click(screen.getByRole('option', { name: /IMT Support \(Not Configured\)/i }));

    expect(screen.getByText(/No Evaluation Template for IMT Support Yet/i)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Create Evaluation Template for IMT Support/i }),
    );

    expect(screen.getByDisplayValue('Evaluation Report for IMT Support')).toBeInTheDocument();

    // Remove IMT Support template
    await user.click(screen.getByRole('button', { name: /Remove Role Template/i }));
    expect(screen.getByText(/No Evaluation Template for IMT Support Yet/i)).toBeInTheDocument();
  });

  it('adds, edits, toggles pre-selected, and removes options on a Multi-Select metadata field', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    // Switch to Usher which has the Position Evaluated multi_select field
    await user.click(screen.getByRole('button', { name: /Prayer Coach \(Configured\)/i }));
    await user.click(screen.getByRole('option', { name: /Usher \(Configured\)/i }));

    expect(screen.getByDisplayValue('Usher (Guest Assistant)')).toBeInTheDocument();
    expect(screen.getByDisplayValue('GLC Redemption')).toBeInTheDocument();

    // Add a new option, rename it, toggle Pre-selected on & off, then remove it
    await user.click(screen.getByRole('button', { name: /Add Option/i }));
    const newOptionInput = screen.getByDisplayValue('Option 5');
    await user.clear(newOptionInput);
    await user.type(newOptionInput, 'Bible Issuer');
    expect(screen.getByDisplayValue('Bible Issuer')).toBeInTheDocument();

    const preSelectedCheckboxes = screen.getAllByLabelText('Pre-selected');
    await user.click(preSelectedCheckboxes[preSelectedCheckboxes.length - 1]);
    await user.click(preSelectedCheckboxes[preSelectedCheckboxes.length - 1]);

    await user.click(screen.getByRole('button', { name: 'Remove option Bible Issuer' }));
    expect(screen.queryByDisplayValue('Bible Issuer')).not.toBeInTheDocument();

    // Add a new field and switch its type to Multi-Select to auto-seed Option 1
    await user.click(screen.getByRole('button', { name: /Add Metadata Field/i }));
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.click(screen.getByRole('option', { name: 'Multi-Select' }));
    expect(screen.getByDisplayValue('Option 1')).toBeInTheDocument();
  });
});
