import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';
import { FormEditorPage } from '@/pages/admin/forms/_form-editor';

const {
  mockNavigate,
  mockUseParams,
  mockUseAdminFormQuery,
  mockUseFormFieldsQuery,
  mockSaveFormMutateAsync,
  mockUseAdminAuthQuery,
} = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockUseParams: vi.fn(),
  mockUseAdminFormQuery: vi.fn(),
  mockUseFormFieldsQuery: vi.fn(),
  mockSaveFormMutateAsync: vi.fn(),
  mockUseAdminAuthQuery: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => mockUseParams(),
  };
});

vi.mock('@/hooks/domain/forms', () => ({
  useAdminFormQuery: (id?: string) => mockUseAdminFormQuery(id),
  useFormFieldsQuery: (id?: string, includeInactive?: boolean) =>
    mockUseFormFieldsQuery(id, includeInactive),
  useSaveFormMutation: () => ({
    mutateAsync: mockSaveFormMutateAsync,
    isPending: false,
  }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => {
    const res = mockUseAdminAuthQuery();
    return {
      ...res,
      can: () => true,
    };
  },
}));

vi.mock('@/components/domain/ai-generator', () => ({
  EntityBlueprintAiModal: (props: {
    isOpen: boolean;
    onClose: () => void;
    onApplyToForm?: (metadata: Record<string, unknown>, fields: unknown[]) => void;
    onCreatedSuccess?: (id: string, slug: string) => void;
  }) => {
    if (!props.isOpen) return null;
    return (
      <div data-testid="mock-ai-generator-modal">
        <button
          type="button"
          onClick={() => {
            props.onApplyToForm?.(
              {
                title: 'AI Generated Feedback Form',
                slug: 'ai-generated-feedback-form',
                description: 'Attendee feedback and ministry ratings.',
                audience: 'public',
                duplicate_policy: 'allow_multiple',
              },
              [],
            );
          }}
        >
          Mock Apply AI
        </button>
        <button
          type="button"
          onClick={() => {
            props.onCreatedSuccess?.('new-form-999', 'ai-generated-feedback-form');
          }}
        >
          Mock Create Success
        </button>
        <button type="button" onClick={props.onClose}>
          Mock Close
        </button>
      </div>
    );
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <FormEditorPage />
    </MemoryRouter>,
  );
}

describe('FormEditorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({});
    mockUseAdminFormQuery.mockReturnValue({
      data: null,
      isLoading: false,
    });
    mockUseFormFieldsQuery.mockReturnValue({
      data: [
        {
          id: 'field-1',
          field_key: 'custom_1',
          label: 'Custom Field',
          field_type: 'text',
          is_active: true,
        },
      ],
      isLoading: false,
    });
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        adminRole: 'super_admin',
      },
    });
  });

  it('renders create mode with full-page layout and right-aligned buttons', () => {
    const { container } = renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Create New Form' })).toBeInTheDocument();

    // Verify the form is full page (no max-w-2xl constraint)
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    expect(form).not.toHaveClass('max-w-2xl');
    expect(form).toHaveClass('space-y-6');

    // Verify action buttons container is right-aligned
    const actionsContainer = screen.getByRole('button', {
      name: 'Next: Manage Fields',
    }).parentElement;
    expect(actionsContainer).toHaveClass('justify-end');

    // Verify Cancel button precedes submit button and has expected styles
    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    const nextButton = screen.getByRole('button', { name: 'Next: Manage Fields' });
    expect(actionsContainer?.children[0]).toBe(cancelButton);
    expect(actionsContainer?.children[1]).toBe(nextButton);
  });

  it('navigates to admin forms when Cancel is clicked', () => {
    renderPage();

    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelButton);

    expect(mockNavigate).toHaveBeenCalledWith(ROUTE_PATHS.adminForms);
  });

  it('auto-generates slug from title in create mode and allows manual editing', async () => {
    renderPage();

    const titleInput = screen.getByPlaceholderText('e.g. Area Reservation Form');
    const slugInput = screen.getByPlaceholderText('e.g. summer-event-2025');

    // Auto-generate from title
    fireEvent.change(titleInput, { target: { value: 'Annual Youth Camp' } });
    await waitFor(() => {
      expect(slugInput).toHaveValue('annual-youth-camp');
    });

    // Manual edit overrides auto-generation
    fireEvent.change(slugInput, { target: { value: 'custom-youth-camp-2026' } });
    await waitFor(() => {
      expect(slugInput).toHaveValue('custom-youth-camp-2026');
    });

    // Further title updates should not overwrite the manual edit
    fireEvent.change(titleInput, { target: { value: 'Updated Youth Camp Title' } });
    expect(slugInput).toHaveValue('custom-youth-camp-2026');
  });

  it('submits new form with auto-generated slug and navigates to fields builder', async () => {
    mockSaveFormMutateAsync.mockResolvedValue({ id: 'form-123' });
    renderPage();

    const titleInput = screen.getByPlaceholderText('e.g. Area Reservation Form');
    fireEvent.change(titleInput, { target: { value: 'New Form Title' } });

    const submitButton = screen.getByRole('button', { name: 'Next: Manage Fields' });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockSaveFormMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: 'New Form Title',
            slug: 'new-form-title',
          }),
        }),
      );
      expect(mockNavigate).toHaveBeenCalledWith('/admin/forms/form-123/fields');
    });
  });

  it('renders edit mode with existing data and Save Changes button', () => {
    mockUseParams.mockReturnValue({ id: 'form-123' });
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Existing Form',
        slug: 'existing-form',
        description: 'Test description',
        status: 'published',
        duplicate_policy: 'block',
        audience: 'members',
        metadata: {},
      },
      isLoading: false,
    });

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Existing Form' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
  });

  it('renders publish requirements checker for draft forms and handles requirements validation', async () => {
    mockUseParams.mockReturnValue({ id: 'form-123' });
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Draft Form',
        slug: 'draft-form',
        status: 'draft',
        duplicate_policy: 'block',
        audience: 'members',
        metadata: {},
      },
      isLoading: false,
    });
    mockUseFormFieldsQuery.mockReturnValue({
      data: [],
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText(/Publish Requirements \(2\/3\)/i)).toBeInTheDocument();
    expect(screen.queryByText('✓ Form is ready to publish')).not.toBeInTheDocument();

    // Click Publish Form button to open modal
    const publishButton = screen.getByRole('button', { name: 'Publish Form' });
    fireEvent.click(publishButton);

    const modalHeading = await screen.findByRole('heading', {
      level: 2,
      name: 'Publish Form',
    });
    expect(modalHeading).toBeInTheDocument();
    expect(screen.getByText(/Form is missing required fields/i)).toBeInTheDocument();

    const allPublishButtons = screen.getAllByRole('button', { name: 'Publish Form' });
    const confirmButton = allPublishButtons[allPublishButtons.length - 1];
    expect(confirmButton).toBeDisabled();
  });

  it('allows moving form to draft, publishing, and archiving', async () => {
    mockUseParams.mockReturnValue({ id: 'form-123' });
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Draft Form',
        slug: 'draft-form',
        description: 'Test description',
        status: 'draft',
        duplicate_policy: 'block',
        audience: 'members',
        metadata: {},
      },
      isLoading: false,
    });
    mockSaveFormMutateAsync.mockResolvedValue({});

    renderPage();

    expect(screen.getByText(/Publish Requirements \(3\/3\)/i)).toBeInTheDocument();
    expect(screen.getByText('✓ Form is ready to publish')).toBeInTheDocument();

    // 1. Publish the form
    const publishButton = screen.getByRole('button', { name: 'Publish Form' });
    fireEvent.click(publishButton);

    const confirmModal = await screen.findByRole('heading', {
      level: 2,
      name: 'Publish Form',
    });
    expect(confirmModal).toBeInTheDocument();
    const allPublishButtons = screen.getAllByRole('button', { name: 'Publish Form' });
    fireEvent.click(allPublishButtons[allPublishButtons.length - 1]);

    await waitFor(() => {
      expect(mockSaveFormMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'form-123',
          data: expect.objectContaining({ status: 'published' }),
        }),
      );
    });

    // 2. Archive the form
    const archiveButton = screen.getByRole('button', { name: 'Archive' });
    fireEvent.click(archiveButton);

    const confirmArchiveDialog = await screen.findByRole('heading', {
      level: 2,
      name: 'Archive Form',
    });
    expect(confirmArchiveDialog).toBeInTheDocument();
    const allArchiveButtons = screen.getAllByRole('button', { name: 'Archive' });
    fireEvent.click(allArchiveButtons[allArchiveButtons.length - 1]);

    await waitFor(() => {
      expect(mockSaveFormMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'form-123',
          data: expect.objectContaining({ status: 'archived' }),
        }),
      );
    });
  });

  it('allows restoring an archived form back to draft', async () => {
    mockUseParams.mockReturnValue({ id: 'form-123' });
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Archived Form',
        slug: 'archived-form',
        status: 'archived',
        metadata: {},
      },
      isLoading: false,
    });

    renderPage();

    const moveToDraftButton = screen.getByRole('button', { name: 'Move to Draft' });
    fireEvent.click(moveToDraftButton);

    const confirmDialog = await screen.findByRole('heading', {
      level: 2,
      name: 'Move Form to Draft',
    });
    expect(confirmDialog).toBeInTheDocument();

    const allMoveToDraftButtons = screen.getAllByRole('button', { name: 'Move to Draft' });
    fireEvent.click(allMoveToDraftButtons[allMoveToDraftButtons.length - 1]);

    await waitFor(() => {
      expect(mockSaveFormMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'draft' }),
        }),
      );
    });
  });

  it('allows cancelling archive and restore confirm dialogs', async () => {
    mockUseParams.mockReturnValue({ id: 'form-123' });
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Form with Dialogs',
        slug: 'form-with-dialogs',
        status: 'published',
        metadata: {},
      },
      isLoading: false,
    });

    const { rerender } = renderPage();

    // Open and cancel archive dialog
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Archive Form' }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Archive Form' }),
      ).not.toBeInTheDocument();
    });

    // Rerender as archived to test restore cancel
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Archived Form',
        slug: 'archived-form',
        status: 'archived',
        metadata: {},
      },
      isLoading: false,
    });
    rerender(
      <MemoryRouter>
        <FormEditorPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Move to Draft' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Move Form to Draft' }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Move Form to Draft' }),
      ).not.toBeInTheDocument();
    });
  });

  it('navigates to adminForms when saveFormMutation returns without an id', async () => {
    mockUseParams.mockReturnValue({});
    mockSaveFormMutateAsync.mockResolvedValueOnce(null);

    renderPage();

    const titleInput = screen.getByPlaceholderText('e.g. Area Reservation Form');
    fireEvent.change(titleInput, { target: { value: 'Form Without ID' } });

    fireEvent.click(screen.getByRole('button', { name: 'Next: Manage Fields' }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(ROUTE_PATHS.adminForms);
    });
  });

  it('catches and logs error when saveFormMutation throws on submit', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUseParams.mockReturnValue({});
    mockSaveFormMutateAsync.mockRejectedValueOnce(new Error('Save failed'));

    renderPage();

    const titleInput = screen.getByPlaceholderText('e.g. Area Reservation Form');
    fireEvent.change(titleInput, { target: { value: 'Failing Form' } });

    fireEvent.click(screen.getByRole('button', { name: 'Next: Manage Fields' }));

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith('Failed to save form:', expect.any(Error));
    });

    consoleSpy.mockRestore();
  });

  it('handles error when handleUpdateStatus throws', async () => {
    mockUseParams.mockReturnValue({ id: 'form-123' });
    mockUseAdminFormQuery.mockReturnValue({
      data: {
        id: 'form-123',
        title: 'Status Update Fail',
        slug: 'status-update-fail',
        status: 'draft',
        metadata: {},
      },
      isLoading: false,
    });
    mockSaveFormMutateAsync.mockRejectedValueOnce(new Error('Status change failed'));

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Publish Form' }));

    const confirmModal = await screen.findByRole('heading', {
      level: 2,
      name: 'Publish Form',
    });
    expect(confirmModal).toBeInTheDocument();
    const allPublishButtons = screen.getAllByRole('button', { name: 'Publish Form' });
    fireEvent.click(allPublishButtons[allPublishButtons.length - 1]);

    await waitFor(() => {
      expect(mockSaveFormMutateAsync).toHaveBeenCalled();
    });
  });

  describe('Hub AI Generator integration', () => {
    it('renders Draft with Hub AI button in create mode and opens modal', () => {
      renderPage();

      const aiBtn = screen.getByRole('button', { name: /Draft with Hub AI/i });
      expect(aiBtn).toBeInTheDocument();

      fireEvent.click(aiBtn);
      expect(screen.getByTestId('mock-ai-generator-modal')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Mock Close' }));
      expect(screen.queryByTestId('mock-ai-generator-modal')).not.toBeInTheDocument();
    });

    it('populates form fields when AI blueprint is applied', async () => {
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: /Draft with Hub AI/i }));
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Mock Apply AI' }));
      });

      expect(screen.getByPlaceholderText('e.g. Area Reservation Form')).toHaveValue(
        'AI Generated Feedback Form',
      );
      expect(screen.getByLabelText('Slug')).toHaveValue('ai-generated-feedback-form');
    });

    it('navigates to form fields editor on creation success callback', () => {
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: /Draft with Hub AI/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Mock Create Success' }));

      expect(mockNavigate).toHaveBeenCalledWith('/admin/forms/new-form-999/fields');
    });
  });

  describe('Member Lookup Method setting', () => {
    it('defaults to both, saves selected member_lookup_mode, and hides when audience is public', async () => {
      mockSaveFormMutateAsync.mockResolvedValue({ id: 'form-lookup-1' });
      renderPage();

      const lookupTrigger = screen.getByLabelText('Member Lookup Method');
      expect(lookupTrigger).toHaveTextContent('Both (RFID / Member ID & Name)');

      fireEvent.click(lookupTrigger);
      fireEvent.click(screen.getByRole('option', { name: 'RFID / Member ID Only' }));
      expect(lookupTrigger).toHaveTextContent('RFID / Member ID Only');

      fireEvent.change(screen.getByPlaceholderText('e.g. Area Reservation Form'), {
        target: { value: 'Kiosk Only Form' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Next: Manage Fields' }));

      await waitFor(() => {
        expect(mockSaveFormMutateAsync).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              metadata: expect.objectContaining({
                member_lookup_mode: 'rfid',
              }),
            }),
          }),
        );
      });

      const audienceTrigger = screen.getByLabelText('Audience');
      fireEvent.click(audienceTrigger);
      fireEvent.click(screen.getByRole('option', { name: 'Public Only' }));
      expect(screen.queryByLabelText('Member Lookup Method')).not.toBeInTheDocument();
    });
  });
});
