import brandLogoSvgRaw from '../assets/wc-hub-brand.svg?raw';

export const WELCOME_HUB_SIGNIN_TAG = 'welcome-hub-signin';
export const WELCOME_HUB_SIGNIN_EVENT = 'welcome-hub-signin';
export const DEFAULT_SIGNIN_LABEL = 'Sign in with Welcome Hub';

export type SignInButtonTheme = 'brand' | 'light' | 'dark' | 'auto';
export type SignInButtonSize = 'sm' | 'md' | 'lg';

const VALID_THEMES = new Set<SignInButtonTheme>(['brand', 'light', 'dark', 'auto']);
const VALID_SIZES = new Set<SignInButtonSize>(['sm', 'md', 'lg']);

function normalizeTheme(value: string | null): SignInButtonTheme {
  if (value && VALID_THEMES.has(value as SignInButtonTheme)) {
    return value as SignInButtonTheme;
  }
  return 'brand';
}

function normalizeSize(value: string | null): SignInButtonSize {
  if (value && VALID_SIZES.has(value as SignInButtonSize)) {
    return value as SignInButtonSize;
  }
  return 'md';
}

export function sanitizeHref(rawHref: string | null): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;

  // Allow relative paths (e.g. /login, /auth/welcome-hub/start) but block protocol-relative //evil.com
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return null;
  }

  return null;
}

const BRAND_MARK_SVG = brandLogoSvgRaw
  .replace(/<svg\b([^>]*)>/i, '<svg$1 aria-hidden="true" focusable="false" class="wh-icon">')
  .replace(/\s+(width|height)="[^"]*"/gi, '');

const SPINNER_SVG = `<svg class="wh-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
  <circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-opacity="0.28" stroke-width="2.75" />
  <path d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" />
</svg>`;

const SHADOW_STYLES = `
:host {
  display: inline-block;
  vertical-align: middle;
  font-family: 'Arimo', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  line-height: 1;
  box-sizing: border-box;
}

:host([full-width]) {
  display: block;
  width: 100%;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.wh-btn {
  --wh-bg: #1ca0b3;
  --wh-bg-hover: #178a9b;
  --wh-bg-active: #137584;
  --wh-color: #ffffff;
  --wh-border: #178a9b;
  --wh-icon-color: #ffffff;
  --wh-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
  --wh-ring: rgba(28, 160, 179, 0.45);

  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.625em;
  width: auto;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1px solid var(--wh-border);
  background: var(--wh-bg);
  color: var(--wh-color);
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.2;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  box-shadow: var(--wh-shadow);
  transition: background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease, transform 100ms ease, opacity 150ms ease;
}

:host([full-width]) .wh-btn {
  display: flex;
  width: 100%;
}

/* Themes */
.wh-btn[data-theme="light"] {
  --wh-bg: #ffffff;
  --wh-bg-hover: #f8fafc;
  --wh-bg-active: #f1f5f9;
  --wh-color: #0f172a;
  --wh-border: #d7e0eb;
  --wh-icon-color: #1ca0b3;
  --wh-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  --wh-ring: rgba(28, 160, 179, 0.35);
}

.wh-btn[data-theme="dark"] {
  --wh-bg: #131c2e;
  --wh-bg-hover: #1e293b;
  --wh-bg-active: #0f172a;
  --wh-color: #e2e8f0;
  --wh-border: #263348;
  --wh-icon-color: #22b8cf;
  --wh-shadow: 0 1px 2px rgba(2, 6, 23, 0.35);
  --wh-ring: rgba(34, 184, 207, 0.45);
}

.wh-btn[data-theme="auto"] {
  --wh-bg: #ffffff;
  --wh-bg-hover: #f8fafc;
  --wh-bg-active: #f1f5f9;
  --wh-color: #0f172a;
  --wh-border: #d7e0eb;
  --wh-icon-color: #1ca0b3;
  --wh-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  --wh-ring: rgba(28, 160, 179, 0.35);
}

@media (prefers-color-scheme: dark) {
  .wh-btn[data-theme="auto"] {
    --wh-bg: #131c2e;
    --wh-bg-hover: #1e293b;
    --wh-bg-active: #0f172a;
    --wh-color: #e2e8f0;
    --wh-border: #263348;
    --wh-icon-color: #22b8cf;
    --wh-shadow: 0 1px 2px rgba(2, 6, 23, 0.35);
    --wh-ring: rgba(34, 184, 207, 0.45);
  }
}

/* Sizes */
.wh-btn[data-size="sm"] {
  min-height: 36px;
  padding: 0 14px;
  font-size: 13.5px;
  border-radius: 8px;
}

.wh-btn[data-size="lg"] {
  min-height: 52px;
  padding: 0 22px;
  font-size: 16px;
  border-radius: 12px;
}

/* Interactive states */
.wh-btn:hover:not([aria-disabled="true"]) {
  background: var(--wh-bg-hover);
}

.wh-btn:active:not([aria-disabled="true"]) {
  background: var(--wh-bg-active);
  transform: translateY(0.5px);
}

.wh-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px var(--wh-ring), var(--wh-shadow);
}

.wh-btn[aria-disabled="true"] {
  opacity: 0.58;
  cursor: not-allowed;
  box-shadow: none;
}

.wh-btn[aria-busy="true"] {
  cursor: progress;
}

/* Brand mark & spinner */
.wh-icon-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--wh-icon-color);
}

.wh-icon {
  display: block;
  height: 22px;
  width: auto;
}

.wh-btn[data-size="sm"] .wh-icon {
  height: 18px;
}

.wh-btn[data-size="lg"] .wh-icon {
  height: 26px;
}

.wh-spinner {
  display: block;
  width: 18px;
  height: 18px;
  animation: wh-spin 700ms linear infinite;
}

.wh-btn[data-size="sm"] .wh-spinner {
  width: 15px;
  height: 15px;
}

.wh-btn[data-size="lg"] .wh-spinner {
  width: 20px;
  height: 20px;
}

.wh-label {
  display: inline-block;
}

@keyframes wh-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .wh-btn,
  .wh-spinner {
    transition: none;
    animation-duration: 1.5s;
  }
}
`;

