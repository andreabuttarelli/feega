import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('./App.svelte', import.meta.url), 'utf8');

const snippet = (name: string): string => {
  const start = app.indexOf(`{#snippet ${name}()}`);

  return start < 0 ? '' : app.slice(start, app.indexOf('{/snippet}', start));
};

describe('the desktop chat top bar', () => {
  it('has no project pill and no app list', () => {
    const top = snippet('topRow');

    expect(top).not.toContain('ContextPill');
    expect(top).not.toContain('pill-publish');
    expect(top).not.toContain('project-name');
    expect(top).not.toContain('ProjectMenu');
    expect(app).toContain('<ChatColumn {barred} alone={chatSolo}');
    expect(app).not.toContain('apps={workspaceView');
  });
});
