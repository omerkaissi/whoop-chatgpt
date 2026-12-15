import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { bindings } from './test/fixtures/whoop.js';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: 'apps/worker/wrangler.jsonc' },
      remoteBindings: false,
      miniflare: { bindings },
    }),
  ],
});
