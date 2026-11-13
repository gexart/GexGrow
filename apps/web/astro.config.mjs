import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  output: 'static',
  site: `https://${process.env.PUBLIC_APP_BASE_DOMAIN || 'gexgrow.com'}`,
  server: {
    port: 4321,
  },
  integrations: [
    react(),
    tailwind({
      configFile: './tailwind.config.mjs',
    }),
  ],
});

