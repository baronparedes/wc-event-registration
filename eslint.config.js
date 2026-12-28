import js from '@eslint/js';
import importXPlugin from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const jsxConditionalRestrictions = [
  {
    selector:
      "JSXExpressionContainer > ConditionalExpression[alternate.type='Literal'][alternate.value=null]",
    message:
      'Use && for one-sided JSX conditional rendering instead of condition ? <Element /> : null.',
  },
  {
    selector:
      "JSXExpressionContainer > ConditionalExpression[consequent.type='Literal'][consequent.value=null]",
    message:
      'Use && for one-sided JSX conditional rendering instead of condition ? null : <Element />.',
  },
];

const appArchitectureRestrictions = [
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.property.name='invoke'][callee.object.type='MemberExpression'][callee.object.property.name='functions']",
    message:
      'Use createEdgeFunctionCaller from @/lib/infrastructure instead of calling supabase.functions.invoke directly.',
  },
  {
    selector: "ImportDeclaration[source.value='html-to-image']",
    message:
      'Use ImageCanvas or useImageCanvasGroup from @/components/ui instead of importing html-to-image directly.',
  },
];

const semanticColorTokenRestrictions = [
  {
    selector:
      "JSXAttribute[name.name='className'][value.type='Literal'][value.value=/\\b(bg-(gray|neutral)-|text-(gray|neutral)-|border-(gray|neutral)-|dark:bg-(slate|gray|neutral)-)/]",
    message:
      'Use semantic theme tokens (bg-surface, bg-background, text-text, text-muted, border-border) instead of raw gray/neutral or dark:bg-slate-* classes.',
  },
];

const adminUiConsistencyRestrictions = [
  {
    selector: "JSXOpeningElement[name.name='select']",
    message: 'Use FormSelectField from @/components/ui instead of a raw HTML <select> element.',
  },
  {
    selector:
      "JSXAttribute[name.name='navLinks'] JSXOpeningElement[name.name='AdminBaseNavigation']",
    message:
      'Render <AdminBaseNavigation /> as a direct sibling below <AdminPageShell.Header> instead of passing it into navLinks.',
  },
  {
    selector:
      "JSXElement[openingElement.name.object.name='AdminPageShell'][openingElement.name.property.name='Filters'] JSXOpeningElement[name.name='Tabs']",
    message:
      'Place page-level <Tabs> directly below <AdminBaseNavigation />, not inside <AdminPageShell.Filters>.',
  },
  {
    selector:
      "JSXOpeningElement[name.object.name='Dialog'][name.property.name='Body'] > JSXAttribute[name.name='className'][value.type='Literal'][value.value=/\\b(overflow-y-auto|max-h-)/]",
    message:
      'Avoid ad-hoc overflow-y-auto or max-h-* on Dialog.Body; colocate scrolling to inner list containers (or use the scrollable prop only when needed).',
  },
];

const adminSettingsWideRestriction = [
  {
    selector:
      "JSXOpeningElement[name.name='AdminPageShell']:not(:has(JSXAttribute[name.name='wide']))",
    message:
      'All /admin/settings/* pages must use <AdminPageShell wide> for consistent container width.',
  },
];

const adminSettingsBreadcrumbsRestriction = [
  {
    selector:
      "JSXOpeningElement[name.object.name='AdminPageShell'][name.property.name='Header']:not(:has(JSXAttribute[name.name='breadcrumbs']))",
    message:
      'All /admin/settings/* sub-pages must include breadcrumbs starting from Settings on <AdminPageShell.Header>.',
  },
];

const testDataRestrictions = [
  {
    selector:
      "Property[key.name=/^(full_?name|first_?name|last_?name|middle_?name|nick_?name|fullName|firstName|lastName|middleName|nickName|displayName|display_name)$/][value.type='Literal'][value.value=/\\S/]:not([value.value=/^(Test|Sample)\\b/])",
    message:
      'Use faker/factories for person names in tests. Literal names must start with "Test" or "Sample".',
  },
  {
    selector:
      "Property[key.name=/(^|_)email$|Email$/][value.type='Literal'][value.value=/@/]:not([value.value=/@example\\.(com|org|net|test)$/i])",
    message: 'Use faker.internet.exampleEmail() or an @example.com address in tests.',
  },
  {
    selector:
      "JSXAttribute[name.name=/^(name|fullName|displayName|memberName)$/][value.type='Literal'][value.value=/^[A-Z][a-z]+\\\\s+[A-Z]/]:not([value.value=/^(Test|Sample)\\\\b/])",
    message:
      'Use faker/factories for person names in tests. Literal names must start with "Test" or "Sample".',
  },
];

