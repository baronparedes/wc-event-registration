import { URL, fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Standalone library build for the hosted "Sign in with Welcome Hub" Web Component.
 * Outputs a zero-dependency IIFE bundle to dist/sdk/v1/signin-button.js so partner
 * apps can load it directly via <script src="https://<host>/sdk/v1/signin-button.js" async>.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/sdk/v1',
    emptyOutDir: false,
    sourcemap: false,
    minify: true,
    lib: {
      entry: fileURLToPath(new URL('./src/sdk/signin-button.ts', import.meta.url)),
      name: 'WelcomeHubSignInSDK',
      formats: ['iife'],
      fileName: () => 'signin-button.js',
    },
  },
});
