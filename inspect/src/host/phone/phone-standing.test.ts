import { describe, expect, it } from 'vitest';
import { phoneHears, phoneMayHear, phoneMaySay, phoneSays } from './phone-standing';

const PNG_DATA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');
const PICTURE = { mimeType: 'image/png', data: PNG_DATA };
const HASH = 'a'.repeat(64);

const CHAT_SCREENS_SAY = ['ai-list', 'ai-start', 'ai-adopt', 'ai-open', 'ai-send', 'ai-cancel', 'ai-queue-remove', 'ai-answer', 'ai-retry', 'settings-ask', 'setting', 'ai-queue-edit', 'files-find', 'boards', 'import-list', 'import-session', 'ai-rename', 'ai-delete', 'ai-image-get'];
const CHAT_SCREENS_HEAR = ['ai-chats', 'ai-chat', 'ai-event', 'ai-state', 'ai-queue', 'settings', 'subagents', 'files-found', 'boards-reply', 'import-sessions', 'import-result', 'message-refused', 'ai-image-data'];

describe('what the phone chat screens may send and receive', () => {
  it.each(CHAT_SCREENS_SAY)('lets the phone say %s', (kind) => {
    expect(phoneMaySay(kind)).toBe(true);
  });

  it.each(CHAT_SCREENS_HEAR)('lets the phone hear %s', (kind) => {
    expect(phoneMayHear(kind)).toBe(true);
  });

  it('keeps the editor out of reach', () => {
    expect(phoneMaySay('write-file')).toBe(false);
    expect(phoneMaySay('import-text')).toBe(false);
  });
});

describe('what a phone may change in the settings', () => {
  it('changes the chat detail', () => {
    const message = { kind: 'setting', key: 'feegaInspect.chatDetail', value: 'full' };

    expect(phoneSays(message)).toEqual(message);
  });

  it.each(['feegaInspect.aiPermissions', 'feegaInspect.devCommand', 'feegaInspect.relayUrl', 'feegaInspect.telemetry', 'feega.agents.keepRunning', 'nope'])('refuses to change %s', (key) => {
    expect(phoneSays({ kind: 'setting', key, value: 'allow' })).toBeNull();
  });

  it('refuses a chat detail value that is not a level', () => {
    expect(phoneSays({ kind: 'setting', key: 'feegaInspect.chatDetail', value: 'rm -rf' })).toBeNull();
    expect(phoneSays({ kind: 'setting', key: 'feegaInspect.chatDetail', value: true })).toBeNull();
  });

  it('drops fields the setting message does not define', () => {
    expect(phoneSays({ kind: 'setting', key: 'feegaInspect.chatDetail', value: 'steps', extra: 1 })).toEqual({ kind: 'setting', key: 'feegaInspect.chatDetail', value: 'steps' });
  });
});

describe('what a phone may read of the settings', () => {
  const settings = { kind: 'settings', values: { 'feegaInspect.chatDetail': 'full', 'feegaInspect.aiPermissions': 'allow', 'feegaInspect.devCommand': 'npm run dev', 'feegaInspect.relayUrl': 'https://x' }, facts: { version: '1', framework: 'svelte', styling: 'css' } };

  it('sends the readable values only, and no facts', () => {
    const text = phoneHears(JSON.stringify(settings));

    expect(JSON.parse(text!)).toEqual({ kind: 'settings', values: { 'feegaInspect.chatDetail': 'full' } });
  });

  it('sends empty values for a settings message with none', () => {
    expect(phoneHears('{"kind":"settings"}')).toBe('{"kind":"settings","values":{}}');
  });

  it('passes other allowed messages as they are', () => {
    const text = '{"kind":"ai-chats","chats":[]}';

    expect(phoneHears(text)).toBe(text);
  });

  it('sends nothing for a kind off the list or text that is not a message', () => {
    expect(phoneHears('{"kind":"files-changed"}')).toBeNull();
    expect(phoneHears('nope')).toBeNull();
  });
});

