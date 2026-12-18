import crypto from 'node:crypto';

const MAX_TIMESTAMP_SKEW_SECONDS = 300; // 5-minute replay window

/**
 * Verify a Welcome Hub `access.revoked` webhook signature.
 *
 * Header format:
 *   x-welcome-hub-signature: t=<unix-seconds>,v1=<hex-hmac-sha256>
 *
 * Signed payload: `${t}.${rawBody}` using your app's webhook secret.
 * Always verify against the raw request body BEFORE JSON parsing.
 */
export function verifyWebhookSignature(signatureHeader, rawBody, secret) {
  if (!signatureHeader || !secret) {
    return { valid: false, reason: 'missing_signature_or_secret' };
  }

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((pair) => {
      const [key, value] = pair.split('=');
      return [key?.trim(), value?.trim()];
    }),
  );

  const timestamp = Number(parts.t);
  const signature = parts.v1 ?? '';
  if (!Number.isFinite(timestamp) || !signature) {
    return { valid: false, reason: 'malformed_header' };
  }

  const skewSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (skewSeconds > MAX_TIMESTAMP_SKEW_SECONDS) {
    return { valid: false, reason: `timestamp_skew_${skewSeconds}s` };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(signature, 'hex');
  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return { valid: false, reason: 'hmac_mismatch' };
  }

  return { valid: true, reason: null };
}
