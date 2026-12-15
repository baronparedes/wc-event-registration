import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConnectedAppIcon } from '../ConnectedAppIcon';

describe('ConnectedAppIcon', () => {
  it('renders image for valid https URL and falls back to icon on load error', () => {
    render(<ConnectedAppIcon iconUrl="https://app.example.com/logo.png" name="Portal" size="lg" />);
    const img = screen.getByAltText('Portal logo');
    expect(img).toHaveAttribute('src', 'https://app.example.com/logo.png');

    fireEvent.error(img);
    expect(screen.queryByAltText('Portal logo')).not.toBeInTheDocument();
  });

  it('renders fallback icon when URL is missing or non-http', () => {
    const { rerender } = render(<ConnectedAppIcon iconUrl={null} name="Portal" size="sm" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    rerender(<ConnectedAppIcon iconUrl="javascript:alert(1)" name="Portal" size="md" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
