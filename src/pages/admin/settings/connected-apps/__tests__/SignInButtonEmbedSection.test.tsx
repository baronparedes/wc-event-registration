import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SignInButtonEmbedSection } from '../components/SignInButtonEmbedSection';

describe('SignInButtonEmbedSection', () => {
  it('renders live preview, updates snippet for theme/size, and copies to clipboard', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { container } = render(<SignInButtonEmbedSection />);

    expect(screen.getByText(/Embed “Sign in with Welcome Hub” Button/i)).toBeInTheDocument();
    const preview = container.querySelector('welcome-hub-signin');
    expect(preview).not.toBeNull();
    expect(preview?.getAttribute('theme')).toBe('brand');
    expect(preview?.getAttribute('size')).toBe('md');

    const codeBlock = container.querySelector('pre code');
    expect(codeBlock?.textContent).toContain('/sdk/v1/signin-button.js');
    expect(codeBlock?.textContent).toContain('href="/auth/welcome-hub/start"');
    expect(codeBlock?.textContent).not.toContain('theme=');
    expect(codeBlock?.textContent).not.toContain('size=');

    await user.click(screen.getByRole('button', { name: /copy snippet/i }));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('/sdk/v1/signin-button.js');
    expect(screen.getByRole('button', { name: /copied/i })).toBeInTheDocument();
  });
});
