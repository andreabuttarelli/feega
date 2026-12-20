import { describe, expect, it } from 'vitest';
import { ToolStatus, type DiffView } from './agent-session';
import { HANDOFF_BUDGET, handoffPrompt } from './handoff';
import { ItemKind, PeerKind, type Item } from './transcript';

const user = (text: string): Item => ({ kind: ItemKind.User, text, context: null });
const agent = (text: string): Item => ({ kind: ItemKind.Agent, text });
const tool = (title: string, kind = 'edit', status = ToolStatus.Done, diffs: DiffView[] = []): Item => ({ kind: ItemKind.Tool, tool: { id: title, title, kind, status, diffs } });
const error = (text: string): Item => ({ kind: ItemKind.Error, text });
const peer = (name: string, text: string): Item => ({ kind: ItemKind.Peer, from: { slug: name.toLowerCase(), name, provider: 'claude' }, peer: PeerKind.Message, text });
const TRANSCRIPT = '.feega/chats/chat-1.jsonl';

const summary = (items: Item[]) => handoffPrompt('Claude Code', items, TRANSCRIPT)!;

describe('what the summary keeps', () => {
  it('is empty when there is nothing to carry over', () => {
    expect(handoffPrompt('Claude Code', [], TRANSCRIPT)).toBeNull();
  });

  it('names who the chat was with and where the raw transcript is', () => {
    const out = summary([user('hello')]);

    expect(out).toContain('Claude Code');
    expect(out).toContain(TRANSCRIPT);
  });

  it('keeps the tool calls with their arguments and how they ended', () => {
    const out = summary([user('fix it'), tool('Edit src/app.css'), tool('Run npm test', 'execute', ToolStatus.Failed)]);

    expect(out).toContain('Edit src/app.css');
    expect(out).toMatch(/Run npm test.*failed/);
  });

  it('keeps the files of a diff and what changed in them', () => {
    const diff: DiffView = { path: 'src/app.css', before: 'a\nb\nc', after: 'a\nB\nc\nd' };

    const out = summary([user('fix it'), tool('Edit src/app.css', 'edit', ToolStatus.Done, [diff])]);

    expect(out).toContain('src/app.css');
    expect(out).toContain('+2 -1');
    expect(out).toContain('B');
  });

  it('says a file is new instead of listing its lines', () => {
    const out = summary([tool('Write a.ts', 'edit', ToolStatus.Done, [{ path: 'a.ts', before: null, after: 'x\ny\nz' }])]);

    expect(out).toMatch(/a\.ts.*new file, 3 lines/);
  });

  it('keeps an error verbatim with its first lines and says how many it left out', () => {
    const lines = Array.from({ length: 12 }, (_, i) => `line ${i + 1} of the stack`);

    const out = summary([user('go'), error(lines.join('\n'))]);

    expect(out).toContain('line 1 of the stack');
    expect(out).toContain('line 6 of the stack');
    expect(out).not.toContain('line 12 of the stack');
    expect(out).toMatch(/\+6 more lines/);
  });

  it('keeps what a teammate said', () => {
    const out = summary([user('ask growth'), peer('Growth', 'the pricing page loses 40 percent')]);

    expect(out).toMatch(/Growth.*the pricing page loses 40 percent/);
  });

  it('keeps the decisions: what the user allowed or refused, and the plan', () => {
    const items: Item[] = [
      user('go'),
      { kind: ItemKind.Permission, id: 'p1', tool: { id: 't', title: 'Run rm -rf build', kind: 'execute', status: ToolStatus.Pending, diffs: [] }, options: [], answer: 'Reject' },
      { kind: ItemKind.Plan, entries: [{ content: 'rewrite hero', status: 'completed' }, { content: 'ship', status: 'pending' }] }
    ];

    const out = summary(items);

    expect(out).toMatch(/Decision.*Run rm -rf build.*Reject/);
    expect(out).toMatch(/Plan.*rewrite hero.*ship/);
  });

  it('leaves out the private thinking, which stays in the transcript', () => {
    expect(summary([user('go'), { kind: ItemKind.Thought, text: 'secret musing' }])).not.toContain('secret musing');
  });
});

describe('long turns', () => {
  it('keeps the start and the end of a long answer and points to the transcript line, instead of cutting it', () => {
    const long = `START ${'x'.repeat(3000)} END`;

    const out = summary([user('go'), agent(long)]);

    expect(out).toContain('START');
    expect(out).toContain('END');
    expect(out).toMatch(/characters left out/);
    expect(out).toContain('#2');
  });

  it('keeps a turn that fits whole, past the old 800 characters', () => {
    const text = `${'y'.repeat(1000)} THE END`;

    expect(summary([agent(text)])).toContain(text);
  });
});

describe('a long chat', () => {
  const chat = (turns: number): Item[] =>
    Array.from({ length: turns }, (_, i): Item[] => [user(`question ${i} ${'q'.repeat(300)}`), tool(`Edit file-${i}.css`, 'edit', ToolStatus.Done, [{ path: `file-${i}.css`, before: 'a', after: 'b' }]), agent(`answer ${i} ${'a'.repeat(600)}`)]).flat();

  it('stays within the budget', () => {
    expect(summary(chat(300)).length).toBeLessThanOrEqual(HANDOFF_BUDGET);
  });

  it('keeps the newest turns in full', () => {
    const out = summary(chat(300));

    expect(out).toContain('answer 299');
    expect(out).not.toContain('answer 0 ');
  });

  it('still lists the files changed, the errors, the peers and the decisions of the turns it compacted', () => {
    const items = [error('Build failed: the very first error\nsecond line'), peer('Growth', 'early advice from growth'), { kind: ItemKind.Permission, id: 'p', tool: { id: 'x', title: 'Run deploy', kind: 'execute', status: ToolStatus.Pending, diffs: [] }, options: [], answer: 'Allow' } satisfies Item, ...chat(300)];

    const out = summary(items);

    expect(out).toContain('file-0.css');
    expect(out).toContain('Build failed: the very first error');
    expect(out).toContain('early advice from growth');
    expect(out).toMatch(/Run deploy.*Allow/);
    expect(out).toContain('#1');
  });
});
