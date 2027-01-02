import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOARD_INSTRUCTIONS, boardTools } from './board-tools';

async function rig(note: string | null = null) {
  const root = await mkdtemp(join(tmpdir(), 'boards-mcp-'));
  await writeFile(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '19' } }));
  const shown: string[] = [];
  const tools = boardTools(async (path) => (path === '/root' ? { root } : (shown.push(path), path.includes('facts=1') ? { png: null, note } : { png: 'AAAA' })), root);

  return { root, tools, shown };
}

describe('board tools', () => {
  it('an agent creates a board and adds a text and a doc that land as files', async () => {
    const { root, tools } = await rig();

    const board = (await tools.feega_board_create.run({ title: 'Pricing' })) as { board: { id: string } };
    const text = (await tools.feega_board_item_add.run({ board: board.board.id, kind: 'text', content: 'Hello', x: -300, y: 40 })) as { id: string; x: number };
    await tools.feega_board_item_add.run({ board: board.board.id, kind: 'doc', content: '# Notes' });

    expect(text.x).toBe(-300);
    const files = await readdir(join(root, '.feega/boards', board.board.id));
    expect(files).toContain('board.json');
    expect(files.filter((name) => name.endsWith('.txt') || name.endsWith('.md'))).toHaveLength(2);
    const read = (await tools.feega_board_read.run({ board: board.board.id })) as { items: { kind: string; content: string }[] };
    expect(read.items.map((item) => item.content).sort()).toEqual(['# Notes', 'Hello']);
  });

  it('updates and removes an item', async () => {
    const { root, tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'B' })) as { board: { id: string } };
    const item = (await tools.feega_board_item_add.run({ board: board.id, kind: 'text', content: 'a' })) as { id: string };

    const changed = (await tools.feega_board_item_update.run({ board: board.id, id: item.id, content: 'b', x: 10 })) as { content: string; x: number; link: string };
    expect(changed.link).toContain(`(feega:element/${board.id}/${item.id})`);
    await tools.feega_board_item_remove.run({ board: board.id, ids: [item.id] });

    expect(changed).toMatchObject({ content: 'b', x: 10 });
    expect(JSON.parse(await readFile(join(root, '.feega/boards', board.id, 'board.json'), 'utf8')).items ?? []).toHaveLength(0);
  });

  it('asks the editor to open the item before taking the picture', async () => {
    const { tools, shown } = await rig();

    await tools.feega_board_screenshot.run({ board: 'b', item: 'i1' });

    expect(shown[0]).toBe('/boards/show?board=b&item=i1');
    expect(shown[1]).toBe('/canvas-shot?target=board&focus=b%2Fi1');
  });

  it('sizes a frame by the width and height its code states', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

    const frame = (await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: 'export default () => <div style={{ width: 1080, height: 1350 }} />' })) as { w: number; h: number };

    expect(frame).toMatchObject({ w: 1080, h: 1350 });
  });

  it('tells the agent which framework to write a frame in', async () => {
    const { root, tools } = await rig();
    await writeFile(join(root, 'package.json'), JSON.stringify({ devDependencies: { svelte: '5' } }));

    const { frames } = (await tools.feega_board_list.run({})) as { frames: { framework: string; file: string; write: string } };

    expect(frames).toMatchObject({ framework: 'Svelte', file: '.svelte' });
    expect(frames.write).toContain('.svelte file');
  });

  it('writes plain html frames in a project of another framework', async () => {
    const { root, tools } = await rig();
    await writeFile(join(root, 'package.json'), JSON.stringify({ dependencies: { astro: '5' } }));

    const { frames } = (await tools.feega_board_list.run({})) as { frames: { file: string } };

    expect(frames.file).toBe('.html');
  });

  it('keeps an agent Svelte frame as a svelte file sized by its style', async () => {
    const { root, tools } = await rig();
    await writeFile(join(root, 'package.json'), JSON.stringify({ devDependencies: { svelte: '5' } }));
    const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

    const frame = (await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: '<div style="width: 1080px; height: 1350px"><h1>Hi</h1></div>' })) as { w: number; h: number; file: string };

    expect(frame).toMatchObject({ w: 1080, h: 1350 });
    expect(frame.file).toMatch(/\.svelte$/);
  });

  it('hands the agent a link that opens the item it just added', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Links' })) as { board: { id: string } };

    const doc = (await tools.feega_board_item_add.run({ board: board.id, kind: 'doc', content: '# Plan', name: 'Plan' })) as { id: string; link: string };
    const view = (await tools.feega_board_view_add.run({ board: board.id, route: '/', nextTo: [doc.id] })) as { id: string; link: string };

    expect(doc.link).toBe(`[Plan](feega:element/${board.id}/${doc.id})`);
    expect(view.link).toBe(`[${view.id}](feega:element/${board.id}/${view.id})`);
    expect(BOARD_INSTRUCTIONS).toContain('feega:element');
  });

  it('tells agents a poster needs large type and few words', () => {
    expect(BOARD_INSTRUCTIONS).toContain('28px');
    expect(BOARD_INSTRUCTIONS).toContain('few words');
  });

  it('keeps the name an agent gives a frame', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

    const frame = (await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: 'export default () => <div style={{ width: 100, height: 100 }} />', name: 'Pricing poster' })) as { name: string };

    expect(frame.name).toBe('Pricing poster');
  });

  it('an agent adds an app view and is told which step is held back', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Views' })) as { board: { id: string } };

    const view = (await tools.feega_board_view_add.run({ board: board.id, route: 'contact', device: 'phone', scroll: { text: 'FAQ' }, steps: [{ kind: 'click', name: 'Menu' }, { kind: 'submit', name: 'Send message' }] })) as { w: number; h: number; view: { route: string; scroll: { to: string }; steps: { label: string }[] }; notes: string[] };

    expect(view).toMatchObject({ w: 390, h: 844, view: { route: '/contact', scroll: { to: 'FAQ' } } });
    expect(view.view.steps.map((step) => step.label)).toEqual(["Click 'Menu'", "Submit 'Send message'"]);
    expect(view.notes).toEqual(["Step 2 (Submit 'Send message') submits a form: the view stops before it until the user clicks Run it."]);
  });

  it('updates one part of a view and reads it back with its notes', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Views' })) as { board: { id: string } };
    const added = (await tools.feega_board_view_add.run({ board: board.id, route: '/pricing', steps: [{ kind: 'click', name: 'Yearly' }] })) as { id: string };

    await tools.feega_board_view_update.run({ board: board.id, id: added.id, scroll: 900, device: 'desktop', name: 'Pricing yearly' });
    const read = (await tools.feega_board_read.run({ board: board.id })) as { items: { name: string; w: number; view: { scroll: { top: number }; device: string; steps: unknown[] } }[] };

    expect(read.items[0]).toMatchObject({ name: 'Pricing yearly', w: 1440, view: { scroll: { top: 900 }, device: 'desktop' } });
    expect(read.items[0].view.steps).toHaveLength(1);
  });

  it('refuses a device it does not know', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Views' })) as { board: { id: string } };

    await expect(tools.feega_board_view_add.run({ board: board.id, route: '/', device: 'watch' })).rejects.toThrow('device must be one of');
  });

  it('an agent puts a component on a board with its variants, and the item file holds them', async () => {
    const { root, tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Kit' })) as { board: { id: string } };

    const item = (await tools.feega_board_component_add.run({ board: board.id, file: 'src/Button.tsx', export: 'Button', variants: [{ name: 'Primary', props: { tone: 'primary' } }, { name: 'Ghost', props: { tone: 'ghost' } }], width: 240 })) as { id: string; kind: string; file: string };

    expect(item.kind).toBe('component');
    const saved = JSON.parse(await readFile(join(root, '.feega/boards', board.id, item.file), 'utf8'));
    expect(saved).toEqual({ file: 'src/Button.tsx', export: 'Button', area: { w: 240 }, variants: [{ name: 'Primary', props: { tone: 'primary' } }, { name: 'Ghost', props: { tone: 'ghost' } }] });
  });

  it('gives a component the area an agent asks for and says the size it took', async () => {
    const { root, tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Kit' })) as { board: { id: string } };

    const item = (await tools.feega_board_component_add.run({ board: board.id, file: 'src/Hero.tsx', export: 'Hero', width: 1280, height: 800 })) as { id: string; file: string; w: number; h: number; size: unknown };

    expect(item.size).toEqual({ width: 1280, height: 800 });
    expect([item.w, item.h]).toEqual([1280, 800]);
    expect(JSON.parse(await readFile(join(root, '.feega/boards', board.id, item.file), 'utf8')).area).toEqual({ w: 1280, h: 800 });
  });

  it('says a side that was not given hugs the component and is measured when the editor opens it', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Kit' })) as { board: { id: string } };

    const item = (await tools.feega_board_component_add.run({ board: board.id, file: 'src/Button.tsx', export: 'Button', width: 320 })) as { size: unknown };

    expect(item.size).toEqual({ width: 320, height: 'hug' });
  });

  it('changes the area of a component, and gives a side back to hugging with zero', async () => {
    const { root, tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Kit' })) as { board: { id: string } };
    const item = (await tools.feega_board_component_add.run({ board: board.id, file: 'src/Hero.tsx', export: 'Hero', width: 1280, height: 800 })) as { id: string; file: string };

    const set = (await tools.feega_board_component_set.run({ board: board.id, id: item.id, width: 0, height: 600 })) as { size: unknown; h: number };

    expect(set.size).toEqual({ width: 'hug', height: 600 });
    expect(set.h).toBe(600);
    expect(JSON.parse(await readFile(join(root, '.feega/boards', board.id, item.file), 'utf8')).area).toEqual({ h: 600 });
  });

  it('changes the variants of a component that is already on the board', async () => {
    const { root, tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Kit' })) as { board: { id: string } };
    const item = (await tools.feega_board_component_add.run({ board: board.id, file: 'src/Button.tsx', export: 'Button' })) as { id: string; file: string };

    await tools.feega_board_component_set.run({ board: board.id, id: item.id, variants: [{ name: 'Large', props: { size: 'lg' } }] });

    const saved = JSON.parse(await readFile(join(root, '.feega/boards', board.id, item.file), 'utf8'));
    expect(saved.variants).toEqual([{ name: 'Large', props: { size: 'lg' } }]);
    expect(saved.file).toBe('src/Button.tsx');
  });

  it('refuses a component outside the project and a set on an item that is not a component', async () => {
    const { tools } = await rig();
    const { board } = (await tools.feega_board_create.run({ title: 'Kit' })) as { board: { id: string } };
    const note = (await tools.feega_board_item_add.run({ board: board.id, kind: 'text', content: 'a' })) as { id: string };

    await expect(tools.feega_board_component_add.run({ board: board.id, file: '../secret.tsx', export: 'X' })).rejects.toThrow();
    await expect(tools.feega_board_component_set.run({ board: board.id, id: note.id, width: 100 })).rejects.toThrow('not a component');
  });

  describe('shapes and connectors', () => {
    const shape = (kind: string, title: string, fill: string) => JSON.stringify({ shape: kind, title, text: '', fill });
    const line = (from: string, to: string) => JSON.stringify({ from: { item: from, side: 'e' }, to: { item: to, side: 'w' }, route: 'elbow', label: 'flow', startArrow: false, endArrow: true });

    it('adds a shape and a connector through the real handler', async () => {
      const { root, tools } = await rig();
      const { board } = (await tools.feega_board_create.run({ title: 'Diagram' })) as { board: { id: string } };
      const start = (await tools.feega_board_item_add.run({ board: board.id, kind: 'shape', content: shape('rect', 'Start', 'blue') })) as { id: string; kind: string; file: string };
      const end = (await tools.feega_board_item_add.run({ board: board.id, kind: 'shape', content: shape('ellipse', 'End', 'orange') })) as { id: string };
      const connector = (await tools.feega_board_item_add.run({ board: board.id, kind: 'connector', content: line(start.id, end.id) })) as { id: string; kind: string; file: string };

      expect(start).toMatchObject({ kind: 'shape', file: `${start.id}.json` });
      expect(connector).toMatchObject({ kind: 'connector', file: `${connector.id}.json` });
      const read = (await tools.feega_board_read.run({ board: board.id })) as { items: { id: string; kind: string; content: string }[] };
      expect(read.items.map((one) => one.kind).sort()).toEqual(['connector', 'shape', 'shape']);
      expect(JSON.parse(read.items.find((one) => one.id === connector.id)!.content).from.item).toBe(start.id);
      expect(JSON.parse(await readFile(join(root, '.feega/boards', board.id, `${connector.id}.json`), 'utf8')).to.item).toBe(end.id);

      await tools.feega_board_item_update.run({ board: board.id, id: start.id, content: shape('pill', 'Start', 'green') });
      await tools.feega_board_item_update.run({ board: board.id, id: connector.id, content: line(end.id, start.id) });

      const updated = (await tools.feega_board_read.run({ board: board.id })) as { items: { id: string; content: string }[] };
      expect(JSON.parse(updated.items.find((one) => one.id === start.id)!.content)).toMatchObject({ shape: 'pill', fill: 'green' });
      expect(JSON.parse(updated.items.find((one) => one.id === connector.id)!.content).from.item).toBe(end.id);
    });

    it('answers bad shape and connector content with what to fix', async () => {
      const { tools } = await rig();
      const { board } = (await tools.feega_board_create.run({ title: 'Diagram' })) as { board: { id: string } };
      const start = (await tools.feega_board_item_add.run({ board: board.id, kind: 'shape', content: shape('rect', 'Start', 'grey') })) as { id: string };

      await expect(tools.feega_board_item_add.run({ board: board.id, kind: 'shape', content: '{"shape":"blob"}' })).rejects.toThrow(/rect/);
      await expect(tools.feega_board_item_add.run({ board: board.id, kind: 'shape', content: '{"shape":"rect","fill":"pink"}' })).rejects.toThrow(/grey/);
      await expect(tools.feega_board_item_add.run({ board: board.id, kind: 'connector', content: '{"route":"curvy"}' })).rejects.toThrow(/elbow/);
      await expect(tools.feega_board_item_update.run({ board: board.id, id: start.id, content: '{"shape":"blob"}' })).rejects.toThrow(/rect/);
      await expect(tools.feega_board_item_update.run({ board: board.id, id: start.id, content: '{"shape":"table","fill":"grey","title":"Start","text":"","rows":[1]}' })).rejects.toThrow();
    });
  });

  describe('facts measured in the rendered frame', () => {
    const POSTER = 'export default () => <div style={{ width: 1080, height: 1350 }}><p style={{ fontSize: 18 }}>Small</p></div>';
    const measured = JSON.stringify({ ok: true, width: 1080, height: 1350, facts: [{ kind: 'small-text', text: 'Small', fontPx: 18, minPx: 24 }] });

    it('lists them in the answer when an agent saves a frame', async () => {
      const { tools, shown } = await rig(measured);
      const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

      const frame = (await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: POSTER })) as { facts: unknown[] };

      expect(frame.facts).toEqual([{ kind: 'small-text', text: 'Small', fontPx: 18, minPx: 24 }]);
      expect(shown.some((path) => path.startsWith('/canvas-shot?') && path.includes('facts=1') && path.includes('focus=posters%2Fframe'))).toBe(true);
    });

    it('lists them again when the frame is updated', async () => {
      const { tools } = await rig(measured);
      const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };
      const { id } = (await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: POSTER })) as { id: string };

      const again = (await tools.feega_board_item_update.run({ board: board.id, id, content: POSTER })) as { facts: unknown[] };

      expect(again.facts).toHaveLength(1);
    });

    it('answers an empty list when nothing is wrong', async () => {
      const { tools } = await rig(JSON.stringify({ ok: true, width: 1080, height: 1350, facts: [] }));
      const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

      expect(((await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: POSTER })) as { facts: unknown[] }).facts).toEqual([]);
    });

    it('says why it could not measure instead of inventing facts', async () => {
      const { tools } = await rig(JSON.stringify({ ok: false, reason: 'Start the app to measure this frame' }));
      const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

      const frame = (await tools.feega_board_item_add.run({ board: board.id, kind: 'frame', content: POSTER })) as { facts?: unknown; notMeasured: string };

      expect(frame.facts).toBeUndefined();
      expect(frame.notMeasured).toBe('Start the app to measure this frame');
    });

    it('adds nothing for items that are not frames', async () => {
      const { tools, shown } = await rig(measured);
      const { board } = (await tools.feega_board_create.run({ title: 'Posters' })) as { board: { id: string } };

      const note = (await tools.feega_board_item_add.run({ board: board.id, kind: 'text', content: 'hi' })) as Record<string, unknown>;

      expect('facts' in note || 'notMeasured' in note).toBe(false);
      expect(shown).toEqual([]);
    });
  });
});
