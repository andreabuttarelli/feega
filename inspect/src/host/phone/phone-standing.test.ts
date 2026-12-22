import { describe, expect, it } from 'vitest';
import { phoneHears, phoneMayHear, phoneMaySay, phoneSays } from './phone-standing';

const CHAT_SCREENS_SAY = ['ai-list', 'ai-start', 'ai-open', 'ai-send', 'ai-cancel', 'ai-queue-remove', 'ai-answer', 'ai-retry', 'settings-ask', 'setting'];
const CHAT_SCREENS_HEAR = ['ai-chats', 'ai-chat', 'ai-event', 'ai-state', 'ai-queue', 'settings'];

describe('what the phone chat screens may send and receive', () => {
  it.each(CHAT_SCREENS_SAY)('lets the phone say %s', (kind) => {
    expect(phoneMaySay(kind)).toBe(true);
  });

  it.each(CHAT_SCREENS_HEAR)('lets the phone hear %s', (kind) => {
    expect(phoneMayHear(kind)).toBe(true);
  });

  it('keeps the editor out of reach', () => {
    expect(phoneMaySay('write-file')).toBe(false);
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
  it('drops files that point at a path on the computer', () => {
    const sent = phoneSays({ kind: 'ai-send', text: 'hi', context: null, images: [], files: [{ name: 'key', path: '/Users/x/.ssh/id_rsa' }] });

    expect(sent).toEqual({ kind: 'ai-send', text: 'hi', context: null, images: [], files: [] });
  });

  it('keeps files that carry their own data', () => {
    const files = [{ name: 'a.txt', data: 'aGk=' }];

    expect(phoneSays({ kind: 'ai-send', text: 'hi', context: null, images: [], files })).toEqual({ kind: 'ai-send', text: 'hi', context: null, images: [], files });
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
    expect(phoneMaySay('ai-switch')).toBe(false);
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
