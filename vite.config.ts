import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    legacy({
      targets: ['chrome >= 49', 'safari >= 11', 'ios >= 11', 'android >= 5'],
      modernTargets: ['chrome >= 64', 'safari >= 12', 'edge >= 79', 'firefox >= 67'],
      modernPolyfills: true,
      renderLegacyChunks: true,
    }),
  ],
});
