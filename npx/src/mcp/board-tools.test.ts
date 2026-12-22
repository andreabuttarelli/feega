import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOARD_INSTRUCTIONS, boardTools } from './board-tools';

async function rig() {
  const root = await mkdtemp(join(tmpdir(), 'boards-mcp-'));
  const shown: string[] = [];
  const tools = boardTools(async (path) => (path === '/root' ? { root } : (shown.push(path), { png: 'AAAA' })), root);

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

    const changed = (await tools.feega_board_item_update.run({ board: board.id, id: item.id, content: 'b', x: 10 })) as { content: string; x: number };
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
});