describe('what a phone message may carry', () => {
  const send = (extra: Record<string, unknown>) => phoneSays({ kind: 'ai-send', text: 'look', context: null, images: [], ...extra });

  it('attaches project files by relative path', () => {
    expect(send({ files: [{ name: 'a.ts', path: 'src/a.ts' }] })).toEqual({ kind: 'ai-send', text: 'look', context: null, images: [], files: [{ name: 'a.ts', path: 'src/a.ts' }] });
  });

  it.each(['/etc/passwd', '/Users/x/.ssh/id_rsa', '../secrets/k', 'src/../../k', 'C:/x'])('refuses a file at %s', (path) => {
    expect(send({ files: [{ name: 'k', path }] })).toBeNull();
  });

  it.each(['.env', '.env.local', 'app/.env.production', 'keys/server.pem', 'id_rsa', '.ssh/config', '.aws/credentials', '.npmrc', 'a/b.key', '.git/config'])('refuses the secret file %s', (path) => {
    expect(send({ files: [{ name: 'k', path }] })).toBeNull();
  });

  it('refuses files that carry their own data', () => {
    expect(send({ files: [{ name: 'a.bin', data: 'AAAA' }] })).toBeNull();
  });

  it('allows at most ten files', () => {
    const files = Array.from({ length: 11 }, (_, n) => ({ name: `f${n}`, path: `f${n}` }));

    expect(send({ files })).toBeNull();
    expect(send({ files: files.slice(0, 10) })).not.toBeNull();
  });

  it('sends pictures to a chat', () => {
    expect(send({ chat: 'c1', images: [PICTURE] })).toEqual({ kind: 'ai-send', text: 'look', context: null, images: [PICTURE], chat: 'c1' });
  });

  it('refuses pictures with no chat to go to', () => {
    expect(send({ images: [PICTURE] })).toBeNull();
    expect(send({ chat: '../x', images: [PICTURE] })).toBeNull();
  });

  it('refuses a picture that is only declared an image', () => {
    expect(send({ chat: 'c1', images: [{ mimeType: 'image/png', data: Buffer.from('<svg/>').toString('base64') }] })).toBeNull();
  });

  it('refuses a picture that names a path', () => {
    expect(send({ chat: 'c1', images: [{ ...PICTURE, path: '/etc/passwd' }] })).toBeNull();
  });

  it('refuses six pictures', () => {
    expect(send({ chat: 'c1', images: Array.from({ length: 6 }, () => PICTURE) })).toBeNull();
  });

  it('keeps text and context short', () => {
    expect(send({ text: 'x'.repeat(100_001) })).toBeNull();
    expect(send({ context: 'x'.repeat(20_001) })).toBeNull();
  });

  it('drops a via the phone claims for itself', () => {
    expect(send({ via: 'desktop' })).not.toHaveProperty('via');
  });

  it('does not let the phone pose as Feega or hand the chat a task card', () => {
    const sent = phoneSays({ kind: 'ai-send', text: 'hi', context: null, images: [], origin: 'feega', task: { title: 't', rows: [], queued: 0 } });

    expect(sent).toEqual({ kind: 'ai-send', text: 'hi', context: null, images: [] });
  });

  it('refuses a send with no text', () => {
    expect(phoneSays({ kind: 'ai-send', text: 5, context: null, images: [] })).toBeNull();
  });

  it.each(['ai-open', 'ai-answer', 'ai-queue-remove', 'proposal-accept', 'proposal-discard', 'agent-run-approve', 'agent-run-reject'])('refuses %s with an id that is not text', (kind) => {
    expect(phoneSays({ kind, id: { $ne: 1 }, chat: ['x'], optionId: null })).toBeNull();
  });

  it('refuses a chat id that is not text', () => {
    expect(phoneSays({ kind: 'ai-cancel', chat: { a: 1 } })).toBeNull();
    expect(phoneSays({ kind: 'ai-cancel', chat: 'c1' })).toEqual({ kind: 'ai-cancel', chat: 'c1' });
  });
});

