import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    testTimeout: 10000,
    css: false,
    reporters: ['default', 'agent'],
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'api/**/*.test.ts'],
    exclude: ['supabase/**'],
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
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
});