export default defineConfig([
  globalIgnores([
    '**/dist/**',
    'dev-dist',
    'coverage',
    'coverage-edge',
    '**/node_modules/**',
    'public',
    'build',
    '**/.expo/**',
    '**/expo-env.d.ts',
    './supabase/.temp',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: {
      'import-x': importXPlugin,
    },
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../../**', '../../../**'],
              message:
                'Deep relative imports are forbidden. Use your `@/` alias for paths deeper than 1 level.',
            },
          ],
        },
      ],
      'import-x/no-duplicates': 'error',
      'import-x/first': 'error',
      'no-restricted-syntax': ['error', ...jsxConditionalRestrictions],
      'no-nested-ternary': 'warn',
    },
  },
  {
    files: ['vite.config.ts', 'vite.sdk.config.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['apps/mobile/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.es2021,
      },
    },
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['scripts/**/*.{js,mjs}', 'tools/**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    plugins: {
      'import-x': importXPlugin,
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'import-x/no-duplicates': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../../**', '../../../**'],
              message:
                'Deep relative imports are forbidden. Use your `@/` alias for paths deeper than 1 level.',
            },
            {
              group: ['@/hooks/**', '@/pages/**', '@/components/**'],
              message:
                'Domain and infrastructure library modules must not import hooks, pages, or components.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/**/__tests__/**/*.{ts,tsx}',
      'src/lib/infrastructure/**/*.{ts,tsx}',
      'src/components/ui/ImageCanvas/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...jsxConditionalRestrictions,
        ...appArchitectureRestrictions,
      ],
    },
  },
  {
    files: ['src/pages/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/**/__tests__/**/*.{ts,tsx}',
      'src/**/*ShareCard*.{ts,tsx}',
      'src/components/ui/ImageCanvas/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...jsxConditionalRestrictions,
        ...appArchitectureRestrictions,
        ...semanticColorTokenRestrictions,
      ],
    },
  },
  {
    files: ['src/pages/admin/**/*.{ts,tsx}'],
    ignores: [
      'src/pages/admin/**/*.test.{ts,tsx}',
      'src/pages/admin/**/__tests__/**/*.{ts,tsx}',
      'src/pages/admin/**/*ShareCard*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...jsxConditionalRestrictions,
        ...appArchitectureRestrictions,
        ...semanticColorTokenRestrictions,
        ...adminUiConsistencyRestrictions,
      ],
    },
  },
  {
    files: ['src/pages/admin/settings/index.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...jsxConditionalRestrictions,
        ...appArchitectureRestrictions,
        ...semanticColorTokenRestrictions,
        ...adminUiConsistencyRestrictions,
        ...adminSettingsWideRestriction,
      ],
    },
  },
  {
    files: ['src/pages/admin/settings/*/**/index.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...jsxConditionalRestrictions,
        ...appArchitectureRestrictions,
        ...semanticColorTokenRestrictions,
        ...adminUiConsistencyRestrictions,
        ...adminSettingsWideRestriction,
        ...adminSettingsBreadcrumbsRestriction,
      ],
    },
  },
  {
    files: [
      'src/pages/admin/recruitment/**/*.{ts,tsx}',
      'src/pages/admin/settings/recruitment/**/*.{ts,tsx}',
      'src/lib/domain/recruitment/**/*.{ts,tsx}',
      'src/hooks/domain/recruitment/**/*.{ts,tsx}',
      'supabase/functions/update-recruitment-stage/**/*.{ts,tsx}',
      'supabase/functions/submit-recruitment-application/**/*.{ts,tsx}',
      'supabase/functions/deploy-recruitment-applicant/**/*.{ts,tsx}',
    ],
    rules: {
      'no-nested-ternary': 'error',
    },
  },
  {
    files: [
      'src/**/*.test.{ts,tsx}',
      'src/__tests__/**/*.{ts,tsx}',
      'api/**/*.test.{ts,tsx}',
      'apps/**/*.test.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': ['error', ...jsxConditionalRestrictions, ...testDataRestrictions],
    },
  },
  {
    files: ['supabase/**/*.{ts,tsx}'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
]);
