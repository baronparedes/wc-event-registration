import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useGoogleSheetReverseSyncPreviewQuery,
  useReverseSyncDisabledMembersMutation,
} from '@/hooks/domain/members';

import { GoogleSheetReverseSyncPanel } from '../GoogleSheetReverseSyncPanel';

vi.mock('@/hooks/domain/members', () => ({
  useGoogleSheetReverseSyncPreviewQuery: vi.fn(),
  useReverseSyncDisabledMembersMutation: vi.fn(),
}));

const mockUseIsMobileViewport = vi.fn(() => false);
vi.mock('@/hooks/utils', () => ({
  useIsMobileViewport: () => mockUseIsMobileViewport(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('GoogleSheetReverseSyncPanel', () => {
  const mockRefetch = vi.fn();
  const mockMutateAsync = vi.fn();
  const mockReset = vi.fn();

  function setupMocks(
    previewOverrides: Partial<ReturnType<typeof useGoogleSheetReverseSyncPreviewQuery>> = {},
    mutationOverrides: Partial<ReturnType<typeof useReverseSyncDisabledMembersMutation>> = {},
  ) {
    vi.mocked(useGoogleSheetReverseSyncPreviewQuery).mockReturnValue({
      data: undefined,
      isFetching: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
      ...previewOverrides,
    } as unknown as ReturnType<typeof useGoogleSheetReverseSyncPreviewQuery>);

    vi.mocked(useReverseSyncDisabledMembersMutation).mockReturnValue({
      mutateAsync: mockMutateAsync,
      reset: mockReset,
      isPending: false,
      data: undefined,
      error: null,
      ...mutationOverrides,
    } as unknown as ReturnType<typeof useReverseSyncDisabledMembersMutation>);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseIsMobileViewport.mockReturnValue(false);
    setupMocks();
  });

  it('renders loading state while preview is fetching', () => {
    setupMocks({ isFetching: true });

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('Loading disabled members reverse sync preview...'),
    ).toBeInTheDocument();
  });

  it('renders preview error state with retry action', () => {
    setupMocks({
      isError: true,
      error: new Error('Sheet is unreachable'),
    });

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    expect(screen.getByText('Failed to load reverse sync preview')).toBeInTheDocument();
    expect(screen.getByText('Sheet is unreachable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Retry Preview/i }));
    expect(mockReset).toHaveBeenCalledTimes(1);
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('renders preview rows, supports status filters, and executes reverse sync after confirmation', async () => {
    mockMutateAsync.mockResolvedValue({
      success: true,
      dry_run: false,
      sheet_title: 'Masterlist',
      rfid_column_letter: 'B',
      updated_count: 1,
      already_marked_count: 1,
      not_found_count: 1,
      total_disabled_members: 3,
      updated_rows: [],
      timestamp: '2026-12-01T08:00:00.000Z',
    });

    setupMocks({
      data: {
        success: true,
        dry_run: true,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        summary: {
          total_disabled_members: 3,
          total_sheet_rows: 10,
          to_update_count: 1,
          already_marked_count: 1,
          not_found_count: 1,
        },
        rows: [
          {
            status: 'will_update',
            member_uuid: 'u-1',
            row_number: 2,
            cell_range: "'Masterlist'!B2",
            current_rfid: 'RFID-001',
            next_rfid: 'RFID-001_deleted',
            first_name: 'Test First',
            last_name: 'Test One',
            nickname: 'Test Nick',
            email: 'test1@example.com',
          },
          {
            status: 'already_marked',
            member_uuid: 'u-2',
            row_number: 3,
            cell_range: "'Masterlist'!B3",
            current_rfid: 'RFID-002_deleted',
            next_rfid: null,
            first_name: 'Test Second',
            last_name: 'Test Two',
            nickname: 'Test Nick 2',
            email: null,
          },
          {
            status: 'not_found_in_sheet',
            member_uuid: 'u-3',
            row_number: null,
            cell_range: null,
            current_rfid: 'RFID-003',
            next_rfid: null,
            first_name: 'Test Third',
            last_name: 'Test Three',
            nickname: 'Test Nick 3',
            email: null,
          },
        ],
        timestamp: '2026-12-01T07:30:00.000Z',
      },
    });

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    // Defaults to To Update filter
    expect(screen.getByText('RFID-001')).toBeInTheDocument();
    expect(screen.getByText('RFID-001_deleted')).toBeInTheDocument();
    expect(screen.queryByText('RFID-002_deleted')).not.toBeInTheDocument();

    // Switch to Already Marked filter
    fireEvent.click(screen.getByRole('button', { name: 'Already Marked (1)' }));
    expect(screen.getByText('RFID-002_deleted')).toBeInTheDocument();

    // Confirm reverse sync
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Update Sheet \(1\)/i }));
    expect(screen.getByText('Confirm Google Sheet reverse sync')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Update Google Sheet' }));
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith('Updated 1 disabled member in Google Sheet.');
    });
  });

  it('renders mobile cards on mobile viewports', () => {
    mockUseIsMobileViewport.mockReturnValue(true);
    setupMocks({
      data: {
        success: true,
        dry_run: true,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        summary: {
          total_disabled_members: 1,
          total_sheet_rows: 1,
          to_update_count: 1,
          already_marked_count: 0,
          not_found_count: 0,
        },
        rows: [
          {
            status: 'will_update',
            member_uuid: 'u-1',
            row_number: 2,
            cell_range: "'Masterlist'!B2",
            current_rfid: 'RFID-001',
            next_rfid: 'RFID-001_deleted',
            first_name: 'Test First',
            last_name: 'Test One',
            nickname: 'Test Nick',
            email: null,
          },
        ],
        timestamp: '2026-12-01T07:30:00.000Z',
      },
    });

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    expect(screen.getByText('Sheet Row 2')).toBeInTheDocument();
    expect(screen.getByText('RFID-001_deleted')).toBeInTheDocument();
  });

  it('renders completion summary when reverse sync succeeds', () => {
    setupMocks(
      {},
      {
        data: {
          success: true,
          dry_run: false,
          sheet_title: 'Masterlist',
          rfid_column_letter: 'B',
          updated_count: 2,
          already_marked_count: 1,
          not_found_count: 0,
          total_disabled_members: 3,
          updated_rows: [],
          timestamp: '2026-12-01T08:00:00.000Z',
        },
      },
    );

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('Reverse sync completed — updated 2 RFID cells in "Masterlist"'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Preview Again/i })).toBeInTheDocument();
  });

  it('renders empty state and disables confirm when there are no disabled members', () => {
    setupMocks({
      data: {
        success: true,
        dry_run: true,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        summary: {
          total_disabled_members: 0,
          total_sheet_rows: 10,
          to_update_count: 0,
          already_marked_count: 0,
          not_found_count: 0,
        },
        rows: [],
        timestamp: '2026-12-01T07:30:00.000Z',
      },
    });

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    expect(screen.getByText('No disabled members found in the Hub')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm & Update Sheet \(0\)/i })).toBeDisabled();
  });

  it('shows info toast when execution updates 0 cells and error toast on failure', async () => {
    mockMutateAsync
      .mockResolvedValueOnce({
        success: true,
        dry_run: false,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        updated_count: 0,
        already_marked_count: 1,
        not_found_count: 0,
        total_disabled_members: 1,
        updated_rows: [],
        timestamp: '2026-12-01T08:00:00.000Z',
      })
      .mockRejectedValueOnce(new Error('403 Editor access required'));

    setupMocks({
      data: {
        success: true,
        dry_run: true,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        summary: {
          total_disabled_members: 1,
          total_sheet_rows: 5,
          to_update_count: 1,
          already_marked_count: 0,
          not_found_count: 0,
        },
        rows: [
          {
            status: 'will_update',
            member_uuid: 'u-1',
            row_number: 2,
            cell_range: "'Masterlist'!B2",
            current_rfid: 'RFID-001',
            next_rfid: 'RFID-001_deleted',
            first_name: 'Test First',
            last_name: 'Test One',
            nickname: 'Test Nick',
            email: null,
          },
        ],
        timestamp: '2026-12-01T07:30:00.000Z',
      },
    });

    render(
      <MemoryRouter>
        <GoogleSheetReverseSyncPanel />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Update Sheet \(1\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Update Google Sheet' }));
    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith('No Google Sheet RFID cells needed updating.');
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Update Sheet \(1\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Update Google Sheet' }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('403 Editor access required');
    });
  });
});
