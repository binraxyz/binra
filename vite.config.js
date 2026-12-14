import { defineConfig } from 'vite';
export default defineConfig({
  build: { target: 'es2022', outDir: 'dist', rollupOptions: { input: { main: 'index.html', docs: 'docs/index.html' } } },
  esbuild: { target: 'es2022' },
});
