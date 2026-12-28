import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { EditorEntry, EditorRegistry } from '../../../inspect/src/host/local-bridge/editors';
import { localTools } from './local-tools';
import { mcpServer } from './server';
import { Shots } from './shots';
import type { CloudDeps } from './tools';

const project = mkdtempSync(join(tmpdir(), 'loop-tools-'));
const shop: EditorEntry = { projectRoot: project, port: 4001, token: 'tk-shop', pid: 1, lastActiveAt: 5 };

function rig(answer: unknown, cwd = project, editor: EditorEntry = shop) {
  const asked: string[] = [];
  const bodies: unknown[] = [];
  const registry: EditorRegistry = { list: () => [editor], save: () => undefined, drop: () => undefined };
  const send = (async (url: string, init?: { body?: string }) => (asked.push(url), bodies.push(init?.body && JSON.parse(init.body)), { ok: true, json: async () => answer })) as unknown as typeof fetch;
  const deps = { registry, send, cwd, git: async () => '', cloud: 'http://localhost:4700' };
  const tools = localTools(deps);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 't', version: '0' });
  const ready = Promise.all([mcpServer({ cwd } as CloudDeps, '0.0.0', tools).connect(serverSide), client.connect(clientSide)]).then(() => client);

  return { tools, asked, bodies, ready };
}

describe('feega_look', () => {
  it('asks the editor for the route at the device and hands back the picture with the outline', async () => {
    const look = { route: '/pricing', device: 'phone', elements: ['h1 "Pricing" 390x40 @0,0'] };
    const { tools, asked } = rig({ png: 'UE5H', look });

    const out = await tools.feega_look.run({ route: '/pricing', device: 'phone', variant: 'v1' });

    expect(asked).toEqual(['http://127.0.0.1:4001/look?route=%2Fpricing&device=phone&variant=v1']);
    expect(out).toEqual(new Shots('UE5H', { look }));
  });

  it('defaults to the home page on desktop', async () => {
    const { tools, asked } = rig({ png: 'UE5H', look: {} });

    await tools.feega_look.run({});

    expect(asked).toEqual(['http://127.0.0.1:4001/look?route=%2F&device=desktop']);
  });

  it('throws what the editor could not do', async () => {
    const { tools } = rig({ error: 'The dev server is not running. Open the project in Feega first.' });

    await expect(tools.feega_look.run({})).rejects.toThrow('dev server is not running');
  });

  it('gives the agent the outline as text and the page as an image', async () => {
    const { ready } = rig({ png: 'UE5H', look: { elements: ['h1 "Hi"'] } });

    const result = (await (await ready).callTool({ name: 'feega_look', arguments: {} })) as { content: { type: string; text?: string; data?: string; mimeType?: string }[] };

    expect(result.content).toEqual([
      { type: 'text', text: JSON.stringify({ look: { elements: ['h1 "Hi"'] } }) },
      { type: 'image', data: 'UE5H', mimeType: 'image/png' }
    ]);
  });
});

describe('feega_check', () => {
  it('checks one route when given, all of them otherwise', async () => {
    const check = { checked: [], issues: [], counts: { error: 0, warning: 0 } };
    const { tools, asked } = rig({ check });

    expect(await tools.feega_check.run({ route: '/about', device: 'phone' })).toEqual({ check });
    await tools.feega_check.run({});
    await tools.feega_check.run({ variant: 'v1' });

    expect(asked).toEqual(['http://127.0.0.1:4001/check?route=%2Fabout&device=phone', 'http://127.0.0.1:4001/check', 'http://127.0.0.1:4001/check?variant=v1']);
  });
});

describe('feega_compare', () => {
  it('returns the two pages side by side and the changed lines', async () => {
    const compare = { route: '/', files: [{ path: 'src/Hero.svelte', line: 1, removed: ['a'], added: ['b'] }] };
    const { tools, asked } = rig({ png: 'c2hlZXQ=', compare });

    expect(await tools.feega_compare.run({ variant: 'v1', route: '/', device: 'tablet' })).toEqual(new Shots('c2hlZXQ=', { compare }));
    expect(asked).toEqual(['http://127.0.0.1:4001/compare?route=%2F&variant=v1&device=tablet']);
  });
});

