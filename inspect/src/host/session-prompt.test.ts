import { describe, expect, it } from 'vitest';
import { HandoffKind, fromChanges, fromComments, kindOf, promptOf, sessionPrompt, type HandoffChange } from './session-prompt';

const line = (over: Partial<HandoffChange> = {}): HandoffChange => ({
  at: 'src/App.tsx:10:1',
  files: ['src/App.tsx'],
  prop: 'text',
  was: 'Buy now',
  value: 'Buy it now',
  kind: HandoffKind.Text,
  selector: 'h1',
  page: '/',
  viewport: 1280,
  time: 1,
  ...over
});

describe('sessionPrompt', () => {
  it('lists every change by file and source order, with the value before', () => {
    const changes = [
      line({ at: 'src/App.tsx:359:11', prop: 'class', was: 'left-[161px]', value: 'left-[135px]', kind: HandoffKind.Style, selector: 'button.absolute', time: 2 }),
      line(),
      line({ at: 'src/Hero.tsx:4:2', files: ['src/Hero.tsx'], prop: 'padding', was: '16px', value: '24px', kind: HandoffKind.Style, selector: 'section', page: '/pricing', time: 3 })
    ];

    expect(sessionPrompt(changes, { page: '/', viewport: 1280 })).toBe(
      [
        'Feega session',
        'page: /',
        'preview: 1280px',
        'changes: 3',
        '',
        '## src/App.tsx',
        '- src/App.tsx:10:1 · text · text · Buy now → Buy it now · <h1> · /',
        '- src/App.tsx:359:11 · style · class · left-[161px] → left-[135px] · <button.absolute> · /',
        '',
        '## src/Hero.tsx',
        '- src/Hero.tsx:4:2 · style · padding · 16px → 24px · <section> · /pricing',
        '',
        'files: src/App.tsx, src/Hero.tsx'
      ].join('\n')
    );
  });

  it('puts an open comment on the same file, in source order', () => {
    const changes = [...fromChanges([{ at: 'src/App.tsx:30:1', prop: 'padding', value: '24px', was: '16px', files: ['src/App.tsx'], time: 2, selector: 'section', page: '/' }]), ...fromComments([{ file: 'src/App.tsx', line: 10, col: 1, body: 'Shorter', selector: 'h1', page: '/', time: 1 }])];

    expect(sessionPrompt(changes, { page: '/', viewport: null })).toContain('- src/App.tsx:10:1 · comment · Shorter · <h1> · /\n- src/App.tsx:30:1 · style · padding · 16px → 24px · <section> · /');
    expect(sessionPrompt(changes, { page: '/', viewport: null })).not.toContain('preview:');
  });

  it('reads the page and the preview width off the edits when nobody passes a view', () => {
    const prompt = promptOf([{ at: 'src/Card.svelte:4:2', prop: 'padding', value: '24px', was: '16px', files: ['src/Card.svelte'], selector: 'div.card', page: '/pricing', viewport: 800, time: 3 }]);

    expect(prompt).toContain('page: /pricing');
    expect(prompt).toContain('preview: 800px');
    expect(prompt).toContain('- src/Card.svelte:4:2 · style · padding · 16px → 24px · <div.card> · /pricing');
  });

  it('uses the text before and after when the row carries both', () => {
    const [change] = fromChanges([{ at: 'src/Page.svelte:2:1', prop: 'text', value: 'now', text: { was: 'then', now: 'later' }, files: ['src/Page.svelte'] }]);

    expect(change).toMatchObject({ kind: HandoffKind.Text, was: 'then', value: 'later' });
  });
});

describe('kindOf', () => {
  it('tags style, text and dom from the property', () => {
    expect(kindOf('padding')).toBe(HandoffKind.Style);
    expect(kindOf('text')).toBe(HandoffKind.Text);
    expect(kindOf('delete')).toBe(HandoffKind.Dom);
    expect(kindOf('wrap')).toBe(HandoffKind.Dom);
  });
});
