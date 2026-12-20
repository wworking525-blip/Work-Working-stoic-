import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import {defineConfig, loadEnv} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function normalizeSafePublicUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^[a-z0-9]{20}$/i.test(trimmed)) return `https://${trimmed.toLowerCase()}.supabase.co`;
  return trimmed.startsWith('https://') ? trimmed : '';
}

function resolveSafePublishableKey(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.startsWith('sb_secret_')) return '';
  if (trimmed.startsWith('sb_publishable_') && trimmed.length >= 24) return trimmed;
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed)) return trimmed;
  return '';
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const publicSupabaseUrl = normalizeSafePublicUrl(env.VITE_SUPABASE_URL || env.SUPABASE_URL);
  const publicSupabaseKey = resolveSafePublishableKey(
    env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY
  );

  return {
    base: process.env.BASE_PATH || '/',
    plugins: [react(), tailwindcss()],
    define: {
      ...(publicSupabaseUrl
        ? {'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(publicSupabaseUrl)}
        : {}),
      ...(publicSupabaseKey
        ? {'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(publicSupabaseKey)}
        : {}),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname ?? __dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('/node_modules/three/') || id.includes('/node_modules/three-mesh-bvh/')) {
              return 'three-vendor';
            }
            if (id.includes('/node_modules/firebase/') || id.includes('/node_modules/@firebase/')) {
              return 'firebase-vendor';
            }
            if (id.includes('/node_modules/lucide-react/')) {
              return 'ui-vendor';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
