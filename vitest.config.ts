import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

function loadDefaultTestEnv(): Record<string, string> {
  if (process.env.VITE_SUPABASE_URL) {
    return {};
  }

  const envExamplePath = path.resolve(import.meta.dirname, '.env.example');
  if (!fs.existsSync(envExamplePath)) {
    return {};
  }

  const parsed = dotenv.parse(fs.readFileSync(envExamplePath, 'utf8'));
  const defaults: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) {
      defaults[key] = value;
    }
  }
  return defaults;
}

const DOM_LIB_TESTS = [
  'src/lib/infrastructure/share-image/**/*.test.ts',
  'src/lib/infrastructure/__tests__/imageUtils.test.ts',
  'src/lib/infrastructure/__tests__/attendanceDataSnapshot.test.ts',
  'src/lib/infrastructure/__tests__/messagingUtils.test.ts',
  'src/lib/domain/services/__tests__/excel-parser.test.ts',
];

const NODE_TEST_INCLUDES = ['src/lib/**/*.test.ts', 'src/config/**/*.test.ts', 'api/**/*.test.ts'];

const sharedResolve = {
  alias: [
    { find: '@', replacement: path.resolve(import.meta.dirname, './src') },
    {
      find: /^@faker-js\/faker$/,
      replacement: path.resolve(import.meta.dirname, './vitest.faker.ts'),
    },
  ],
};

export default defineConfig({
  plugins: [react()],
  resolve: sharedResolve,
  test: {
    pool: 'threads',
    testTimeout: 10000,
    css: false,
    reporters: ['default', 'agent'],
    globals: true,
    env: loadDefaultTestEnv(),
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          setupFiles: ['./vitest.setup.node.ts'],
          include: NODE_TEST_INCLUDES,
          exclude: ['supabase/**', ...DOM_LIB_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'happy-dom',
          setupFiles: ['./vitest.setup.ts'],
          include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
          exclude: ['supabase/**', 'src/lib/**/*.test.ts', 'src/config/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom-lib',
          environment: 'happy-dom',
          setupFiles: ['./vitest.setup.ts'],
          include: DOM_LIB_TESTS,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      clean: true,
      cleanOnRerun: true,
      reporter: ['text-summary', 'html', 'json-summary'],
      reportsDirectory: './coverage',
      exclude: [
        'src/**/__tests__/**',
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'src/main.tsx',
        'src/App.tsx',
        'vitest.setup.ts',
        'vitest.setup.node.ts',
        'vitest.faker.ts',
        'src/config/**',
        'src/assets/**',
        'supabase/functions/**',
        '*types.ts',
        '*.css',
      ],
      thresholds: {
        statements: 90,
        branches: 85,
        functions: 90,
        lines: 90,
      },
    },
  },
});
