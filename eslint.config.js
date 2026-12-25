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
