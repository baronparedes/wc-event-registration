import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearActiveCaptchaToken,
  getActiveCaptchaToken,
  requestCaptchaReset,
} from '@/lib/infrastructure';

import { TurnstileWidget } from '../TurnstileWidget';

vi.mock('@/hooks/utils/useTheme', () => ({
  useTheme: () => ({
    theme: 'light',
    resolvedTheme: 'light',
    setTheme: vi.fn(),
  }),
}));

describe('TurnstileWidget', () => {
  beforeEach(() => {
    clearActiveCaptchaToken();
    delete window.turnstile;
  });

  afterEach(() => {
    clearActiveCaptchaToken();
    delete window.turnstile;
    document.getElementById('cf-turnstile-script')?.remove();
  });

  it('renders nothing when siteKey is not configured or enabled is false', () => {
    const { container: c1 } = render(<TurnstileWidget siteKey="" />);
    expect(c1.firstChild).toBeNull();

    const { container: c2 } = render(<TurnstileWidget siteKey="test-site-key" enabled={false} />);
    expect(c2.firstChild).toBeNull();
  });

  it('renders widget, syncs active token on callback, and cleans up on expire/unmount', async () => {
    const removeMock = vi.fn();
    const resetMock = vi.fn();
    const renderMock = vi.fn(() => 'widget-1');
    window.turnstile = {
      render: renderMock,
      reset: resetMock,
      remove: removeMock,
    };

    const onToken = vi.fn();
    const onExpire = vi.fn();
    const onError = vi.fn();

    const { unmount } = render(
      <TurnstileWidget
        siteKey="site-key-123"
        onToken={onToken}
        onExpire={onExpire}
        onError={onError}
      />,
    );

    expect(screen.getByTestId('turnstile-widget')).toBeInTheDocument();

    await waitFor(() => {
      expect(renderMock).toHaveBeenCalledTimes(1);
    });

    const firstCall = renderMock.mock.calls[0] as unknown as [
      HTMLElement,
      {
        sitekey: string;
        theme?: string;
        callback?: (token: string) => void;
        'expired-callback'?: () => void;
        'error-callback'?: () => void;
      },
    ];
    const capturedOptions = firstCall[1];

    expect(capturedOptions.sitekey).toBe('site-key-123');
    expect(capturedOptions.theme).toBe('light');

    capturedOptions.callback?.('verified-token-abc');
    expect(getActiveCaptchaToken()).toBe('verified-token-abc');
    expect(onToken).toHaveBeenCalledWith('verified-token-abc');

    requestCaptchaReset();
    expect(getActiveCaptchaToken()).toBeNull();
    expect(resetMock).toHaveBeenCalledWith('widget-1');

    capturedOptions['expired-callback']?.();
    expect(getActiveCaptchaToken()).toBeNull();
    expect(onExpire).toHaveBeenCalledTimes(1);

    capturedOptions['error-callback']?.();
    expect(getActiveCaptchaToken()).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);

    unmount();
    expect(removeMock).toHaveBeenCalledWith('widget-1');
    expect(getActiveCaptchaToken()).toBeNull();
  });
});
