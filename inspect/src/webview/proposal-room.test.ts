import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ruleOf = (file: string, selector: string): string => readFileSync(new URL(file, import.meta.url), 'utf8').match(new RegExp(`\\n  ${selector.replace(/[.()]/g, '\\$&')} \\{[^}]*\\}`))?.[0] ?? '';

it('scrolls the proposal inside its own room, never over the properties panel', () => {
  const above = ruleOf('./ControlsFace.svelte', '.above');

  expect(ruleOf('./ControlsFace.svelte', ':global(.sheet) > .above')).toContain('max-height: 42%;');
  expect(above).toContain('min-height: 0;');
  expect(above).toContain('overflow-y: auto;');
});

it('starts the board item column below the chat header', () => {
  const column = ruleOf('./App.svelte', '.board-item-column');

  expect(column).toContain('padding: var(--head-h, 0px) 16px 16px;');
});
