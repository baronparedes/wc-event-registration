import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePullToRefresh } from '../usePullToRefresh';

interface TouchPoint {
  clientX: number;
  clientY: number;
}

function dispatchTouchEvent(
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  touches: TouchPoint[],
  target: EventTarget = window,
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', {
    configurable: true,
    value: touches,
  });
  Object.defineProperty(event, 'target', {
    configurable: true,
    value: target,
  });
  window.dispatchEvent(event);
  return event;
}

function setWindowScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value,
  });
}

describe('usePullToRefresh', () => {
  beforeEach(() => {
    setWindowScrollY(0);
    document.body.style.overflow = '';
    document.documentElement.style.overscrollBehaviorY = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.style.overflow = '';
    document.documentElement.style.overscrollBehaviorY = '';
  });

  it('does not attach listeners or modify overscrollBehaviorY when disabled', () => {
    const addListenerSpy = vi.spyOn(window, 'addEventListener');
    const onRefresh = vi.fn();

    const { result } = renderHook(() =>
      usePullToRefresh({
        enabled: false,
        onRefresh,
      }),
    );

    expect(addListenerSpy).not.toHaveBeenCalledWith(
      'touchstart',
      expect.any(Function),
      expect.anything(),
    );
    expect(document.documentElement.style.overscrollBehaviorY).toBe('');
    expect(result.current.pullDistance).toBe(0);
    expect(result.current.isPulling).toBe(false);
    expect(result.current.isRefreshing).toBe(false);
  });

  it('sets overscrollBehaviorY to contain when enabled and restores it on unmount', () => {
    document.documentElement.style.overscrollBehaviorY = 'auto';
    const onRefresh = vi.fn();

    const { unmount } = renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
      }),
    );

    expect(document.documentElement.style.overscrollBehaviorY).toBe('contain');

    unmount();
    expect(document.documentElement.style.overscrollBehaviorY).toBe('auto');
  });

  it('triggers onRefresh when pulled past threshold and resets after completion', async () => {
    vi.useFakeTimers();
    let resolveRefresh: () => void = () => {};
    const onRefresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const { result } = renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
        threshold: 60,
        maxPullDistance: 100,
        resistance: 0.5,
        minRefreshDurationMs: 300,
      }),
    );

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 240 }]);
    });

    expect(result.current.isPulling).toBe(true);
    expect(result.current.pullDistance).toBe(70);
    expect(result.current.isThresholdReached).toBe(true);
    expect(result.current.progress).toBe(1);

    act(() => {
      dispatchTouchEvent('touchend', []);
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(result.current.isPulling).toBe(false);
    expect(result.current.isRefreshing).toBe(true);
    expect(result.current.pullDistance).toBe(60);

    await act(async () => {
      resolveRefresh();
      await Promise.resolve();
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(result.current.isRefreshing).toBe(false);
    expect(result.current.pullDistance).toBe(0);
  });

  it('cancels and does not trigger onRefresh when released below threshold', () => {
    const onRefresh = vi.fn();

    const { result } = renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
        threshold: 64,
        resistance: 0.5,
      }),
    );

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 180 }]);
    });

    expect(result.current.pullDistance).toBe(40);
    expect(result.current.isThresholdReached).toBe(false);

    act(() => {
      dispatchTouchEvent('touchend', []);
    });

    expect(onRefresh).not.toHaveBeenCalled();
    expect(result.current.pullDistance).toBe(0);
    expect(result.current.isPulling).toBe(false);
  });

  it('ignores pulls when the page is scrolled down', () => {
    setWindowScrollY(120);
    const onRefresh = vi.fn();

    const { result } = renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
      }),
    );

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 260 }]);
      dispatchTouchEvent('touchend', []);
    });

    expect(result.current.pullDistance).toBe(0);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('ignores predominantly horizontal swipes', () => {
    const onRefresh = vi.fn();

    const { result } = renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
      }),
    );

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 220, clientY: 130 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 220, clientY: 300 }]);
      dispatchTouchEvent('touchend', []);
    });

    expect(result.current.pullDistance).toBe(0);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('ignores pulls when body scroll is locked or touch starts inside a dialog', () => {
    const onRefresh = vi.fn();

    const { result } = renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
      }),
    );

    document.body.style.overflow = 'hidden';
    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 260 }]);
      dispatchTouchEvent('touchend', []);
    });
    expect(onRefresh).not.toHaveBeenCalled();

    document.body.style.overflow = '';
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const inner = document.createElement('div');
    dialog.appendChild(inner);
    document.body.appendChild(dialog);

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }], inner);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 260 }], inner);
      dispatchTouchEvent('touchend', [], inner);
    });

    document.body.removeChild(dialog);
    expect(result.current.pullDistance).toBe(0);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('ignores pulls inside a scrolled nested container', () => {
    const onRefresh = vi.fn();

    renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
      }),
    );

    const scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'scrollTop', { value: 40, configurable: true });
    Object.defineProperty(scroller, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 200, configurable: true });

    const child = document.createElement('div');
    scroller.appendChild(child);
    document.body.appendChild(scroller);

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }], child);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 260 }], child);
      dispatchTouchEvent('touchend', [], child);
    });

    document.body.removeChild(scroller);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('does not trigger overlapping refreshes while already refreshing', () => {
    const onRefresh = vi.fn(() => new Promise<void>(() => {}));

    renderHook(() =>
      usePullToRefresh({
        enabled: true,
        onRefresh,
        threshold: 50,
        resistance: 0.5,
      }),
    );

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 240 }]);
      dispatchTouchEvent('touchend', []);
    });

    act(() => {
      dispatchTouchEvent('touchstart', [{ clientX: 100, clientY: 100 }]);
      dispatchTouchEvent('touchmove', [{ clientX: 100, clientY: 240 }]);
      dispatchTouchEvent('touchend', []);
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
