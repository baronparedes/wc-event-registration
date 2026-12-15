import type { DetailedHTMLProps, HTMLAttributes } from 'react';

import type { SignInButtonSize, SignInButtonTheme } from './signin-button';

export interface WelcomeHubSigninJSXAttributes extends DetailedHTMLProps<
  HTMLAttributes<HTMLElement>,
  HTMLElement
> {
  href?: string;
  target?: string;
  theme?: SignInButtonTheme;
  size?: SignInButtonSize;
  label?: string;
  'full-width'?: boolean | '';
  disabled?: boolean | '';
  loading?: boolean | '';
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'welcome-hub-signin': WelcomeHubSigninJSXAttributes;
    }
  }
}
