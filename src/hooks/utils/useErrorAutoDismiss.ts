import { useEffect, useState } from 'react';

import { TIMING } from '@/config/constants';

type CountdownState = {
  activeMessage: string | null;
  remaining: number;
  faded: boolean;
};

/**
 * Hook for managing error alert auto-dismiss behavior with countdown.
 * Resets fade state when a new message arrives and provides countdown timer.
 *
 * @param message - The error message to display (null hides the alert)
 * @param suppress - Whether to suppress the alert display
 * @param onDismiss - Callback when auto-dismiss completes
 * @returns Object with shouldFade and errorCountdown state
 */
export function useErrorAutoDismiss(
  message: string | null,
  suppress: boolean = false,
  onDismiss?: () => void,
) {
  const activeMessage = message && !suppress ? message : null;
  const initialSeconds = TIMING.errorClearDelayMs / 1000;

  const [countdownState, setCountdownState] = useState<CountdownState>({
    activeMessage: null,
    remaining: 0,
    faded: false,
  });

  const isCurrentMessage = activeMessage !== null && countdownState.activeMessage === activeMessage;
  const shouldFade = isCurrentMessage ? countdownState.faded : false;
  let errorCountdown = 0;
  if (activeMessage !== null) {
    errorCountdown = isCurrentMessage ? countdownState.remaining : initialSeconds;
  }

  // Countdown timer with auto-dismiss
  useEffect(() => {
    if (!activeMessage) {
      return;
    }

    let remaining = initialSeconds;

    const interval = setInterval(() => {
      remaining -= 1;
      const didFinish = remaining <= 0;
      const nextRemaining = didFinish ? 0 : remaining;

      setCountdownState({
        activeMessage,
        remaining: nextRemaining,
        faded: didFinish,
      });

      if (didFinish) {
        clearInterval(interval);
        onDismiss?.();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeMessage, initialSeconds, onDismiss]);

  return { shouldFade, errorCountdown };
}
