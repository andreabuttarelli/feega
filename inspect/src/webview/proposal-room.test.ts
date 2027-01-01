import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ruleOf = (file: string, selector: string): string => readFileSync(new URL(file, import.meta.url), 'utf8').match(new RegExp(`\\n  ${selector.replace(/[.()]/g, '\\$&')} \\{[^}]*\\}`))?.[0] ?? '';

it('scrolls the proposal inside its own room, never over the properties panel', () => {
  const above = ruleOf('./ControlsFace.svelte', '.above');

  expect(ruleOf('./ControlsFace.svelte', ':global(.sheet) > .above')).toContain('max-height: 42%;');
  expect(above).toContain('min-height: 0;');
  expect(above).toContain('overflow-y: auto;');
});
