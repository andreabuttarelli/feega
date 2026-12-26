import { describe, expect, it } from 'vitest';
import { AiState, ToHost } from '../messages';
import { modelWakeRequest } from './feego-pages';

describe('modelWakeRequest', () => {
  it('wakes a held chat when the menu is open and models have not loaded', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Ready, chat: 'chat-2', hasItems: false })).toEqual({ kind: ToHost.AiWake });
  });

  it('waits when a new empty chat has not received its id yet', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Ready, chat: null, hasItems: false })).toBeNull();
  });

  it('starts an idle empty chat when the menu opens', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'codex', state: AiState.Idle, chat: null, hasItems: false, slug: 'designer' })).toEqual({ kind: ToHost.AiStart, agent: 'codex', slug: 'designer' });
  });

  it('switches an idle chat that already has items', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'codex', state: AiState.Idle, chat: 'chat-1', hasItems: true })).toEqual({ kind: ToHost.AiSwitch, agent: 'codex' });
  });

  it('returns null when models are already loaded, menu is closed, or chat is starting or busy', () => {
    expect(modelWakeRequest({ open: true, hasModel: true, agent: 'opencode', state: AiState.Ready, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: false, hasModel: false, agent: 'opencode', state: AiState.Ready, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Starting, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Busy, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: true, hasModel: false, agent: null, state: AiState.Ready, chat: 'chat-2', hasItems: false })).toBeNull();
  });
});
