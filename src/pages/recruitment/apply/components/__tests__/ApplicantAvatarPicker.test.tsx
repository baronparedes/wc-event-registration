import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ApplicantAvatarPicker } from '../ApplicantAvatarPicker';

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

describe('ApplicantAvatarPicker', () => {
  it('renders existing member photo messaging and Replace Photo button when existingAvatarObjectKey is set', () => {
    render(
      <ApplicantAvatarPicker
        value={null}
        onChange={vi.fn()}
        existingAvatarObjectKey="avatars/members/m1.jpg"
        existingAvatarName="Jane Doe"
      />,
    );

    expect(screen.getByText('Existing photo on file')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Replace Photo/i })).toBeInTheDocument();
  });

  it('renders default Optional badge and Upload Photo button when no photo is present', () => {
    render(<ApplicantAvatarPicker value={null} onChange={vi.fn()} />);

    expect(screen.getByText('Optional')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload Photo/i })).toBeInTheDocument();
  });

  it('renders uploaded photo preview with Change Photo and Remove buttons', () => {
    render(
      <ApplicantAvatarPicker
        value="data:image/jpeg;base64,test-photo"
        onChange={vi.fn()}
        existingAvatarObjectKey="avatars/members/m1.jpg"
      />,
    );

    expect(screen.getByAltText('Applicant preview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Change Photo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove/i })).toBeInTheDocument();
  });
});
