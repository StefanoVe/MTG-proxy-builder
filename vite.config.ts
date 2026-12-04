import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 700, rollupOptions: { input: ['index.html', 'mcp-export.html'] } }
});