describe('what a phone may do with agents, models and approvals', () => {
  it('starts a chat with a known provider and a team agent', () => {
    const message = { kind: 'ai-send', text: 'hi', context: null, images: [], run: 'codex', slug: 'designer' };

    expect(phoneSays(message)).toEqual(message);
  });

  it('refuses to start a chat with a provider the host does not know', () => {
    expect(phoneSays({ kind: 'ai-send', text: 'hi', context: null, images: [], run: '../../bin/sh' })).toBeNull();
  });

  it.each(['../x', 'A B', '', 'a/b'])('refuses the team agent slug %j', (slug) => {
    expect(phoneSays({ kind: 'ai-send', text: 'hi', context: null, images: [], run: 'claude', slug })).toBeNull();
    expect(phoneSays({ kind: 'agent-state-set', slug, state: 'off' })).toBeNull();
  });

  it.each(['ask', 'edits', 'auto'])('sets the approvals policy to %s', (policy) => {
    expect(phoneSays({ kind: 'ai-policy', policy })).toEqual({ kind: 'ai-policy', policy });
  });

  it.each(['', 'allow', 'none', 3, null, { a: 1 }])('refuses the approvals policy %j', (policy) => {
    expect(phoneSays({ kind: 'ai-policy', policy })).toBeNull();
  });

  it.each(['active', 'hidden', 'off'])('sets a team agent to %s', (state) => {
    expect(phoneSays({ kind: 'agent-state-set', slug: 'designer', state })).toEqual({ kind: 'agent-state-set', slug: 'designer', state });
  });

  it('refuses an agent state that does not exist', () => {
    expect(phoneSays({ kind: 'agent-state-set', slug: 'designer', state: 'deleted' })).toBeNull();
  });

  it('changes the model and the mode of a chat, with text ids only', () => {
    expect(phoneSays({ kind: 'ai-config', id: 'model', value: 'opus', chat: 'c1' })).toEqual({ kind: 'ai-config', id: 'model', value: 'opus', chat: 'c1' });
    expect(phoneSays({ kind: 'ai-mode', id: 'plan', chat: 'c1' })).toEqual({ kind: 'ai-mode', id: 'plan', chat: 'c1' });
    expect(phoneSays({ kind: 'ai-config', id: 'model', value: { a: 1 } })).toBeNull();
    expect(phoneSays({ kind: 'ai-mode', id: 4 })).toBeNull();
  });

  it('asks for the team and switches a chat to the newer model', () => {
    expect(phoneSays({ kind: 'agent-defs-list' })).toEqual({ kind: 'agent-defs-list' });
    expect(phoneSays({ kind: 'ai-upgrade-switch', chat: 'c1' })).toEqual({ kind: 'ai-upgrade-switch', chat: 'c1' });
  });

  it('keeps the other agent messages off the phone', () => {
    expect(phoneMaySay('agent-def-save')).toBe(false);
    expect(phoneMaySay('agent-def-remove')).toBe(false);
    expect(phoneMaySay('agent-import-add')).toBe(false);
  });

  it('sends the phone the team without instructions or file paths', () => {
    const defs = { kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'UI', provider: 'claude', instructions: 'secret brief', face: 'wide', color: '#fff', source: '/Users/x/.claude/agents/d.md', synced: '/Users/x', note: 'n', state: 'active' }] };

    expect(JSON.parse(phoneHears(JSON.stringify(defs))!)).toEqual({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'UI', provider: 'claude', face: 'wide', color: '#fff', state: 'active' }] });
  });

  it('hears the policy and the model upgrade', () => {
    expect(phoneMayHear('ai-policy')).toBe(true);
    expect(phoneMayHear('ai-upgrade')).toBe(true);
  });
});

describe('what a phone may do with chats, boards, imports and the file search', () => {
  it('edits a queued message with text only', () => {
    expect(phoneSays({ kind: 'ai-queue-edit', id: 'q', text: 'new', chat: 'c' })).toEqual({ kind: 'ai-queue-edit', id: 'q', text: 'new', chat: 'c' });
    expect(phoneSays({ kind: 'ai-queue-edit', id: 'q', text: 'x'.repeat(100_001) })).toBeNull();
    expect(phoneSays({ kind: 'ai-queue-edit', id: 4, text: 'x' })).toBeNull();
  });

  it('renames a chat to a short, non-empty title', () => {
    expect(phoneSays({ kind: 'ai-rename', chat: 'c', title: 'Pricing' })).toEqual({ kind: 'ai-rename', chat: 'c', title: 'Pricing' });
    expect(phoneSays({ kind: 'ai-rename', chat: 'c', title: '   ' })).toBeNull();
    expect(phoneSays({ kind: 'ai-rename', chat: 'c', title: 'x'.repeat(500) })).toBeNull();
    expect(phoneSays({ kind: 'ai-rename', title: 'x' })).toBeNull();
  });

  it('deletes a chat only when it names one', () => {
    expect(phoneSays({ kind: 'ai-delete', chat: 'c' })).toEqual({ kind: 'ai-delete', chat: 'c' });
    expect(phoneSays({ kind: 'ai-delete' })).toBeNull();
  });

  it('reads the board list and nothing else', () => {
    expect(phoneSays({ kind: 'boards', id: 1, ask: { op: 'list', extra: 1 } })).toEqual({ kind: 'boards', id: 1, ask: { op: 'list' } });
    expect(phoneSays({ kind: 'boards', id: 1, ask: { op: 'delete', board: 'a' } })).toBeNull();
    expect(phoneSays({ kind: 'boards', id: 1, ask: { op: 'add', board: 'a', item: {} } })).toBeNull();
  });

  it('imports a conversation by source and id, nothing else', () => {
    expect(phoneSays({ kind: 'import-session', source: 'claude-code', id: 'abc-123', picked: null })).not.toBeNull();
    expect(phoneSays({ kind: 'import-session', source: 'bash', id: 'abc', picked: null })).toBeNull();
    expect(phoneSays({ kind: 'import-session', source: 'claude-code', id: '../../etc', picked: null })).toBeNull();
    expect(phoneSays({ kind: 'import-session', source: 'claude-code', id: 'x'.repeat(300), picked: null })).toBeNull();
  });

  it('searches files with a short text', () => {
    expect(phoneSays({ kind: 'files-find', query: 'pric' })).toEqual({ kind: 'files-find', query: 'pric' });
    expect(phoneSays({ kind: 'files-find', query: 'x'.repeat(300) })).toBeNull();
    expect(phoneSays({ kind: 'files-find', query: 4 })).toBeNull();
  });
});

