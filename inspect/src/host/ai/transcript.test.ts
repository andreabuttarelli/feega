import { describe, expect, it } from 'vitest';
import { AgentEventKind, INTERRUPTED_LINE, ToolStatus, type ToolView } from './agent-session';
import { MessageOrigin } from '../../messages';
import { ItemKind, answered, heard, reopened, said, type Item } from './transcript';

const tool = (status: ToolStatus, title = 'Edit a.ts'): ToolView => ({ id: 't1', title, kind: 'edit', status, diffs: [] });

describe('the chat transcript', () => {
  it('joins streamed text chunks into one agent message', () => {
    const items = [{ kind: AgentEventKind.Text, text: 'Hel' }, { kind: AgentEventKind.Text, text: 'lo' }].reduce<Item[]>((all, event) => heard(all, event as never), []);

    expect(items).toEqual([{ kind: ItemKind.Agent, text: 'Hello' }]);
  });

  it('drops the raw error of the agent when Feega says it plainly', () => {
    const raw = 'API Error: Connection refused (ECONNREFUSED)';
    const plain = 'Claude Code could not reach the network.';
    const failing = (text: string, covers?: true) => heard(heard([], { kind: AgentEventKind.Text, text }), { kind: AgentEventKind.Failed, reason: covers ? plain : raw, covers });

    expect(failing(raw, true)).toEqual([{ kind: ItemKind.Error, text: plain }]);
    expect(failing(`Saving the flow.\n\n${raw}`, true)).toEqual([{ kind: ItemKind.Agent, text: 'Saving the flow.' }, { kind: ItemKind.Error, text: plain }]);
    expect(failing(raw)).toEqual([{ kind: ItemKind.Agent, text: raw }, { kind: ItemKind.Error, text: raw }]);
    expect(failing('The button is done.', true)[0]).toEqual({ kind: ItemKind.Agent, text: 'The button is done.' });
  });

  it('starts a new message after a tool call', () => {
    let items = heard([], { kind: AgentEventKind.Text, text: 'a' });
    items = heard(items, { kind: AgentEventKind.Tool, tool: tool(ToolStatus.Running) });
    items = heard(items, { kind: AgentEventKind.Text, text: 'b' });

    expect(items.map((i) => i.kind)).toEqual([ItemKind.Agent, ItemKind.Tool, ItemKind.Agent]);
  });

  it('updates a tool card in place instead of adding one', () => {
    let items = heard([], { kind: AgentEventKind.Tool, tool: tool(ToolStatus.Running) });
    items = heard(items, { kind: AgentEventKind.Tool, tool: tool(ToolStatus.Done) });

    expect(items).toEqual([{ kind: ItemKind.Tool, tool: tool(ToolStatus.Done) }]);
  });

  it('keeps one plan and replaces it as it changes', () => {
    let items = heard([], { kind: AgentEventKind.Plan, entries: [{ content: 'a', status: 'pending' }] });
    items = heard(items, { kind: AgentEventKind.Plan, entries: [{ content: 'a', status: 'completed' }] });

    expect(items).toEqual([{ kind: ItemKind.Plan, entries: [{ content: 'a', status: 'completed' }] }]);
  });

  it('keeps a permission request until it is answered, then drops it', () => {
    let items = heard([], { kind: AgentEventKind.Permission, id: '1', tool: tool(ToolStatus.Pending), options: [{ id: 'allow', name: 'Allow', allows: true }] });

    expect(items[0]).toMatchObject({ kind: ItemKind.Permission, id: '1' });
    expect(answered(items, '1', 'Allow')).toEqual([]);
  });

  it('leaves the other requests when one is answered', () => {
    let items = heard([], { kind: AgentEventKind.Permission, id: '1', tool: tool(ToolStatus.Pending), options: [] });
    items = heard(items, { kind: AgentEventKind.Permission, id: '2', tool: { ...tool(ToolStatus.Pending), id: 't2' }, options: [] });

    expect(answered(items, '1', 'Allow').map((i) => i.kind === ItemKind.Permission && i.id)).toEqual(['2']);
  });

  it('folds the tool card into its permission request', () => {
    let items = heard([], { kind: AgentEventKind.Tool, tool: tool(ToolStatus.Pending) });
    items = heard(items, { kind: AgentEventKind.Permission, id: '1', tool: tool(ToolStatus.Pending), options: [] });

    expect(items.map((i) => i.kind)).toEqual([ItemKind.Permission]);
  });

  it('shows a failure as an error line', () => {
    expect(heard([], { kind: AgentEventKind.Failed, reason: 'boom' })).toEqual([{ kind: ItemKind.Error, text: 'boom' }]);
  });

  it('collapses repeated identical error lines into one', () => {
    let items = heard([], { kind: AgentEventKind.Failed, reason: 'the agent supervisor stopped' });
    items = heard(items, { kind: AgentEventKind.Failed, reason: 'the agent supervisor stopped' });
    items = heard(items, { kind: AgentEventKind.Failed, reason: 'the agent supervisor stopped' });

    expect(items).toEqual([{ kind: ItemKind.Error, text: 'the agent supervisor stopped' }]);
  });

  it('drops a question nobody answered when the turn is stopped', () => {
    const asked = heard([], { kind: AgentEventKind.Permission, id: 'p1', tool: { id: 't1', title: 'Run', status: ToolStatus.Pending } as ToolView, options: [] });

    expect(heard(asked, { kind: AgentEventKind.Done, reason: 'cancelled' })).toEqual([{ kind: ItemKind.Note, text: 'Stopped' }]);
  });

  it('notes a cancelled turn and ignores a normal end', () => {
    expect(heard([], { kind: AgentEventKind.Done, reason: 'end_turn' })).toEqual([]);
    expect(heard([], { kind: AgentEventKind.Done, reason: 'cancelled' })).toEqual([{ kind: ItemKind.Note, text: 'Stopped' }]);
  });

  it('adds what the user said with the context it carried', () => {
    expect(said([], 'fix it', 'src/a.ts:1:1')).toEqual([{ kind: ItemKind.User, text: 'fix it', context: 'src/a.ts:1:1', images: [] }]);
  });

  it('keeps references to the images the user attached, never their data', () => {
    const images = [{ hash: 'a'.repeat(64), mimeType: 'image/png' }];

    expect(said([], 'see', null, images)).toEqual([{ kind: ItemKind.User, text: 'see', context: null, images }]);
  });
});

