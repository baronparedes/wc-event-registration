import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';

import { ImportRecruitmentCsvButton } from '../ImportRecruitmentCsvButton';

function renderButton(ui: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[ROUTE_PATHS.adminRecruitment]}>
      <Routes>
        <Route path={ROUTE_PATHS.adminRecruitment} element={ui} />
        <Route path={ROUTE_PATHS.adminRecruitmentImport} element={<div>Import Page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ImportRecruitmentCsvButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders button with correct label', () => {
    renderButton(<ImportRecruitmentCsvButton />);
    expect(screen.getByRole('button', { name: /Import Legacy CSV/i })).toBeInTheDocument();
  });

  it('respects disabled prop', () => {
    renderButton(<ImportRecruitmentCsvButton disabled />);
    expect(screen.getByRole('button', { name: /Import Legacy CSV/i })).toBeDisabled();
  });

  it('navigates to the recruitment import page on click', () => {
    renderButton(<ImportRecruitmentCsvButton />);
    fireEvent.click(screen.getByRole('button', { name: /Import Legacy CSV/i }));

    expect(screen.getByText('Import Page')).toBeInTheDocument();
  });
});
