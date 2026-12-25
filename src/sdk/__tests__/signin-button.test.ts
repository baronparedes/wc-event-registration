import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_SIGNIN_LABEL,
  WELCOME_HUB_SIGNIN_EVENT,
  WELCOME_HUB_SIGNIN_TAG,
  WelcomeHubSigninElement,
  registerWelcomeHubSignin,
  sanitizeHref,
} from '../signin-button';

describe('sanitizeHref', () => {
  it('allows relative paths and http(s) URLs', () => {
    expect(sanitizeHref('/login')).toBe('/login');
    expect(sanitizeHref('/auth/welcome-hub/start?next=/home')).toBe(
      '/auth/welcome-hub/start?next=/home',
    );
    expect(sanitizeHref('https://partner.example.com/login')).toBe(
      'https://partner.example.com/login',
    );
    expect(sanitizeHref('http://localhost:4318/login')).toBe('http://localhost:4318/login');
  });

  it('rejects dangerous schemes and protocol-relative URLs', () => {
    expect(sanitizeHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeHref('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeHref('//evil.example.com/phish')).toBeNull();
    expect(sanitizeHref('   ')).toBeNull();
    expect(sanitizeHref(null)).toBeNull();
  });
});

describe('<welcome-hub-signin> Web Component', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('registers the custom element idempotently', () => {
    registerWelcomeHubSignin();
    expect(customElements.get(WELCOME_HUB_SIGNIN_TAG)).toBe(WelcomeHubSigninElement);
  });

  it('renders default brand theme, medium size, label, and Welcome Hub SVG mark', () => {
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    document.body.appendChild(el);

    const control = el.shadowRoot?.querySelector('.wh-btn');
    expect(control?.tagName).toBe('BUTTON');
    expect(control?.getAttribute('data-theme')).toBe('brand');
    expect(control?.getAttribute('data-size')).toBe('md');
    expect(control?.querySelector('.wh-label')?.textContent).toBe(DEFAULT_SIGNIN_LABEL);
    expect(control?.querySelector('.wh-icon')).not.toBeNull();
  });

  it('renders an anchor element when given a safe href and adds rel for _blank', () => {
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    el.setAttribute('href', '/login');
    el.setAttribute('target', '_blank');
    document.body.appendChild(el);

    const anchor = el.shadowRoot?.querySelector('a.wh-btn') as HTMLAnchorElement | null;
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toBe('/login');
    expect(anchor?.getAttribute('target')).toBe('_blank');
    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('falls back to a button when href is unsafe', () => {
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    el.setAttribute('href', 'javascript:alert(1)');
    document.body.appendChild(el);

    expect(el.shadowRoot?.querySelector('a.wh-btn')).toBeNull();
    expect(el.shadowRoot?.querySelector('button.wh-btn')).not.toBeNull();
  });

  it('supports theme, size, custom label, and full-width attributes with safe fallbacks', () => {
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    el.setAttribute('theme', 'dark');
    el.setAttribute('size', 'lg');
    el.setAttribute('label', 'Continue with Welcome Hub');
    el.setAttribute('full-width', '');
    document.body.appendChild(el);

    const control = el.shadowRoot?.querySelector('.wh-btn');
    expect(control?.getAttribute('data-theme')).toBe('dark');
    expect(control?.getAttribute('data-size')).toBe('lg');
    expect(control?.querySelector('.wh-label')?.textContent).toBe('Continue with Welcome Hub');
    expect(el.fullWidth).toBe(true);

    el.setAttribute('theme', 'invalid-theme');
    el.setAttribute('size', 'xl');
    expect(el.shadowRoot?.querySelector('.wh-btn')?.getAttribute('data-theme')).toBe('brand');
    expect(el.shadowRoot?.querySelector('.wh-btn')?.getAttribute('data-size')).toBe('md');
  });

  it('dispatches welcome-hub-signin CustomEvent on click', () => {
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    el.setAttribute('href', '/auth/welcome-hub/start');
    document.body.appendChild(el);

    const listener = vi.fn((event: Event) => {
      event.preventDefault();
    });
    el.addEventListener(WELCOME_HUB_SIGNIN_EVENT, listener);

    const anchor = el.shadowRoot?.querySelector('a.wh-btn') as HTMLAnchorElement;
    anchor.click();

    expect(listener).toHaveBeenCalledTimes(1);
    const dispatched = listener.mock.calls[0][0] as CustomEvent<{ href: string | null }>;
    expect(dispatched.detail).toEqual({ href: '/auth/welcome-hub/start' });
  });

  it('renders spinner and blocks clicks when loading or disabled', () => {
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    el.setAttribute('href', '/login');
    el.setAttribute('loading', '');
    document.body.appendChild(el);

    const listener = vi.fn();
    el.addEventListener(WELCOME_HUB_SIGNIN_EVENT, listener);

    const loadingBtn = el.shadowRoot?.querySelector('button.wh-btn') as HTMLButtonElement;
    expect(loadingBtn).not.toBeNull();
    expect(loadingBtn.getAttribute('aria-busy')).toBe('true');
    expect(loadingBtn.getAttribute('aria-disabled')).toBe('true');
    expect(loadingBtn.querySelector('.wh-spinner')).not.toBeNull();
    loadingBtn.click();
    expect(listener).not.toHaveBeenCalled();

    el.removeAttribute('loading');
    el.setAttribute('disabled', '');
    const disabledBtn = el.shadowRoot?.querySelector('button.wh-btn') as HTMLButtonElement;
    expect(disabledBtn.getAttribute('aria-disabled')).toBe('true');
    expect(disabledBtn.querySelector('.wh-icon')).not.toBeNull();
    disabledBtn.click();
    expect(listener).not.toHaveBeenCalled();
  });

  it('defers shadow rendering until connected and skips re-render when attribute value is unchanged', () => {
    registerWelcomeHubSignin();
    const el = document.createElement(WELCOME_HUB_SIGNIN_TAG) as WelcomeHubSigninElement;
    el.setAttribute('theme', 'dark');
    el.setAttribute('label', 'Sign in');
    expect(el.shadowRoot?.querySelector('.wh-btn')).toBeNull();

    document.body.appendChild(el);
    const initialControl = el.shadowRoot?.querySelector('.wh-btn');
    expect(initialControl).not.toBeNull();

    el.setAttribute('label', 'Sign in');
    expect(el.shadowRoot?.querySelector('.wh-btn')).toBe(initialControl);
  });
});
