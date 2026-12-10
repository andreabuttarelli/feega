import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/cloud-matrix.yml', import.meta.url), 'utf8');

describe('cloud matrix workflow', () => {
  it('builds with the npm script so the vendor packs exist', () => {
    expect(workflow).toMatch(/run: npm run build/);
    expect(workflow).not.toMatch(/run: npx vite build/);
  });
});
