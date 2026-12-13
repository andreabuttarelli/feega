import { describe, expect, it } from 'vitest';
import type { Detached, Reference } from '@feega/live-edit/detached-buttons';
import { buttonPrompt, textStylePrompt } from './design-prompts';

const detached: Detached = { file: 'src/Page.svelte', line: 3, col: 1, tag: 'button', label: 'Buy', variant: 'primary', context: '', differences: [{ prop: 'padding', found: '6px 10px', expected: '8px 16px' }] };
const component: Reference = { name: 'Button', kind: 'component', uses: 3, variants: ['primary', 'ghost'], importFrom: '../lib/Button.svelte' };

describe('prompts sent to the agent', () => {
  it('asks to swap a raw button for the shared component with the variant, import and differences', () => {
    const prompt = buttonPrompt(component, detached);

    expect(prompt).toContain('src/Page.svelte:3');
    expect(prompt).toContain('<Button variant="primary">');
    expect(prompt).toContain("import Button from '../lib/Button.svelte'");
    expect(prompt).toContain('padding 6px 10px instead of 8px 16px');
    expect(prompt).toContain('Keep the label "Buy" and the handlers');
  });

  it('asks for the button class when the project styles buttons with a class', () => {
    const prompt = buttonPrompt({ ...component, name: 'btn', kind: 'class', importFrom: null }, { ...detached, variant: 'btn-primary' });

    expect(prompt).toContain('class="btn btn-primary"');
  });

  it('asks to create a text style for a repeated combination and use it in every place', () => {
    const prompt = textStylePrompt({ label: '23px / 700 / -0.02em', count: 3, places: [{ file: 'src/a.css', line: 1, col: 1 }, { file: 'src/b.css', line: 4, col: 1 }, { file: 'src/c.css', line: 9, col: 1 }] });

    expect(prompt).toContain('23px / 700 / -0.02em');
    expect(prompt).toContain('3 places');
    expect(prompt).toContain('src/b.css:4');
  });
});
