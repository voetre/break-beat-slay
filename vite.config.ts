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
          if (/\/src\/data\/enemies\/batch(?:1|2|3)\.ts$/.test(id)) {
            return 'bestiary-a';
          }
          if (/\/src\/data\/enemies\/batch(?:4|5|6)\.ts$/.test(id)) {
            return 'bestiary-b';
          }
          if (/\/src\/data\/enemies\/batch(?:7|8|9)\.ts$/.test(id)) {
            return 'bestiary-c';
          }
          if (/\/src\/data\/enemies\/batch(?:10|11|12)\.ts$/.test(id)) {
            return 'bestiary-d';
          }
          if (id.includes('/src/data/enemies/')) {
            return 'bestiary-e';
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
