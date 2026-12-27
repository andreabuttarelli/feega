import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PHONE_MAX_PX } from '../webview/phone';
import { panelHtml } from './panel-html';
import { bootLayout, layoutFrom } from './boot-layout';
import { LayoutChoice, SettingKey, settingsWith } from '../settings';
import { tabTitle } from '../webview/tab-title';

const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: 'n' });

describe('the editor page', () => {
  it('declares the Feega icon, inline so no path can clash with the project', () => {
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,[^"]+">/);
    expect(html).not.toContain('/favicon.ico');
  });

  it('lets the page draw the icon under its own content policy', () => {
    expect(html).toMatch(/img-src [^;]*data:/);
  });
});

describe('the tab title', () => {
  it('names the project then Feega', () => {
    expect(tabTitle('anomalia-leads')).toBe('anomalia-leads - Feega');
  });

  it('is just Feega before a project is known', () => {
    expect(tabTitle('')).toBe('Feega');
  });
});

describe('layout in the served page', () => {
  it('carries the layout and draws the new shell before the script runs', () => {
    const chat = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: 'n', layout: LayoutChoice.Chat });
    expect(chat).toContain('data-layout="chat"');
    expect(chat).toContain('id="boot-shell"');
    expect(chat.indexOf('id="boot-shell"')).toBeLessThan(chat.indexOf('<script'));
  });

  it('leaves the classic page as it was', () => {
    expect(html).toContain('data-layout="classic"');
    expect(html).not.toContain('boot-shell');
  });

  it('leaves room for the rail while the browser panel loads, so the page does not jump when the rail arrives', () => {
    const withRail = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: 'n', layout: LayoutChoice.Chat, rail: true });
    const without = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: 'n', layout: LayoutChoice.Chat });

    expect(withRail).toContain('--boot-rail:52px');
    expect(without).not.toContain('--boot-rail:52px');
  });

  it('opens the chat layout unless someone chose classic', () => {
    expect(bootLayout({}, '/nowhere')).toBe(LayoutChoice.Chat);
    expect(bootLayout({ FEEGA_LAYOUT: 'classic' }, '/nowhere')).toBe(LayoutChoice.Classic);
    expect(layoutFrom(undefined)).toBe(LayoutChoice.Chat);
    expect(layoutFrom('classic')).toBe(LayoutChoice.Classic);
  });

  it('starts from the same layout in VS Code, npx and the desktop app', () => {
    const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

    expect(manifest.contributes.configuration.properties[SettingKey.Layout].default).toBe(LayoutChoice.Chat);
    expect(settingsWith(() => undefined)[SettingKey.Layout]).toBe(LayoutChoice.Chat);
  });

  it('the waiting shell drops the chat column on a phone', () => {
    const html = panelHtml({ script: 'a.js', style: 'a.css', cspSource: 'x', nonce: 'n', layout: LayoutChoice.Chat });
    const phoneRule = html.slice(html.indexOf('@media'));

    expect(phoneRule).toContain(`(max-width:${PHONE_MAX_PX}px)`);
    expect(phoneRule).toContain('#boot-shell .boot-chat{display:none}');
  });
});
