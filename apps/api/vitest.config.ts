import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'cloudflare:workers': path.resolve(__dirname, './src/test-stubs/cloudflare-workers.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
});
