import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Served from https://ferasalmomani.github.io/lisan/ on GitHub Pages.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/lisan/',
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        app: resolve(import.meta.dirname, 'app/index.html'),
      },
    },
  },
});
