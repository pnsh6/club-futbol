import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'shared', include: ['test/shared/**/*.test.ts'], environment: 'node' } },
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              r2Buckets: { FILES: 'club-futbol-files' },
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                DEV_AUTH_BYPASS: '1',
                ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com',
                ACCESS_AUD: 'test-aud',
              },
            },
          })),
        ],
        test: {
          name: 'worker',
          include: ['test/worker/**/*.test.ts'],
          setupFiles: ['test/worker/apply-migrations.ts'],
        },
      },
    ],
  },
});
