import { useEffect, useRef, useState } from 'react';

export interface UsePullToRefreshOptions {
  /** Whether the pull-to-refresh gesture is enabled */
  enabled: boolean;
  /** Async or sync callback triggered when the user releases past the threshold */
  onRefresh: () => Promise<unknown> | void;
  /** Visual pull distance in pixels required to trigger a refresh (default: 64) */
  threshold?: number;
  /** Maximum damped visual pull distance in pixels (default: 96) */
  maxPullDistance?: number;
  /** Damping multiplier applied to raw vertical touch delta (default: 0.5) */
  resistance?: number;
  /** Minimum spinner visibility duration in milliseconds once triggered (default: 350) */
  minRefreshDurationMs?: number;
}

export interface UsePullToRefreshResult {
  /** Current damped pull distance in pixels */
  pullDistance: number;
  /** Normalized pull progress from 0 to 1 relative to threshold */
  progress: number;
  /** True while the user is actively dragging downward from the top */
  isPulling: boolean;
  /** True when pullDistance has reached or exceeded threshold */
  isThresholdReached: boolean;
  /** True while onRefresh is executing */
  isRefreshing: boolean;
}

const DEFAULT_THRESHOLD_PX = 64;
const DEFAULT_MAX_PULL_DISTANCE_PX = 96;
const DEFAULT_RESISTANCE = 0.5;
const DEFAULT_MIN_REFRESH_DURATION_MS = 350;

const BLOCKED_CONTAINER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-pull-to-refresh-ignore="true"]';
const BLOCKED_INPUT_SELECTOR = 'textarea, select, input[type="range"]';

function isVerticallyScrollableAndScrolled(element: Element): boolean {
  if (element.scrollTop <= 0) {
    return false;
  }

  const style = window.getComputedStyle(element);
  const overflowY = style.overflowY;
  const isScrollable = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';

  return isScrollable && element.scrollHeight > element.clientHeight;
}

function shouldIgnorePullTarget(target: EventTarget | null): boolean {
  if (typeof document === 'undefined') {
    return true;
  }

  if (document.body.style.overflow === 'hidden') {
    return true;
  }

  if (!(target instanceof Element)) {
    return false;
  }

  if (target.closest(BLOCKED_CONTAINER_SELECTOR) || target.closest(BLOCKED_INPUT_SELECTOR)) {
    return true;
  }

  let current: Element | null = target;
  while (current && current !== document.body && current !== document.documentElement) {
    if (isVerticallyScrollableAndScrolled(current)) {
      return true;
    }
    current = current.parentElement;
  }

  return false;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function usePullToRefresh({
  enabled,
  onRefresh,
  threshold = DEFAULT_THRESHOLD_PX,
  maxPullDistance = DEFAULT_MAX_PULL_DISTANCE_PX,
  resistance = DEFAULT_RESISTANCE,
  minRefreshDurationMs = DEFAULT_MIN_REFRESH_DURATION_MS,
}: UsePullToRefreshOptions): UsePullToRefreshResult {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onRefreshRef = useRef(onRefresh);
  const isRefreshingRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const htmlElement = document.documentElement;
    const previousOverscrollBehaviorY = htmlElement.style.overscrollBehaviorY;
    htmlElement.style.overscrollBehaviorY = 'contain';

    let tracking = false;
    let activePull = false;
    let startX = 0;
    let startY = 0;
    let currentPullDistance = 0;

    const resetPullState = () => {
      tracking = false;
      activePull = false;
      currentPullDistance = 0;
      setPullDistance(0);
      setIsPulling(false);
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (isRefreshingRef.current) {
        return;
      }

      if (event.touches.length !== 1) {
        resetPullState();
        return;
      }

      if (window.scrollY > 0) {
        return;
      }

      if (shouldIgnorePullTarget(event.target)) {
        return;
      }

      const touch = event.touches[0];
      tracking = true;
      activePull = false;
      startX = touch.clientX;
      startY = touch.clientY;
      currentPullDistance = 0;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!tracking || isRefreshingRef.current) {
        return;
      }

      if (event.touches.length !== 1) {
        resetPullState();
        return;
      }

      const touch = event.touches[0];
      const deltaX = touch.clientX - startX;
      const deltaY = touch.clientY - startY;

      if (!activePull) {
        if (window.scrollY > 0) {
          tracking = false;
          return;
        }

        if (deltaY <= 0) {
          tracking = false;
          return;
        }

        if (Math.abs(deltaX) > Math.abs(deltaY)) {
          tracking = false;
          return;
        }

        activePull = true;
        setIsPulling(true);
      }

      if (deltaY <= 0) {
        currentPullDistance = 0;
        setPullDistance(0);
        return;
      }

      if (event.cancelable) {
        event.preventDefault();
      }

      const damped = Math.min(maxPullDistance, deltaY * resistance);
      currentPullDistance = damped;
      setPullDistance(damped);
    };

    const handleTouchEnd = () => {
      if (!tracking) {
        return;
      }

      const finalDistance = currentPullDistance;
      const wasActivePull = activePull;
      tracking = false;
      activePull = false;
      currentPullDistance = 0;
      setIsPulling(false);

      if (!wasActivePull || finalDistance < threshold || isRefreshingRef.current) {
        setPullDistance(0);
        return;
      }

      isRefreshingRef.current = true;
      setIsRefreshing(true);
      setPullDistance(threshold);

      const startedAt = Date.now();
      void (async () => {
        try {
          await onRefreshRef.current();
        } catch {
          // Swallow errors here; individual React Query hooks handle their own error states.
        } finally {
          const elapsed = Date.now() - startedAt;
          const remaining = minRefreshDurationMs - elapsed;
          if (remaining > 0) {
            await waitMs(remaining);
          }

          isRefreshingRef.current = false;
          if (isMountedRef.current) {
            setIsRefreshing(false);
            setPullDistance(0);
          }
        }
      })();
    };

    const handleTouchCancel = () => {
      if (!tracking) {
        return;
      }
      resetPullState();
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      htmlElement.style.overscrollBehaviorY = previousOverscrollBehaviorY;
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
      setPullDistance(0);
      setIsPulling(false);
    };
  }, [enabled, maxPullDistance, minRefreshDurationMs, resistance, threshold]);

  const progress = threshold > 0 ? Math.min(1, pullDistance / threshold) : 0;
  const isThresholdReached = pullDistance >= threshold;

  return {
    pullDistance,
    progress,
    isPulling,
    isThresholdReached,
    isRefreshing,
  };
}
