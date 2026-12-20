import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export const TEST_SECRET = 'relay-test-secret';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.toml' },
      miniflare: {
        bindings: { RELAY_SIGNING_SECRET: TEST_SECRET, RELAY_SIGNING_KID: 'k2', RELAY_SIGNING_SECRET_PREVIOUS: 'relay-previous-secret', RELAY_SIGNING_KID_PREVIOUS: 'k1', VISITOR_BASE: 'localhost:8787', WEB_ORIGIN: 'http://web.test', ASK_TIMEOUT_SCALE: '0.01', AGENT_PRESENT_MS: '600', MESSAGE_BURST: '20', MESSAGES_PER_SECOND: '1', REQUEST_BURST: '60', REQUESTS_PER_SECOND: '1', MAX_RESPONSE_BYTES: '1024', OFFER_BURST: '10', OFFERS_PER_SECOND: '0.01', P2P_ANSWER_MS: '400', RELAY_THROTTLE_BYTES_PER_S: '5000' }
      }
    })
  ],
  test: { include: ['test/**/*.test.ts'], testTimeout: 15000 }
});
