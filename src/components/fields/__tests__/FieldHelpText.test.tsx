import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FieldHelpText } from '@/components/fields';

describe('FieldHelpText', () => {
  it('renders nothing for empty or whitespace-only content', () => {
    const { container, rerender } = render(<FieldHelpText content={null} />);
    expect(container.firstChild).toBeNull();

    rerender(<FieldHelpText content="   " />);
    expect(container.firstChild).toBeNull();
  });

  it('renders numbered lists, bullet lists, bold text, and headings', () => {
    render(
      <FieldHelpText
        content={
          '### Agreement\n\nPlease read **carefully**:\n\n1. Item one\n2. Item two\n\n- Bullet A\n- Bullet B'
        }
      />,
    );

    expect(screen.getByText('Agreement')).toBeInTheDocument();
    expect(screen.getByText('carefully').tagName).toBe('STRONG');
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('Item one');
    expect(items[3]).toHaveTextContent('Bullet B');
  });

  it('sets target=_blank and rel=noopener noreferrer only for external links', () => {
    render(
      <FieldHelpText content="See [External](https://example.com) and [Privacy](/privacy)." />,
    );

    const externalLink = screen.getByRole('link', { name: 'External' });
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const internalLink = screen.getByRole('link', { name: 'Privacy' });
    expect(internalLink).not.toHaveAttribute('target');
    expect(internalLink).not.toHaveAttribute('rel');
  });
});
