import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');

describe('billing stays dark', () => {
  it.each(['BillingPage.svelte', 'CreditsPage.svelte'])('%s has no light colour override', (name) => {
    expect(source(name)).not.toMatch(/prefers-color-scheme: light|data-theme='light'/);
  });

  it('plan cards use the app card surface', () => {
    expect(source('BillingPage.svelte')).toContain('background: var(--fd-card)');
  });
});