export class WelcomeHubSigninElement extends HTMLElement {
  static readonly observedAttributes = [
    'href',
    'target',
    'theme',
    'size',
    'label',
    'full-width',
    'disabled',
    'loading',
  ];

  private readonly shadow: ShadowRoot;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    this.render();
  }

  attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue || !this.isConnected) {
      return;
    }
    this.render();
  }

  get href(): string | null {
    return this.getAttribute('href');
  }

  set href(value: string | null) {
    if (value === null) {
      this.removeAttribute('href');
    } else {
      this.setAttribute('href', value);
    }
  }

  get theme(): SignInButtonTheme {
    return normalizeTheme(this.getAttribute('theme'));
  }

  set theme(value: SignInButtonTheme) {
    this.setAttribute('theme', value);
  }

  get size(): SignInButtonSize {
    return normalizeSize(this.getAttribute('size'));
  }

  set size(value: SignInButtonSize) {
    this.setAttribute('size', value);
  }

  get label(): string {
    return this.getAttribute('label')?.trim() || DEFAULT_SIGNIN_LABEL;
  }

  set label(value: string) {
    this.setAttribute('label', value);
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  set disabled(value: boolean) {
    if (value) {
      this.setAttribute('disabled', '');
    } else {
      this.removeAttribute('disabled');
    }
  }

  get loading(): boolean {
    return this.hasAttribute('loading');
  }

  set loading(value: boolean) {
    if (value) {
      this.setAttribute('loading', '');
    } else {
      this.removeAttribute('loading');
    }
  }

  get fullWidth(): boolean {
    return this.hasAttribute('full-width');
  }

  set fullWidth(value: boolean) {
    if (value) {
      this.setAttribute('full-width', '');
    } else {
      this.removeAttribute('full-width');
    }
  }

  private render(): void {
    const safeHref = sanitizeHref(this.getAttribute('href'));
    const target = this.getAttribute('target')?.trim() || '';
    const theme = this.theme;
    const size = this.size;
    const label = this.label;
    const isDisabled = this.disabled;
    const isLoading = this.loading;
    const isInteractive = !isDisabled && !isLoading;

    this.shadow.innerHTML = '';

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_STYLES;
    this.shadow.appendChild(styleEl);

    const control: HTMLAnchorElement | HTMLButtonElement =
      safeHref && isInteractive ? document.createElement('a') : document.createElement('button');

    control.className = 'wh-btn';
    control.setAttribute('part', 'button');
    control.dataset.theme = theme;
    control.dataset.size = size;

    if (control instanceof HTMLAnchorElement && safeHref) {
      control.href = safeHref;
      if (target) {
        control.target = target;
        if (target === '_blank') {
          control.rel = 'noopener noreferrer';
        }
      }
    } else if (control instanceof HTMLButtonElement) {
      control.type = 'button';
      control.disabled = !isInteractive;
    }

    if (!isInteractive) {
      control.setAttribute('aria-disabled', 'true');
    }
    if (isLoading) {
      control.setAttribute('aria-busy', 'true');
    }

    const iconWrap = document.createElement('span');
    iconWrap.className = 'wh-icon-wrap';
    iconWrap.setAttribute('part', 'icon');
    iconWrap.innerHTML = isLoading ? SPINNER_SVG : BRAND_MARK_SVG;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'wh-label';
    labelSpan.setAttribute('part', 'label');
    labelSpan.textContent = label;

    control.appendChild(iconWrap);
    control.appendChild(labelSpan);

    control.addEventListener('click', (event) => {
      if (!isInteractive) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }

      const customEvent = new CustomEvent(WELCOME_HUB_SIGNIN_EVENT, {
        bubbles: true,
        composed: true,
        cancelable: true,
        detail: { href: safeHref },
      });

      const shouldContinue = this.dispatchEvent(customEvent);
      if (!shouldContinue) {
        event.preventDefault();
      }
    });

    this.shadow.appendChild(control);
  }
}

export function registerWelcomeHubSignin(): void {
  if (typeof customElements !== 'undefined' && !customElements.get(WELCOME_HUB_SIGNIN_TAG)) {
    customElements.define(WELCOME_HUB_SIGNIN_TAG, WelcomeHubSigninElement);
  }
}

registerWelcomeHubSignin();
