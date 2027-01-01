import { describe, expect, it } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../transport/types';
import { AccountMode, accountView, canCancel, unfinished } from './account-view';

const row = (over: Partial<PlanRow> = {}): PlanRow => ({
  agent: 'opencode',
  label: 'OpenCode',
  way: PlanWay.Key,
  state: PlanState.Waiting,
  url: 'https://opencode.ai/auth',
  code: null,
  problem: null,
  ...over
});

describe('accountView with a key', () => {
  it('shows the paste key mode with its status and no code', () => {
    const view = accountView(row());

    expect(view).toMatchObject({
      agent: 'opencode',
      label: 'OpenCode',
      mode: AccountMode.PasteKey,
      status: 'Waiting for your key',
      url: 'https://opencode.ai/auth',
      code: null,
      problem: null
    });
    expect(canCancel(view.mode)).toBe(true);
  });

  it('is unfinished while waiting for the key', () => {
    expect(unfinished([row(), row({ agent: 'claude', way: PlanWay.PasteCode, state: PlanState.In })])).toEqual(['opencode']);
  });

  it('keeps the key problem on the row', () => {
    const problem = 'That key does not look valid. Paste the full key from opencode.ai.';
    expect(accountView(row({ problem }))).toMatchObject({ mode: AccountMode.PasteKey, problem });
  });

  it('lists connected provider names in the status line when connected', () => {
    const providers = [
      { id: 'opencode-go', label: 'OpenCode Go', url: 'https://opencode.ai/auth', connected: true },
      { id: 'anthropic', label: 'Anthropic', url: 'https://console.anthropic.com/settings/keys', connected: true },
      { id: 'openai', label: 'OpenAI', url: 'https://platform.openai.com/api-keys', connected: false }
    ];
    const view = accountView(row({ state: PlanState.In, providers }));

    expect(view.mode).toBe(AccountMode.Connected);
    expect(view.status).toBe('OpenCode Go, Anthropic');
    expect(view.providers).toEqual(providers);
  });
});
