import { describe, expect, it } from 'vitest';
import { AgentAsk, ToHost } from '../messages';
import { answerAsk } from './agent-ask';

import type { ChangeRow } from '../messages';
import { CanvasTarget, type CanvasShotAsk } from '../agents/canvas-shot';

const row: ChangeRow = { id: 1, at: 'src/App.svelte:4:2', prop: 'color', value: 'red', scope: 'element', files: ['src/App.svelte'], time: 1 };

const deps = (png: string | null, text: string | null, changes: ChangeRow[] = []) => {
  const captured: boolean[] = [];
  const files: unknown[] = [];
  const asked: CanvasShotAsk[] = [];
  return { captured, files, asked, deps: { capture: async (selection: boolean) => (captured.push(selection), png), context: () => text, changes: () => changes, file: async (op: AgentAsk, args: unknown) => (files.push([op, args]), { text: 'from the host', error: null }), sources: async (selectors: string[]) => Object.fromEntries(selectors.map((one) => [one, `src/${one}.svelte:1:1`])), canvasShot: async (ask: CanvasShotAsk) => (asked.push(ask), { png: 'CANVAS', note: null }), replayFlow: async (slug: string) => ({ failure: slug === 'broken' ? { index: 1, reason: 'Element not found' } : null, error: null }) } };
};

describe('answering the agent from the panel', () => {
  it('answers a screenshot ask with the picture of the tab', async () => {
    const { deps: d, captured } = deps('iVBORw0K', 'ctx');

    expect(await answerAsk({ id: 3, ask: AgentAsk.Screenshot, selection: false }, d)).toEqual({ kind: ToHost.AgentAnswer, id: 3, png: 'iVBORw0K', text: null });
    expect(captured).toEqual([false]);
  });

  it('crops to the selection when the agent asked for it', async () => {
    const { deps: d, captured } = deps('iVBORw0K', null);

    await answerAsk({ id: 4, ask: AgentAsk.Screenshot, selection: true }, d);

    expect(captured).toEqual([true]);
  });

  it('answers a context ask with the block the composer shows', async () => {
    const { deps: d, captured } = deps(null, 'Feega page\npage: /');

    expect(await answerAsk({ id: 5, ask: AgentAsk.Context, selection: false }, d)).toEqual({ kind: ToHost.AgentAnswer, id: 5, png: null, text: 'Feega page\npage: /' });
    expect(captured).toEqual([]);
  });

  it('answers with nothing when the tab cannot be drawn', async () => {
    const { deps: d } = deps(null, null);

    expect(await answerAsk({ id: 6, ask: AgentAsk.Screenshot, selection: false }, d)).toEqual({ kind: ToHost.AgentAnswer, id: 6, png: null, text: null });
  });

  it('answers a changes ask with the rows of the Changes tab', async () => {
    const { deps: d } = deps(null, null, [row]);

    const answer = await answerAsk({ id: 7, ask: AgentAsk.Changes, selection: false }, d);

    expect(answer).toMatchObject({ kind: ToHost.AgentAnswer, id: 7, png: null });
    expect(JSON.parse((answer as { text: string }).text)).toEqual([row]);
  });

  it('answers a changes ask with nothing when the tab is empty', async () => {
    const { deps: d } = deps(null, null, []);

    expect(await answerAsk({ id: 8, ask: AgentAsk.Changes, selection: false }, d)).toEqual({ kind: ToHost.AgentAnswer, id: 8, png: null, text: null });
  });

  it('answers a design sources ask with the file and line of each selector', async () => {
    const { deps: d } = deps(null, null);

    const answer = await answerAsk({ id: 9, ask: AgentAsk.Sources, selection: false, selectors: ['h1', 'nav'] }, d);

    expect(JSON.parse((answer as { text: string }).text)).toEqual({ h1: 'src/h1.svelte:1:1', nav: 'src/nav.svelte:1:1' });
  });

  it('hands a file question to the host and answers with what the host said', async () => {
    const { deps: d, files } = deps(null, null);

    const answer = await answerAsk({ id: 7, ask: AgentAsk.Write, selection: false, file: { path: 'src/a.ts', content: 'x' } }, d);

    expect(files).toEqual([[AgentAsk.Write, { path: 'src/a.ts', content: 'x' }]]);
    expect(answer).toEqual({ kind: ToHost.AgentAnswer, id: 7, png: null, text: 'from the host' });
  });

  it('carries the reason the host refused a file', async () => {
    const { deps: d } = deps(null, null);
    d.file = async () => ({ text: null, error: 'no such file' });

    expect(await answerAsk({ id: 8, ask: AgentAsk.Read, selection: false, file: { path: 'a.ts' } }, d)).toEqual({ kind: ToHost.AgentAnswer, id: 8, png: null, text: null, error: 'no such file' });
  });

  it('refuses a file question that names no file', async () => {
    const { deps: d, files } = deps(null, null);

    expect(await answerAsk({ id: 9, ask: AgentAsk.Read, selection: false }, d)).toMatchObject({ error: expect.any(String) });
    expect(files).toEqual([]);
  });

  it('answers a canvas ask with the picture drawn off screen', async () => {
    const { deps: d, asked, captured } = deps(null, null);

    const answer = await answerAsk({ id: 9, ask: AgentAsk.CanvasShot, selection: false, canvas: { target: CanvasTarget.Flows, focus: '/about' } }, d);

    expect(answer).toEqual({ kind: ToHost.AgentAnswer, id: 9, png: 'CANVAS', text: null });
    expect(asked).toEqual([{ target: CanvasTarget.Flows, focus: '/about' }]);
    expect(captured).toEqual([]);
  });

  it('answers a replay ask with the report of the replay', async () => {
    const { deps: d } = deps(null, null);

    const answer = await answerAsk({ id: 10, ask: AgentAsk.ReplayFlow, selection: false, flow: 'broken' }, d);

    expect(answer).toEqual({ kind: ToHost.AgentAnswer, id: 10, png: null, text: JSON.stringify({ failure: { index: 1, reason: 'Element not found' }, error: null }) });
  });

  it('refuses a replay ask that names no flow', async () => {
    const { deps: d } = deps(null, null);

    expect(await answerAsk({ id: 11, ask: AgentAsk.ReplayFlow, selection: false }, d)).toMatchObject({ id: 11, error: 'The question names no flow.' });
  });
});
