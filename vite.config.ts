import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { type Plugin, defineConfig, build as viteBuild } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

import { SDK_ENTRY_PATH, SDK_LIB_BUILD_OPTIONS, SDK_PUBLIC_ROUTE } from './vite.sdk.config.ts';

const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf-8'));
const buildDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');
process.env.VITE_APP_VERSION = `${packageJson.version}.${buildDate}`;
try {
  process.env.VITE_APP_COMMIT_HASH = execSync('git rev-parse --short HEAD').toString().trim();
} catch {
  process.env.VITE_APP_COMMIT_HASH = '';
}

function getNodeModulePackageName(id: string) {
  const modulePath = id.split('node_modules/')[1];

  if (!modulePath) {
    return undefined;
  }

  const [scopeOrName, maybeName] = modulePath.split('/');

  if (scopeOrName?.startsWith('@') && maybeName) {
    return `${scopeOrName}/${maybeName}`;
  }

  return scopeOrName;
}

function getVendorChunkName(id: string) {
  if (!id.includes('node_modules')) {
    return undefined;
  }

  const packageName = getNodeModulePackageName(id);

  if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
    return 'react-vendor';
  }

  if (id.includes('node_modules/react-router') || id.includes('node_modules/@remix-run/')) {
    return 'router-vendor';
  }

  if (id.includes('node_modules/@tanstack/react-query/')) {
    return 'query-vendor';
  }

  if (packageName?.startsWith('@supabase/')) {
    return `supabase-${packageName.split('/')[1]}`;
  }

  if (
    id.includes('node_modules/lucide-react/') ||
    id.includes('node_modules/framer-motion/') ||
    id.includes('node_modules/sonner/')
  ) {
    return 'ui-vendor';
  }

  if (
    id.includes('node_modules/react-markdown/') ||
    id.includes('node_modules/remark-gfm/') ||
    id.includes('node_modules/micromark') ||
    id.includes('node_modules/mdast-') ||
    id.includes('node_modules/unist-') ||
    id.includes('node_modules/vfile') ||
    id.includes('node_modules/unified/') ||
    id.includes('node_modules/dompurify/') ||
    id.includes('node_modules/hast-')
  ) {
    return 'markdown-vendor';
  }

  if (
    id.includes('node_modules/zod/') ||
    id.includes('node_modules/react-hook-form/') ||
    id.includes('node_modules/@hookform/')
  ) {
    return 'form-vendor';
  }

  if (
    id.includes('node_modules/recharts/') ||
    id.includes('node_modules/d3-') ||
    id.includes('node_modules/victory-vendor/') ||
    id.includes('node_modules/react-smooth/')
  ) {
    return 'chart-vendor';
  }

  if (id.includes('node_modules/date-fns/') || id.includes('node_modules/react-day-picker/')) {
    return 'date-vendor';
  }

  if (id.includes('node_modules/read-excel-file/') || id.includes('node_modules/fflate/')) {
    return 'xlsx-vendor';
  }

  return 'vendor';
}

function welcomeHubSdkDevPlugin(): Plugin {
  let cachedCode: string | null = null;
  let cachedMtimeMs = -1;

  return {
    name: 'welcome-hub-sdk-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname !== SDK_PUBLIC_ROUTE) {
          next();
          return;
        }

        try {
          const currentMtimeMs = fs.statSync(SDK_ENTRY_PATH).mtimeMs;
          if (!cachedCode || currentMtimeMs !== cachedMtimeMs) {
            const result = await viteBuild({
              configFile: false,
              publicDir: false,
              logLevel: 'silent',
              build: {
                write: false,
                minify: false,
                lib: SDK_LIB_BUILD_OPTIONS,
              },
            });

            const output = Array.isArray(result) ? result[0] : result;
            const chunk =
              output && 'output' in output
                ? output.output.find((item) => item.type === 'chunk')
                : null;

            if (!chunk || chunk.type !== 'chunk') {
              res.statusCode = 500;
              res.end('// Failed to compile Welcome Hub Sign-in SDK');
              return;
            }

            cachedCode = chunk.code;
            cachedMtimeMs = currentMtimeMs;
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'no-store');
          res.end(cachedCode);
        } catch (err) {
          server.ssrFixStacktrace(err as Error);
          next(err);
        }
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname === SDK_PUBLIC_ROUTE) {
          res.setHeader('Access-Control-Allow-Origin', '*');
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    welcomeHubSdkDevPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      devOptions: {
        enabled: true,
        suppressWarnings: true,
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/sdk\//],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        importScripts: ['/push-worker.js'],
      },
    }),
  ],
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  build: {
    chunkSizeWarningLimit: 500,
    rolldownOptions: {
      output: {
        codeSplitting: true,
        manualChunks: getVendorChunkName,
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