describe('a file the phone asks to see', () => {
  const ask = (fields: Record<string, unknown>) => phoneSays({ kind: 'phone-file', chat: 'c1', path: 'out/logo.svg', rid: 'r1', ...fields });

  it('lets the phone say it and hear the answer', () => {
    expect(phoneMaySay('phone-file')).toBe(true);
    expect(phoneMayHear('phone-file-data')).toBe(true);
  });

  it('keeps the four fields and a line', () => {
    expect(ask({ line: 12, extra: 'x' })).toEqual({ kind: 'phone-file', chat: 'c1', path: 'out/logo.svg', line: 12, rid: 'r1' });
  });

  it.each(['../secret.txt', 'a/../../b', '.env', 'app/.env.local', 'keys/server.pem', 'a\0b', 'x'.repeat(501), '', 7])('refuses the path %s', (path) => {
    expect(ask({ path })).toBeNull();
  });

  it.each([0, -1, 1.5, '3', 1e9])('refuses the line %s', (line) => {
    expect(ask({ line })).toBeNull();
  });

  it('refuses a missing chat or request id', () => {
    expect(ask({ chat: undefined })).toBeNull();
    expect(ask({ rid: 'a b' })).toBeNull();
    expect(ask({ rid: undefined })).toBeNull();
  });
});

describe('a file the phone asks to show on the computer', () => {
  const show = (fields: Record<string, unknown>) => phoneSays({ kind: 'phone-show', chat: 'c1', path: 'src/a.ts', ...fields });

  it('keeps the chat, the path and the line', () => {
    expect(show({ line: 3, rid: 'x' })).toEqual({ kind: 'phone-show', chat: 'c1', path: 'src/a.ts', line: 3 });
  });

  it.each(['../a', '.env', '/etc/hosts\0', ''])('refuses the path %s', (path) => {
    expect(show({ path })).toBeNull();
  });
});

describe('a phone switching the agent of a chat', () => {
  it('may say ai-switch', () => {
    expect(phoneMaySay('ai-switch')).toBe(true);
  });

  it('keeps the chat, the provider and the team slug', () => {
    expect(phoneSays({ kind: 'ai-switch', chat: 'c1', agent: 'codex', slug: 'designer', extra: 1 })).toEqual({ kind: 'ai-switch', chat: 'c1', agent: 'codex', slug: 'designer' });
  });

  it('refuses a provider the editor does not know', () => {
    expect(phoneSays({ kind: 'ai-switch', chat: 'c1', agent: 'rm -rf' })).toBeNull();
  });

  it('refuses a slug that is not a slug', () => {
    expect(phoneSays({ kind: 'ai-switch', chat: 'c1', agent: 'claude', slug: '../x' })).toBeNull();
  });

  it('refuses a message without a chat', () => {
    expect(phoneSays({ kind: 'ai-switch', agent: 'claude' })).toBeNull();
  });
});

