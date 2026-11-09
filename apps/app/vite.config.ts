import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

const apiPort = process.env.VITE_API_PORT || process.env.API_PORT || '8787';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
});

