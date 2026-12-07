/**
 * Send a batch of attendance records to the Supabase Edge Function.
 */
export async function sendAttendanceBatch({
  endpoint,
  syncKey,
  targetDate,
  layoutId,
  records,
  timeoutMs = 15000,
}) {
  if (!syncKey) {
    throw new Error('Missing SYNC_API_KEY. Configure SYNC_API_KEY in .env or pass --key');
  }

  const payload = {
    date: targetDate,
    layout_id: layoutId,
    records,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sync-key': syncKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const bodyText = await res.text();
    let json;
    try {
      json = JSON.parse(bodyText);
    } catch {
      json = null;
    }

    if (!res.ok) {
      const errorMessage =
        json?.error || json?.message || `HTTP ${res.status}: ${res.statusText || bodyText}`;
      return {
        success: false,
        status: res.status,
        isNetworkError: false,
        error: errorMessage,
      };
    }

    return {
      success: true,
      status: res.status,
      isNetworkError: false,
      data: json,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return {
        success: false,
        status: 408,
        isNetworkError: true,
        error: `Request timed out after ${timeoutMs}ms`,
      };
    }

    const causeCode = err?.cause?.code;
    const causeMessage = err?.cause?.message;
    const baseMessage = err?.message || 'Network request failed';
    let detailedError = baseMessage;
    if (causeCode && causeMessage && !baseMessage.includes(causeCode)) {
      detailedError = `${baseMessage} (${causeCode}: ${causeMessage})`;
    } else if (causeCode && !baseMessage.includes(causeCode)) {
      detailedError = `${baseMessage} (${causeCode})`;
    } else if (causeMessage && !baseMessage.includes(causeMessage)) {
      detailedError = `${baseMessage} (${causeMessage})`;
    }

    return {
      success: false,
      status: 0,
      isNetworkError: true,
      error: detailedError,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
