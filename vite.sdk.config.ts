import { URL, fileURLToPath } from 'node:url';
import { type LibraryOptions, defineConfig } from 'vite';

export const SDK_PUBLIC_ROUTE = '/sdk/v1/signin-button.js';
export const SDK_ENTRY_PATH = fileURLToPath(new URL('./src/sdk/signin-button.ts', import.meta.url));

export const SDK_LIB_BUILD_OPTIONS: LibraryOptions = {
  entry: SDK_ENTRY_PATH,
  name: 'WelcomeHubSignInSDK',
  formats: ['iife'],
  fileName: () => 'signin-button.js',
};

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
    lib: SDK_LIB_BUILD_OPTIONS,
  },
});
