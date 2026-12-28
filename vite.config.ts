import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/break-beat-slay/' : '/',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/src/data/enemies/batch1') ||
            id.includes('/src/data/enemies/batch2') ||
            id.includes('/src/data/enemies/batch3')
          ) {
            return 'bestiary-a';
          }
          if (
            id.includes('/src/data/enemies/batch4') ||
            id.includes('/src/data/enemies/batch5') ||
            id.includes('/src/data/enemies/batch6')
          ) {
            return 'bestiary-b';
          }
          if (
            id.includes('/src/data/enemies/batch7') ||
            id.includes('/src/data/enemies/batch8') ||
            id.includes('/src/data/enemies/batch9')
          ) {
            return 'bestiary-c';
          }
          if (id.includes('/src/data/enemies/')) {
            return 'bestiary-d';
          }
          if (id.includes('/src/data/')) {
            return 'game-data';
          }
          return undefined;
        },
      },
    },
  },
});
