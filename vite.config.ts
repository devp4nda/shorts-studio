import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:4321',
      '/episodes': 'http://127.0.0.1:4321',
      '/outputs': 'http://127.0.0.1:4321',
    },
  },
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
  },
});
