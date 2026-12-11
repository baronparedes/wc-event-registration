import { useEffect, useRef } from 'react';

import { env } from '@/config/env';
import { useTheme } from '@/hooks/utils/useTheme';
import {
  clearActiveCaptchaToken,
  registerCaptchaResetHandler,
  setActiveCaptchaToken,
} from '@/lib/infrastructure';

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'light' | 'dark' | 'auto';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetProps {
  /** Override site key (defaults to VITE_TURNSTILE_SITE_KEY). */
  siteKey?: string;
  /** Set false to bypass rendering (e.g. for authenticated sessions). */
  enabled?: boolean;
  className?: string;
  onToken?: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
}

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.resolve();
  }

  if (window.turnstile) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const existing = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Turnstile script failed')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = 'true';
        resolve();
      },
      { once: true },
    );
    script.addEventListener('error', () => reject(new Error('Turnstile script failed')), {
      once: true,
    });
    document.head.appendChild(script);
  });
}

/**
 * Renders a Cloudflare Turnstile managed widget for public forms and syncs the verified token
 * into the Edge Function caller header store (`X-Captcha-Token`). Renders nothing when
 * `VITE_TURNSTILE_SITE_KEY` is unset or when `enabled` is false (e.g. authenticated users).
 */
export function TurnstileWidget({
  siteKey,
  enabled = true,
  className,
  onToken,
  onExpire,
  onError,
}: TurnstileWidgetProps) {
  const effectiveSiteKey = siteKey ?? env.turnstileSiteKey;
  const shouldRender = Boolean(enabled && effectiveSiteKey);
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({ onToken, onExpire, onError });

  useEffect(() => {
    callbacksRef.current = { onToken, onExpire, onError };
  }, [onError, onExpire, onToken]);

  useEffect(() => {
    if (!shouldRender || !effectiveSiteKey) {
      clearActiveCaptchaToken();
      return;
    }

    let cancelled = false;
    let widgetId: string | null = null;

    void loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) {
          return;
        }

        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: effectiveSiteKey,
          theme: resolvedTheme === 'dark' ? 'dark' : 'light',
          callback: (token: string) => {
            setActiveCaptchaToken(token);
            callbacksRef.current.onToken?.(token);
          },
          'expired-callback': () => {
            clearActiveCaptchaToken();
            callbacksRef.current.onExpire?.();
          },
          'error-callback': () => {
            clearActiveCaptchaToken();
            callbacksRef.current.onError?.();
          },
        });

        registerCaptchaResetHandler(() => {
          clearActiveCaptchaToken();
          if (widgetId && window.turnstile) {
            window.turnstile.reset(widgetId);
          }
        });
      })
      .catch(() => {
        if (!cancelled) {
          clearActiveCaptchaToken();
          callbacksRef.current.onError?.();
        }
      });

    return () => {
      cancelled = true;
      registerCaptchaResetHandler(null);
      clearActiveCaptchaToken();
      if (widgetId && window.turnstile) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [effectiveSiteKey, resolvedTheme, shouldRender]);

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      data-testid="turnstile-widget"
      className={className ?? 'flex justify-center py-1'}
    />
  );
}
