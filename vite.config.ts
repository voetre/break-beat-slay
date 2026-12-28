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
          if (id.includes('/src/data/enemies/')) {
            return 'bestiary-data';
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
