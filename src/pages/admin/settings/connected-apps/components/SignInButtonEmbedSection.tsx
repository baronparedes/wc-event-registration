import { useEffect, useState } from 'react';

import { Check, Code2, Copy } from 'lucide-react';

import { Button, FormSelectField, SectionCard } from '@/components/ui';
import type { SelectOption } from '@/components/ui/FormSelectField';
import {
  type SignInButtonSize,
  type SignInButtonTheme,
  registerWelcomeHubSignin,
} from '@/sdk/signin-button';

const THEME_OPTIONS: SelectOption[] = [
  { value: 'brand', label: 'Brand (Welcome Hub Teal)' },
  { value: 'light', label: 'Light Surface' },
  { value: 'dark', label: 'Dark Surface' },
  { value: 'auto', label: 'Auto (Follows System)' },
];

const SIZE_OPTIONS: SelectOption[] = [
  { value: 'sm', label: 'Small (sm)' },
  { value: 'md', label: 'Medium (md)' },
  { value: 'lg', label: 'Large (lg)' },
];

function buildSignInEmbedSnippet(
  origin: string,
  theme: SignInButtonTheme,
  size: SignInButtonSize,
): string {
  const attrs: string[] = ['href="/auth/welcome-hub/start"'];
  if (theme !== 'brand') {
    attrs.push(`theme="${theme}"`);
  }
  if (size !== 'md') {
    attrs.push(`size="${size}"`);
  }

  return `<script src="${origin}/sdk/v1/signin-button.js" async></script>\n<welcome-hub-signin ${attrs.join(' ')}></welcome-hub-signin>`;
}

export function SignInButtonEmbedSection() {
  const [theme, setTheme] = useState<SignInButtonTheme>('brand');
  const [size, setSize] = useState<SignInButtonSize>('md');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    registerWelcomeHubSignin();
  }, []);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://welcomehub.example.com';

  const snippet = buildSignInEmbedSnippet(origin, theme, size);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: admin can select and copy the code block directly
    }
  };

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <Code2 className="h-5 w-5 text-primary" aria-hidden="true" />
          Embed &ldquo;Sign in with Welcome Hub&rdquo; Button
        </span>
      }
      subtitle="Partner apps can drop in our hosted Web Component for consistent Welcome Hub branding. Point href to the partner app's server-side login start route so CSRF state stays server-generated."
      headerAction={
        <Button type="button" size="sm" variant="outline" onClick={handleCopy}>
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Copy Snippet
            </>
          )}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormSelectField
            label="Theme"
            value={theme}
            onChange={(val) => setTheme(val as SignInButtonTheme)}
            options={THEME_OPTIONS}
            placeholder=""
          />
          <FormSelectField
            label="Size"
            value={size}
            onChange={(val) => setSize(val as SignInButtonSize)}
            options={SIZE_OPTIONS}
            placeholder=""
          />
        </div>

        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface-subtle p-6">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">
            Live Preview
          </span>
          <welcome-hub-signin theme={theme} size={size} />
        </div>

        <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3.5 font-mono text-xs text-text">
          <code>{snippet}</code>
        </pre>
      </div>
    </SectionCard>
  );
}
