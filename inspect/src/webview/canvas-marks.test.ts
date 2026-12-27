import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('the canvas warnings', () => {
  it('are drawn by CheckMarkers alone, in every layout', () => {
    const canvas = source('./PagesCanvas.svelte');
    const marks = canvas.match(/<CheckMarkers[^>]*>/g) ?? [];

    expect(marks).toHaveLength(1);
    expect(canvas).not.toMatch(/camera\.steady[^\n]*CheckMarkers|CheckMarkers[^\n]*camera\.steady/);
    expect(canvas).not.toMatch(/CanvasAlerts|canvas-alerts/);
  });

  it('are checked in the chat layout too', () => {
    expect(source('./App.svelte')).not.toMatch(/skin !== Skin\.Chat && url\}<SiteChecks/);
  });
});
