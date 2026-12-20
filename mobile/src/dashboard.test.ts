import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dash } from './dashboard';

const read = (path: string): string => readFileSync(resolve(__dirname, '../..', path), 'utf8');

const tokens = read('packages/desktop-ui/tokens.css');
const shell = read('src/lib/components/app/AppShell.svelte');
const look = read('src/lib/app/desktop-look.css');

const token = (name: string): string => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))![1].trim();
const px = (name: string): number => parseInt(token(name), 10);

describe('dashboard sidebar tokens', () => {
  it('uses the dashboard colours', () => {
    expect(dash.ink2).toBe(token('sx-ink-2'));
    expect(dash.ink3).toBe(token('sx-ink-3'));
    expect(dash.accent).toBe(token('sx-accent'));
    expect(dash.line).toBe(token('sx-line'));
    expect(look).toContain(`--fd-app: ${dash.app}`);
  });

  it('uses the dashboard spacing', () => {
    expect(dash.navGap).toBe(px('sx-s1'));
    expect(dash.gap).toBe(px('sx-s2'));
    expect(dash.navPadX).toBe(px('sx-s3'));
    expect(dash.brandMargin).toBe(px('sx-s4'));
  });

  it('keeps the dashboard sidebar width and row size', () => {
    expect(shell).toContain(`--side-w: ${dash.sideWidth}px`);
    expect(shell).toContain(`height: ${dash.rowHeight}px`);
    expect(shell).toContain(`padding: 0 ${dash.rowPadX}px`);
    expect(shell).toContain(`<FeegaMark size={${dash.markSize}} />`);
    expect(shell).toContain(`<Icon size={${dash.iconSize}} />`);
    expect(shell).toContain(`font-size: ${dash.wordmarkSize}px`);
  });
});