describe('who wrote a message', () => {
  it('marks a message Feega wrote, with its task card', () => {
    const task = { title: 'Fixing 1 problem on /', rows: [], queued: 0 };

    expect(said([], 'Fix it', null, [], { origin: MessageOrigin.Feega, task })).toEqual([{ kind: ItemKind.User, text: 'Fix it', context: null, images: [], origin: MessageOrigin.Feega, task }]);
  });

  it('leaves the origin off an ordinary message, so old transcripts read as the user\'s', () => {
    expect(said([], 'hi', null)[0]).not.toHaveProperty('origin');
  });
});

const STOPPED: Item = { kind: ItemKind.Error, text: 'the agent supervisor stopped' };
const asked: Item = { kind: ItemKind.User, text: 'fix it', context: null };
const replied: Item = { kind: ItemKind.Agent, text: 'done' };
const good: Item[] = [asked, replied, { kind: ItemKind.Tool, tool: tool(ToolStatus.Done) }];

describe('a saved chat that is opened again', () => {
  it('drops the supervisor errors an idle chat collected, all 39 of them', () => {
    const saved = [...good, ...Array.from({ length: 39 }, () => STOPPED)];

    expect(reopened(saved)).toEqual(good);
  });

  it('drops one in the middle and keeps the messages around it, in order', () => {
    const later: Item = { kind: ItemKind.Agent, text: 'later' };

    expect(reopened([...good, STOPPED, asked, later])).toEqual([...good, asked, later]);
  });

  it('shows one plain line, never the word supervisor, for a turn cut halfway', () => {
    const cut = [asked, { kind: ItemKind.Tool, tool: tool(ToolStatus.Running) } as Item, STOPPED, STOPPED];

    const items = reopened(cut);

    expect(items).toEqual([asked, cut[1], { kind: ItemKind.Error, text: INTERRUPTED_LINE }]);
    expect(JSON.stringify(items)).not.toMatch(/supervisor/i);
  });

  it('shows the interrupted line for a turn that never got an answer', () => {
    expect(reopened([asked, STOPPED])).toEqual([asked, { kind: ItemKind.Error, text: INTERRUPTED_LINE }]);
  });

  it('leaves every other error and the chat itself alone', () => {
    const other: Item = { kind: ItemKind.Error, text: 'boom' };
    const items = [...good, other, other];

    expect(reopened(items)).toEqual(items);
  });

  it('gives the same items when applied again', () => {
    const once = reopened([asked, STOPPED, STOPPED]);

    expect(reopened(once)).toEqual(once);
  });
});
