import { defineConfig } from 'vite';

// GitHub Pages serves the site from https://<user>.github.io/<repo>/.
// A relative base works there (and anywhere else) without hard-coding the repo
// name; override with BASE_PATH=/YourMoM/ if an absolute base is preferred.
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 6000,
  },
  server: { host: true },
  preview: { host: true },
});