describe('pictures the phone asks for and gets', () => {
  it('asks for a picture by hash', () => {
    expect(phoneSays({ kind: 'ai-image-get', image: { hash: HASH, mimeType: 'image/jpeg' }, extra: 1 })).toEqual({ kind: 'ai-image-get', image: { hash: HASH, mimeType: 'image/jpeg' } });
  });

  it.each([{ hash: '../../x', mimeType: 'image/png' }, { hash: HASH, mimeType: 'image/svg+xml' }, { hash: HASH }, 'x'])('refuses the request for %j', (image) => {
    expect(phoneSays({ kind: 'ai-image-get', image })).toBeNull();
  });

  it('passes a picture that fits a relay message', () => {
    const text = JSON.stringify({ kind: 'ai-image-data', hash: HASH, mimeType: 'image/png', data: PNG_DATA });

    expect(phoneHears(text)).toBe(text);
  });

  it('says a picture is too big instead of sending it', () => {
    const text = JSON.stringify({ kind: 'ai-image-data', hash: HASH, mimeType: 'image/png', data: 'A'.repeat(900_000) });

    expect(JSON.parse(phoneHears(text)!)).toEqual({ kind: 'ai-image-data', hash: HASH, mimeType: 'image/png', tooBig: true });
  });
});

describe('versions and comments on the phone', () => {
  const REF = 'refs/feega/checkpoints/1766900000000-a1b2c3';
  const reply = (over: object = {}) => phoneSays({ kind: 'comment-add', draft: { body: 'Done', parentId: 'k1', selector: 'h1', sourceFile: 'src/a.ts', sourceLine: 1, sourceCol: 2, ...over } });

  it('goes back to a checkpoint and to no other git ref', () => {
    expect(phoneSays({ kind: 'checkpoint-back', ref: REF, extra: 1 })).toEqual({ kind: 'checkpoint-back', ref: REF });
    expect(phoneSays({ kind: 'checkpoint-back', ref: 'refs/heads/main' })).toBeNull();
    expect(phoneSays({ kind: 'checkpoint-back', ref: `${REF}/../../heads/main` })).toBeNull();
  });

  it('answers a comment, and does not open a new one', () => {
    expect(reply()).toMatchObject({ draft: { body: 'Done', parentId: 'k1' } });
    expect(reply({ parentId: undefined })).toBeNull();
    expect(reply({ body: '  ' })).toBeNull();
    expect(reply({ sourceLine: 'x' })).toBeNull();
  });

  it('hears the comments without the ids of the people who wrote them', () => {
    const heard = JSON.parse(phoneHears(JSON.stringify({ kind: 'comments', enabled: true, comments: [{ id: 'k1', authorId: 'u1', authorName: 'Vera', body: 'Tighter' }], review: { status: 'open' } }))!);

    expect(heard).toEqual({ kind: 'comments', enabled: true, comments: [{ id: 'k1', authorName: 'Vera', body: 'Tighter' }] });
  });
});

describe('a conversation the phone hands to the host', () => {
  const ITEMS = [
    { role: 'user', text: 'Shrink the hero', mid: 'm1' },
    { role: 'agent', text: 'Done.', mid: 'drop-me' }
  ];
  const adopted = (extra: Record<string, unknown> = {}) => phoneSays({ kind: 'ai-adopt', agent: 'opencode', request: 'phone-1', items: ITEMS, ...extra });

  it('keeps the agent, request and items, dropping what it does not define', () => {
    expect(adopted({ extra: true })).toEqual({ kind: 'ai-adopt', agent: 'opencode', request: 'phone-1', items: [{ role: 'user', text: 'Shrink the hero', mid: 'm1' }, { role: 'agent', text: 'Done.' }] });
  });

  it('keeps a valid optional chat and refuses an invalid one', () => {
    expect(adopted({ chat: 'chat-1' })).toEqual({ kind: 'ai-adopt', agent: 'opencode', request: 'phone-1', chat: 'chat-1', items: [{ role: 'user', text: 'Shrink the hero', mid: 'm1' }, { role: 'agent', text: 'Done.' }] });
    expect(adopted({ chat: 'bad id' })).toBeNull();
    expect(adopted({ chat: '' })).toBeNull();
    expect(adopted({ chat: null })).toBeNull();
    expect(adopted({ chat: 'x'.repeat(201) })).toBeNull();
  });

  it.each(['rm -rf', 5, null])('refuses the agent %j', (agent) => {
    expect(adopted({ agent })).toBeNull();
  });

  it.each([undefined, 5, 'x'.repeat(201)])('refuses the request %j', (request) => {
    expect(adopted({ request })).toBeNull();
  });

  it.each([undefined, 'nope', [], [{ role: 'user', text: 'x', mid: 'm1' }, ...Array.from({ length: 40 }, () => ({ role: 'agent', text: 'y' }))]])('refuses the items %j', (items) => {
    expect(adopted({ items })).toBeNull();
  });

  it('refuses an item it does not know, a bad role, a bad mid, a long text, an agent first or too much text', () => {
    expect(adopted({ items: [null] })).toBeNull();
    expect(adopted({ items: [{ role: 'tool', text: 'x' }] })).toBeNull();
    expect(adopted({ items: [{ role: 'user', text: 'x', mid: 'a b' }] })).toBeNull();
    expect(adopted({ items: [{ role: 'user', text: 'x'.repeat(100_001), mid: 'm1' }] })).toBeNull();
    expect(adopted({ items: [{ role: 'agent', text: 'x' }, { role: 'user', text: 'y', mid: 'm1' }] })).toBeNull();
    expect(adopted({ items: Array.from({ length: 3 }, () => ({ role: 'user', text: 'x'.repeat(100_000), mid: 'm1' })) })).toBeNull();
  });
});

