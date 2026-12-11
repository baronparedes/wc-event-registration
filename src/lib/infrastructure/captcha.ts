const CAPTCHA_PROTECTED_FUNCTIONS = new Set<string>([
  'member-lookup',
  'submit-public-registration',
  'submit-registration-v2',
  'submit-form-submission',
  'submit-service-excuse',
]);

let activeCaptchaToken: string | null = null;
let activeResetHandler: (() => void) | null = null;

export function isCaptchaProtectedFunction(functionName: string): boolean {
  return CAPTCHA_PROTECTED_FUNCTIONS.has(functionName);
}

export function setActiveCaptchaToken(token: string | null): void {
  activeCaptchaToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function getActiveCaptchaToken(): string | null {
  return activeCaptchaToken;
}

export function clearActiveCaptchaToken(): void {
  activeCaptchaToken = null;
}

export function registerCaptchaResetHandler(handler: (() => void) | null): void {
  activeResetHandler = handler;
}

/**
 * Clears the spent single-use Turnstile token and asks the mounted widget to mint a fresh one
 * so subsequent steps in multi-step wizards (e.g. member-lookup -> submit-registration-v2) succeed.
 */
export function requestCaptchaReset(): void {
  activeCaptchaToken = null;
  activeResetHandler?.();
}
