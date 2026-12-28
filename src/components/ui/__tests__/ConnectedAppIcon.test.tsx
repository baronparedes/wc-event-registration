import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConnectedAppIcon } from '../ConnectedAppIcon';

describe('ConnectedAppIcon', () => {
  it('renders full-bleed image without outer border or padding and falls back to bordered icon on load error', () => {
    const { container } = render(
      <ConnectedAppIcon iconUrl="https://app.example.com/logo.png" name="Portal" size="lg" />,
    );
    const wrapper = container.firstElementChild;
    const img = screen.getByAltText('Portal logo');
    expect(img).toHaveAttribute('src', 'https://app.example.com/logo.png');
    expect(img).toHaveClass('object-cover');
    expect(img).not.toHaveClass('p-1');
    expect(wrapper).not.toHaveClass('border', 'border-border', 'bg-surface-subtle');

    fireEvent.error(img);
    expect(screen.queryByAltText('Portal logo')).not.toBeInTheDocument();
    expect(wrapper).toHaveClass('border', 'border-border', 'bg-surface-subtle');
  });

  it('renders bordered fallback icon when URL is missing or non-http', () => {
    const { container, rerender } = render(
      <ConnectedAppIcon iconUrl={null} name="Portal" size="sm" />,
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass('border', 'border-border', 'bg-surface-subtle');

    rerender(<ConnectedAppIcon iconUrl="javascript:alert(1)" name="Portal" size="md" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass('border', 'border-border', 'bg-surface-subtle');
  });

  it('supports xs size matching drawer menu icons', () => {
    const { container } = render(
      <ConnectedAppIcon iconUrl="https://app.example.com/logo.png" name="Portal" size="xs" />,
    );
    expect(container.firstElementChild).toHaveClass('h-5', 'w-5');
  });

  it('supports xs size matching drawer menu icons', () => {
    const { container } = render(
      <ConnectedAppIcon iconUrl="https://app.example.com/logo.png" name="Portal" size="xs" />,
    );
    expect(container.firstElementChild).toHaveClass('h-5', 'w-5');
  });
});
