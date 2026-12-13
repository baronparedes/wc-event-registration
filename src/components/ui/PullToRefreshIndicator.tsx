import { RefreshCw } from 'lucide-react';

export interface PullToRefreshIndicatorProps {
  /** Current damped pull distance in pixels */
  pullDistance: number;
  /** Normalized pull progress from 0 to 1 */
  progress: number;
  /** True while the user is actively pulling */
  isPulling: boolean;
  /** True when pull distance has reached the release threshold */
  isThresholdReached: boolean;
  /** True while the refresh callback is running */
  isRefreshing: boolean;
  /** Whether the AppShell header is in minimized pill mode */
  isMinimizedShell?: boolean;
}

const RESTING_REFRESH_OFFSET_PX = 20;

export function PullToRefreshIndicator({
  pullDistance,
  progress,
  isPulling,
  isThresholdReached,
  isRefreshing,
  isMinimizedShell = false,
}: PullToRefreshIndicatorProps) {
  const isVisible = isRefreshing || pullDistance > 0;
  if (!isVisible) {
    return null;
  }

  const topOffset = isMinimizedShell
    ? 'calc(env(safe-area-inset-top, 0px) + 3.25rem)'
    : 'calc(env(safe-area-inset-top, 0px) + 5.25rem)';
  const translateY = isRefreshing ? RESTING_REFRESH_OFFSET_PX : Math.max(0, pullDistance - 20);
  const scale = isRefreshing ? 1 : 0.75 + progress * 0.25;
  const opacity = isRefreshing ? 1 : Math.min(1, progress * 1.25);
  const rotationDeg = Math.round(progress * 270);

  let iconToneClass = 'text-muted';
  if (isRefreshing) {
    iconToneClass = 'animate-spin text-primary motion-reduce:animate-none';
  } else if (isThresholdReached) {
    iconToneClass = 'text-primary';
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={isRefreshing ? 'Refreshing content' : undefined}
      data-testid="pull-to-refresh-indicator"
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center print:hidden"
      style={{
        top: topOffset,
        transform: `translate3d(0, ${translateY}px, 0)`,
        opacity,
        transition: isPulling
          ? 'none'
          : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out',
      }}
    >
      <div
        className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface shadow-md"
        style={{
          transform: `scale(${scale})`,
          transition: isPulling ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <RefreshCw
          aria-hidden="true"
          className={`h-5 w-5 transition-colors duration-150 ${iconToneClass}`}
          style={isRefreshing ? undefined : { transform: `rotate(${rotationDeg}deg)` }}
        />
      </div>
      {isRefreshing && <span className="sr-only">Refreshing...</span>}
    </div>
  );
}