describe('a phone saving a never-suggest rule', () => {
  it('allows never-again-add with trimmed text and marks it as from the phone', () => {
    expect(phoneMaySay('never-again-add')).toBe(true);
    expect(phoneSays({ kind: 'never-again-add', text: '  Dark mode toggle  ', where: 'chat', extra: 1 })).toEqual({ kind: 'never-again-add', text: 'Dark mode toggle', where: 'phone' });
  });

  it('refuses blank, non-text or overly long text', () => {
    expect(phoneSays({ kind: 'never-again-add', text: '   ' })).toBeNull();
    expect(phoneSays({ kind: 'never-again-add', text: 5 })).toBeNull();
    expect(phoneSays({ kind: 'never-again-add', text: 'x'.repeat(501) })).toBeNull();
  });
});

describe('the requests a phone may read and answer', () => {
  const ask = { kind: 'swipes-reply', rid: 'r1', text: 'Approve', card: { id: 'note:n1', chat: 'c1' } };

  it('hears the questions of the agents and never a mail that waits', () => {
    const note = { id: 'note:n1', agent: 'designer', title: 'Ready', at: 1, chat: 'c1', preview: { kind: 'offer', body: 'Look' } };
    const mail = { id: 'outbox:m1', title: 'Send it', preview: { kind: 'outside', body: 'private' } };

    expect(JSON.parse(phoneHears(JSON.stringify({ kind: 'swipes', cards: [note, mail], marks: { seen: ['note:n1', 'outbox:m1'], later: ['run:r1'] } }))!)).toEqual({ kind: 'swipes', cards: [note], marks: { seen: ['note:n1'], later: ['run:r1'] } });
  });

  it('marks what it can see, and nothing else', () => {
    expect(phoneSays({ kind: 'inbox-mark', ids: ['note:n1', 'proposal:p1'], mark: 'later' })).toEqual({ kind: 'inbox-mark', ids: ['note:n1', 'proposal:p1'], mark: 'later' });
    expect(phoneSays({ kind: 'inbox-mark', ids: ['outbox:m1'], mark: 'seen' })).toBeNull();
    expect(phoneSays({ kind: 'inbox-mark', ids: ['note:n1'], mark: 'sent' })).toBeNull();
  });

  it('answers and dismisses a question, naming only the card', () => {
    expect(phoneSays(ask)).toEqual({ kind: 'swipes-reply', rid: 'r1', text: 'Approve', card: { id: 'note:n1', members: ['note:n1'] } });
    expect(phoneSays({ ...ask, kind: 'swipes-run', decision: 'no' })).toMatchObject({ decision: 'no' });
  });

  it('refuses an empty answer, a yes, and any card that is not a question', () => {
    expect(phoneSays({ ...ask, text: ' ' })).toBeNull();
    expect(phoneSays({ ...ask, kind: 'swipes-run', decision: 'yes' })).toBeNull();
    expect(phoneSays({ ...ask, card: { id: 'outbox:m1' } })).toBeNull();
    expect(phoneSays({ ...ask, kind: 'swipes-run', decision: 'no', card: { id: 'outbox:m1' } })).toBeNull();
  });
});
