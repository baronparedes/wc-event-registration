let activeCaptchaToken: string | null = null;

export function setActiveCaptchaToken(token: string | null): void {
  activeCaptchaToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function getActiveCaptchaToken(): string | null {
  return activeCaptchaToken;
}

export function clearActiveCaptchaToken(): void {
  activeCaptchaToken = null;
}
