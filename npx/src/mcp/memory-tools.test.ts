import { describe, expect, it } from 'vitest';
import { memoryTools } from './memory-tools';

type Call = { path: string; body?: unknown };

function rig(reply: Record<string, unknown>, chat: string | null = 'chat-1') {
  const calls: Call[] = [];
  const tools = memoryTools(async (path, _project, body) => (calls.push({ path, body }), reply), chat ?? undefined);

  return { calls, tools };
}

const SAVED = { outcome: 'applied', note: 'Saved.' };

describe('feega_memory_remember', () => {
  it('sends the note for the chat and returns the outcome', async () => {
    const { tools, calls } = rig(SAVED);

    const out = await tools.feega_memory_remember.run({ scope: 'shared', text: 'ships on Fridays' });

    expect(calls).toEqual([{ path: '/memory/write', body: { chat: 'chat-1', scope: 'shared', action: 'remember', text: 'ships on Fridays' } }]);
    expect(out).toEqual(SAVED);
  });

  it('writes the memory of the agent unless told otherwise', async () => {
    const { tools, calls } = rig(SAVED);

    await tools.feega_memory_remember.run({ text: 'prefers 8px' });

    expect(calls[0].body).toMatchObject({ scope: 'agent' });
  });

  it('works only inside a Feega agent chat', async () => {
    const { tools, calls } = rig(SAVED, null);

    await expect(tools.feega_memory_remember.run({ text: 'x' })).rejects.toThrow('only inside a Feega agent chat');
    expect(calls).toEqual([]);
  });
});

describe('feega_memory_update and feega_memory_forget', () => {
  it('find the note by some of its words', async () => {
    const { tools, calls } = rig(SAVED);

    await tools.feega_memory_update.run({ match: 'fridays', text: 'ships on Thursdays' });
    await tools.feega_memory_forget.run({ scope: 'shared', match: 'thursdays' });

    expect(calls.map((call) => call.body)).toEqual([
      { chat: 'chat-1', scope: 'agent', action: 'update', match: 'fridays', text: 'ships on Thursdays' },
      { chat: 'chat-1', scope: 'shared', action: 'forget', match: 'thursdays' }
    ]);
  });

  it('turns the reason of a refusal into an error, so the agent reads why', async () => {
    const { tools } = rig({ outcome: 'refused', note: 'The user wrote or edited that note.' });

    await expect(tools.feega_memory_forget.run({ match: 'x' })).rejects.toThrow('The user wrote or edited that note.');
  });
});

describe('feega_memory_list', () => {
  it('lists the notes of a scope', async () => {
    const { tools, calls } = rig({ file: '.feega/MEMORY.md', notes: ['a'] });

    const out = await tools.feega_memory_list.run({ scope: 'shared' });

    expect(calls).toEqual([{ path: '/memory/list?chat=chat-1&scope=shared' }]);
    expect(out).toEqual({ file: '.feega/MEMORY.md', notes: ['a'] });
  });
});

describe('what a waiting approval tells the agent', () => {
  it('returns the note as it is, not as an error', async () => {
    const { tools } = rig({ outcome: 'pending', note: 'Waiting for the user to approve it in Feega. Carry on without it.' });

    expect(await tools.feega_memory_remember.run({ text: 'x' })).toMatchObject({ outcome: 'pending' });
  });
});

describe('feega_memory_search', () => {
  it('searches the past chats of the project and returns where to read each one', async () => {
    const hit = { id: 'c1', title: 'Hero', archived: true, file: '.feega/chats/c1.jsonl', line: 2, snippet: 'the hero' };
    const { tools, calls } = rig({ chats: [hit] });

    const out = await tools.feega_memory_search.run({ query: 'hero shadow', limit: 5 });

    expect(calls).toEqual([{ path: '/memory/search?q=hero+shadow&limit=5' }]);
    expect(out).toEqual({ chats: [hit] });
  });

  it('turns the reason of a refusal into an error', async () => {
    const { tools } = rig({ error: 'Searching chats needs some words in q.' });

    await expect(tools.feega_memory_search.run({ query: ' ' })).rejects.toThrow('needs some words');
  });
});
