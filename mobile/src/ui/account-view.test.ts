import { describe, expect, it } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../transport/types';
import { AccountMode, accountView, safeHttps, unfinished } from './account-view';

const row = (over: Partial<PlanRow>): PlanRow => ({
  agent: 'claude',
  label: 'Claude',
  way: PlanWay.PasteCode,
  state: PlanState.Out,
  url: null,
  code: null,
  problem: null,
  ...over
});

describe('safeHttps', () => {
  it('keeps only https urls', () => {
    expect(safeHttps('https://example.com/auth')).toBe('https://example.com/auth');
    expect(safeHttps('http://example.com/auth')).toBeNull();
    expect(safeHttps('javascript:alert(1)')).toBeNull();
    expect(safeHttps('not a url')).toBeNull();
    expect(safeHttps(null)).toBeNull();
  });
});

describe('accountView', () => {
  it('maps each state and way to what is shown', () => {
    expect(accountView(row({ state: PlanState.Out }))).toMatchObject({
      label: 'Claude',
      mode: AccountMode.Out,
      status: 'Not connected',
      url: null,
      code: null,
      problem: null
    });

    expect(accountView(row({ state: PlanState.Opening }))).toMatchObject({
      mode: AccountMode.Opening,
      status: 'Getting ready'
    });

    expect(accountView(row({ state: PlanState.Waiting, way: PlanWay.PasteCode, url: 'https://claude.ai/login' }))).toMatchObject({
      mode: AccountMode.PasteCode,
      status: 'Waiting for code',
      url: 'https://claude.ai/login',
      code: null
    });

    expect(accountView(row({ agent: 'codex', label: 'Codex', state: PlanState.Waiting, way: PlanWay.ShowCode, url: 'https://openai.com/device', code: 'ABCD-1234' }))).toMatchObject({
      label: 'Codex',
      mode: AccountMode.ShowCode,
      status: 'Waiting for sign in',
      url: 'https://openai.com/device',
      code: 'ABCD-1234'
    });

    expect(accountView(row({ state: PlanState.Checking }))).toMatchObject({
      mode: AccountMode.Checking,
      status: 'Checking'
    });

    expect(accountView(row({ state: PlanState.In }))).toMatchObject({
      mode: AccountMode.Connected,
      status: 'Connected'
    });

    expect(accountView(row({ state: PlanState.Failed, problem: 'Code expired.' }))).toMatchObject({
      mode: AccountMode.Failed,
      status: 'Could not connect',
      problem: 'Code expired.'
    });

    expect(accountView(row({ state: PlanState.Failed, problem: null })).problem).toBe('Sign in failed.');
  });

  it('drops non-https sign in urls', () => {
    expect(accountView(row({ state: PlanState.Waiting, url: 'http://evil.example' })).url).toBeNull();
  });
});

describe('leaving the accounts sheet', () => {
  const row = (agent: string, state: PlanState): PlanRow => ({ agent, label: agent, way: PlanWay.PasteCode, state, url: null, code: 'AB-12', problem: null });

  it('gives up only the sign ins nobody finished, never one being checked', () => {
    expect(unfinished([row('a', PlanState.Opening), row('b', PlanState.Waiting), row('c', PlanState.Checking), row('d', PlanState.In), row('e', PlanState.Out)])).toEqual(['a', 'b']);
  });

  it('never shows a code when the person has to paste one', () => {
    expect(accountView(row('a', PlanState.Waiting)).code).toBeNull();
  });
});