describe('feega_design_brief', () => {
  it('describes the design context of the project folder without an editor', async () => {
    const root = mkdtempSync(join(tmpdir(), 'brief-tool-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), '{}');
    writeFileSync(join(root, 'DESIGN.md'), '# Design rules\n\n- Buttons are pill shaped.\n');
    writeFileSync(join(root, 'src/app.css'), ':root { --brand: #ff6a1a; }\nh1 { color: var(--brand); }\n');
    mkdirSync(dirname(join(root, 'x')), { recursive: true });
    const { tools, asked } = rig({}, root);

    const brief = (await tools.feega_design_brief.run({})) as { colours: { token: string }[]; rules: string; styling: string };

    expect(asked).toEqual([]);
    expect(brief.colours.map((c) => c.token)).toContain('--brand');
    expect(brief.rules).toContain('pill shaped');
    expect(brief.styling).toBe('css');
  });
});

describe('feega_unlinked_colors and feega_link_colors', () => {
  function drifted() {
    const root = mkdtempSync(join(tmpdir(), 'drift-tool-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), '{}');
    writeFileSync(join(root, 'src/app.css'), ':root { --white: #fff; }\n.a { color: #ffffff; }\n');

    return root;
  }

  it('lists the unlinked colours of the folder without asking an editor', async () => {
    const { tools, asked } = rig({}, drifted());

    const report = (await tools.feega_unlinked_colors.run({})) as { total: number; styles: { token: string; occurrences: { file: string; line: number }[] }[] };

    expect(asked).toEqual([]);
    expect(report.total).toBe(1);
    expect(report.styles[0]).toMatchObject({ token: '--white', occurrences: [{ file: 'src/app.css', line: 2 }] });
  });

  it('links them through the same tool server an agent calls', async () => {
    const root = drifted();
    const { ready } = rig({}, root);

    const result = (await (await ready).callTool({ name: 'feega_link_colors', arguments: { token: '--white' } })) as { content: { text: string }[] };

    expect(JSON.parse(result.content[0].text)).toMatchObject({ ok: true, changed: 1 });
    expect(readFileSync(join(root, 'src/app.css'), 'utf8')).toContain('.a { color: var(--white); }');
  });

  it('throws when nothing matches', async () => {
    const { tools } = rig({}, drifted());

    await expect(tools.feega_link_colors.run({ token: '--none' })).rejects.toThrow('no unlinked colour matches');
  });

  it('says it wrote the files directly when no editor is running', async () => {
    const root = drifted();
    const { tools, asked } = rig({}, root);

    const out = (await tools.feega_link_colors.run({ token: '--white' })) as { ok: boolean; changed: number; note: string };

    expect(asked).toEqual([]);
    expect(out).toMatchObject({ ok: true, changed: 1 });
    expect(out.note).toContain('No Feega editor is running');
    expect(out.note).toContain('undo');
  });

  it('says it wrote the files directly for text styles too', async () => {
    const root = drifted();
    writeFileSync(join(root, 'src/app.css'), '@theme {\n  --text-lg: 1.125rem;\n}\n');
    writeFileSync(join(root, 'src/Title.svelte'), '<h2 style="font-size: 18px; font-weight: 600">a</h2>\n');
    const { tools, asked } = rig({}, root);

    const out = (await tools.feega_link_text.run({ token: 'text-lg' })) as { note: string };

    expect(asked).toEqual([]);
    expect(out.note).toContain('No Feega editor is running');
  });

  describe('with an editor running in the project', () => {
    it('hands the link to the editor, so it lands in its undo and Changes, and writes no file', async () => {
      const root = drifted();
      const entry: EditorEntry = { ...shop, projectRoot: root };
      const { tools, asked, bodies } = rig({ ok: true, changed: 1 }, root, entry);

      const out = await tools.feega_link_colors.run({ token: '--white', file: 'src/app.css', line: 2 });

      expect(asked).toEqual(['http://127.0.0.1:4001/design/link']);
      expect(bodies).toEqual([{ kind: 'colour', token: '--white', file: 'src/app.css', line: 2, action: 'link' }]);
      expect(out).toEqual({ ok: true, changed: 1, via: 'editor' });
      expect(readFileSync(join(root, 'src/app.css'), 'utf8')).toContain('color: #ffffff');
    });

    it('hands an exception to the editor', async () => {
      const root = drifted();
      const { tools, bodies } = rig({ ok: true, changed: 1 }, root, { ...shop, projectRoot: root });

      await tools.feega_link_colors.run({ action: 'except' });

      expect(bodies).toEqual([{ kind: 'colour', action: 'except' }]);
    });

    it('hands text styles to the editor as the text kind', async () => {
      const root = drifted();
      const { tools, bodies } = rig({ ok: true, changed: 3 }, root, { ...shop, projectRoot: root });

      await tools.feega_link_text.run({ token: 'text-lg' });

      expect(bodies).toEqual([{ kind: 'text', token: 'text-lg', action: 'link' }]);
    });

    it('throws what the editor refused', async () => {
      const root = drifted();
      const { tools } = rig({ error: 'no unlinked colour matches' }, root, { ...shop, projectRoot: root });

      await expect(tools.feega_link_colors.run({ token: '--none' })).rejects.toThrow('no unlinked colour matches');
    });
  });
});

describe('feega_unlinked_sizes and feega_link_sizes', () => {
  function sized() {
    const root = mkdtempSync(join(tmpdir(), 'drift-sizes-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), '{}');
    writeFileSync(join(root, 'src/app.css'), ':root { --spacing-4: 16px; }\n.a { padding: 17px; }\n');

    return root;
  }

  it('lists and links an invented size', async () => {
    const root = sized();
    const { tools } = rig({}, root);

    const report = (await tools.feega_unlinked_sizes.run({})) as { total: number };
    await tools.feega_link_sizes.run({ token: '--spacing-4' });

    expect(report.total).toBe(1);
    expect(readFileSync(join(root, 'src/app.css'), 'utf8')).toContain('.a { padding: var(--spacing-4); }');
  });
});
