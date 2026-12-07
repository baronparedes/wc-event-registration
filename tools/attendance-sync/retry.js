/**
 * Exponential backoff and notification deduplication controller
 * for continuous watch-mode sync retries.
 */
export function createRetryController({ baseDelayMs = 5000, maxDelayMs = 60000 } = {}) {
  let consecutiveFailures = 0;
  let nextRetryAt = 0;
  let lastError = null;
  let isOffline = false;
  let hasNotifiedFailure = false;

  return {
    /**
     * Record a failed sync attempt and schedule the next retry with exponential backoff.
     * Delay progression (default): 5s -> 10s -> 20s -> 40s -> 60s (capped).
     */
    recordFailure({ error, isNetworkError = false, now = Date.now() } = {}) {
      consecutiveFailures += 1;
      const delayMs = Math.min(maxDelayMs, baseDelayMs * 2 ** (consecutiveFailures - 1));
      nextRetryAt = now + delayMs;
      lastError = error || 'Sync failed';
      isOffline = Boolean(isNetworkError);

      const shouldNotify = !hasNotifiedFailure;
      hasNotifiedFailure = true;

      return {
        consecutiveFailures,
        delayMs,
        nextRetryAt,
        isOffline,
        shouldNotify,
      };
    },

    /**
     * Record a successful sync attempt and reset all backoff state.
     * Returns `{ recovered: true, previousFailures }` if transitioning from a failed state.
     */
    recordSuccess() {
      const previousFailures = consecutiveFailures;
      const recovered = previousFailures > 0;

      consecutiveFailures = 0;
      nextRetryAt = 0;
      lastError = null;
      isOffline = false;
      hasNotifiedFailure = false;

      return {
        recovered,
        previousFailures,
      };
    },

    /**
     * Whether a failed sync is currently due for an automatic retry.
     */
    shouldRetryNow(now = Date.now()) {
      return consecutiveFailures > 0 && now >= nextRetryAt;
    },

    /**
     * Allow an immediate retry (e.g., when user clicks "Sync Now").
     */
    resetSchedule() {
      nextRetryAt = 0;
    },

    /**
     * Snapshot of current retry state for diagnostics/testing.
     */
    getState() {
      return {
        consecutiveFailures,
        nextRetryAt,
        lastError,
        isOffline,
        hasNotifiedFailure,
        isFailing: consecutiveFailures > 0,
      };
    },
  };
}
