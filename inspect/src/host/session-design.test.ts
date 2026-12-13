import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DriftScope, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const CARD = '<div class="bg-[#ff0000]">a</div>\n';

function setup(files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'feega-design-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/Card.svelte'), CARD);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.PreviewUnknown]: false }),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);
  return { root, sent, send: (m: HostMessage) => deliver(m) };
}

const drifts = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Drift) as Extract<ViewMessage, { kind: ToView.Drift }>[];
const typographies = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Typography) as Extract<ViewMessage, { kind: ToView.Typography }>[];
const designs = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Design) as Extract<ViewMessage, { kind: ToView.Design }>[];

describe('design system through the session', () => {
  it('answers a read with the items found in the project', async () => {
    const { sent, send } = setup();

    await send({ kind: ToHost.DesignRead });

    expect(designs(sent)[0].items.map((i) => [i.id, i.count])).toEqual([['colour:#ff0000', 1]]);
  });

  it('applies an edit to the source, reports it, and sends the new items', async () => {
    const { root, sent, send } = setup();

    await send({ kind: ToHost.DesignApply, id: 'colour:#ff0000', value: '#00ff00' });

    expect(readFileSync(join(root, 'src/Card.svelte'), 'utf8')).toBe('<div class="bg-[#00ff00]">a</div>\n');
    expect(sent.some((m) => m.kind === ToView.Edited && m.ok)).toBe(true);
    expect(designs(sent).at(-1)!.items.map((i) => i.id)).toEqual(['colour:#00ff00']);
  });

  it('reports a refusal instead of writing', async () => {
    const { root, sent, send } = setup();

    await send({ kind: ToHost.DesignApply, id: 'colour:#123456', value: '#00ff00' });

    expect(readFileSync(join(root, 'src/Card.svelte'), 'utf8')).toBe(CARD);
    expect(sent.some((m) => m.kind === ToView.Edited && !m.ok)).toBe(true);
  });
});

const DRIFT = {
  'src/app.css': ':root {\n  --white: #fff;\n}\nh1 {\n  font-size: 40px;\n}\n',
  'src/Hero.svelte': '<p style="color: #ffffff">a</p>\n<p style="color: white">b</p>\n'
};

describe('colours that skip their style, through the session', () => {
  it('sends the unlinked occurrences and the type styles with the design', async () => {
    const { sent, send } = setup(DRIFT);

    await send({ kind: ToHost.DesignRead });

    expect(drifts(sent).at(-1)!.styles.map((s) => [s.token, s.occurrences.map((o) => `${o.file}:${o.line}`)])).toEqual([['--white', ['src/Hero.svelte:1', 'src/Hero.svelte:2']]]);
    expect(typographies(sent).at(-1)!.rows.map((r) => r.name)).toEqual(['h1']);
  });

  it('links one occurrence into the source and reports it as an edit', async () => {
    const { root, sent, send } = setup(DRIFT);

    await send({ kind: ToHost.DriftLink, scope: DriftScope.Colour, token: '--white', at: { file: 'src/Hero.svelte', line: 1, col: 18 } });

    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe('<p style="color: var(--white)">a</p>\n<p style="color: white">b</p>\n');
    expect(sent.some((m) => m.kind === ToView.Edited && m.ok)).toBe(true);
    expect(drifts(sent).at(-1)!.styles[0].occurrences).toHaveLength(1);
  });

  it('links every occurrence of a style at once', async () => {
    const { root, sent, send } = setup(DRIFT);

    await send({ kind: ToHost.DriftLink, scope: DriftScope.Colour, token: '--white' });

    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe('<p style="color: var(--white)">a</p>\n<p style="color: var(--white)">b</p>\n');
    expect(drifts(sent).at(-1)!.styles).toEqual([]);
  });

  it('undoes a link with the history of the editor', async () => {
    const { root, send } = setup(DRIFT);

    await send({ kind: ToHost.DriftLink, scope: DriftScope.Colour, token: '--white' });
    await send({ kind: ToHost.Undo });

    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe(DRIFT['src/Hero.svelte']);
  });

  it('keeps an excepted occurrence in the project config and stops counting it', async () => {
    const { root, sent, send } = setup(DRIFT);

    await send({ kind: ToHost.DriftExcept, scope: DriftScope.Colour, token: '--white', at: { file: 'src/Hero.svelte', line: 2, col: 18 } });

    expect(JSON.parse(readFileSync(join(root, '.feega/design.json'), 'utf8')).driftExceptions).toEqual([{ file: 'src/Hero.svelte', context: '<p style="color: white">b</p>', literal: 'white' }]);
    expect(drifts(sent).at(-1)).toMatchObject({ excepted: 1 });
    expect(drifts(sent).at(-1)!.styles[0].occurrences).toHaveLength(1);
  });
});

const TEXT = {
  'src/app.css': '@theme {\n  --text-lg: 1.125rem;\n}\n',
  'src/Title.svelte': '<h2 style="font-size: 18px; font-weight: 600">a</h2>\n'
};

const BUTTONS = {
  'src/lib/Button.svelte': '<button class={variant}><slot /></button>\n<style>\n  button { padding: 8px 16px; }\n  .primary { background: #0a84ff; }\n</style>\n',
  'src/Page.svelte': '<Button variant="primary">A</Button>\n<Button variant="primary">B</Button>\n<button class="cta">Buy</button>\n'
};

const textDrifts = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.TextDrift) as Extract<ViewMessage, { kind: ToView.TextDrift }>[];
const buttons = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Buttons) as Extract<ViewMessage, { kind: ToView.Buttons }>[];

describe('text styles and buttons, through the session', () => {
  it('sends the unlinked text and links it into the source', async () => {
    const { root, sent, send } = setup(TEXT);

    await send({ kind: ToHost.DesignRead });
    expect(textDrifts(sent).at(-1)!.styles.map((s) => s.token)).toEqual(['text-lg']);

    await send({ kind: ToHost.DriftLink, scope: DriftScope.Text, token: 'text-lg' });

    expect(readFileSync(join(root, 'src/Title.svelte'), 'utf8')).toBe('<h2 style="font-size: var(--text-lg); font-weight: 600">a</h2>\n');
    expect(textDrifts(sent).at(-1)!.styles).toEqual([]);
  });

  it('sends the detached buttons and keeps an excepted one out', async () => {
    const { sent, send } = setup(BUTTONS);

    await send({ kind: ToHost.DesignRead });
    const [found] = buttons(sent).at(-1)!.report.detached;
    await send({ kind: ToHost.ButtonExcept, at: { file: found.file, line: found.line, col: found.col } });

    expect(found).toMatchObject({ file: 'src/Page.svelte', line: 3, variant: 'primary' });
    expect(buttons(sent).at(-1)!.report.detached).toEqual([]);
  });
});
