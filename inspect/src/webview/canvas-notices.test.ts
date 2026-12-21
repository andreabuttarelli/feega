import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./App.svelte', import.meta.url), 'utf8');

const NOTICE_TEST_IDS = ['no-source', 'skill-hint', 'telemetry-notice', 'font-notice', 'remote-write', 'status'];
const STACK = /<div class="notices"[^>]*>([\s\S]*?)\n      <\/div>\n    <\/div>\n    \{#if bottomPanel/;
const NOTICE_BOTTOM_RULE = /\.notice(?!s)[\w.]*\s*\{[^}]*\bbottom:/;
const STACK_RULE = /\n  \.notices\s*\{([^}]*)\}/;

describe('canvas notices', () => {
  it('render inside one stack container', () => {
    const stack = STACK.exec(source)?.[1] ?? '';

    for (const id of NOTICE_TEST_IDS) {
      expect(stack, id).toContain(`data-testid="${id}"`);
    }
  });

  it('carry no bottom offset of their own', () => {
    expect(source).not.toMatch(NOTICE_BOTTOM_RULE);
  });

  it('stack upward from the bottom edge', () => {
    const rule = STACK_RULE.exec(source)?.[1] ?? '';

    expect(rule).toMatch(/bottom:/);
    expect(rule).toMatch(/flex-direction:\s*column/);
    expect(rule).toMatch(/gap:/);
  });

  it('sit in the column above the bottom panel, so they follow its top edge', () => {
    expect(STACK.test(source)).toBe(true);
    expect(STACK_RULE.exec(source)?.[1]).not.toMatch(/bottom:\s*\d{2,}px/);
  });

  it('missing font has one way to close', () => {
    const block = /data-testid="font-notice"[\s\S]*?\n          <\/div>/.exec(source)![0];

    expect(block).not.toContain('class="link"');
  });
});
