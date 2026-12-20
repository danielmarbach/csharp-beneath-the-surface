import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works under the GitHub Pages project path and from file system.
  base: './',
  server: { open: true },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
