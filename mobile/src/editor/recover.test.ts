import { describe, expect, it } from 'vitest';
import type { Api } from '../transport/relay';
import { Check, Move, REOPEN_REST_MS, STUCK_LINE, afterEnded, afterPatience, afterReady, checkMachine, leftForLogin, withBack } from './recover';

type Answer = { status: number; body?: unknown } | 'offline';

const apiAnswering = (status: Answer, open: Answer = { status: 200, body: {} }) => {
  const calls: string[] = [];
  const api: Api = {
    base: 'https://oh.feega.app',
    token: 'jwt-1',
    send: async (url) => {
      calls.push(url);
      const answer = url.includes('/sandbox/open') ? open : status;
      if (answer === 'offline') {
        throw new Error('offline');
      }

      return { ok: answer.status < 400, status: answer.status, headers: new Headers(), json: async () => answer.body ?? {} };
    }
  };

  return { api, calls };
};

describe('checkMachine', () => {
  it.each(['running', 'warning'])('is alive when %s and it is the session we opened', async (state) => {
    const { api, calls } = apiAnswering({ status: 200, body: { state, sid: 'qrstuvwxyz' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Alive);
    expect(calls).toEqual(['https://oh.feega.app/api/cloud/sandbox/status?project=p1']);
  });

  it.each(['creating', 'installing', 'starting'])('is alive while the machine is still %s', async (state) => {
    const { api } = apiAnswering({ status: 200, body: { state, sid: 'qrstuvwxyz' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Alive);
  });

  it.each([500, 502, 503, 404])('is unsure, and never opens, when status answers %s', async (status) => {
    const { api, calls } = apiAnswering({ status, body: {} });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Unsure);
    expect(calls.some((url) => url.includes('/sandbox/open'))).toBe(false);
  });

  it('is signed out, and never opens, when status answers 401', async () => {
    const { api, calls } = apiAnswering({ status: 401, body: {} });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.SignedOut);
    expect(calls.some((url) => url.includes('/sandbox/open'))).toBe(false);
  });

  it.each(['stopped', 'deleted', 'failed', 'stopping'])('is gone when the machine is %s', async (state) => {
    const { api } = apiAnswering({ status: 200, body: { state, sid: 'qrstuvwxyz' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Gone);
  });

  it('is gone when another session is live', async () => {
    const { api } = apiAnswering({ status: 200, body: { state: 'running', sid: 'otherothe' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Gone);
  });

  it('is gone when no session is behind the project', async () => {
    const { api } = apiAnswering({ status: 200, body: { state: 'running' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Gone);
  });

  it('is alive on a computer-hosted project when open still joins the same session', async () => {
    const { api, calls } = apiAnswering({ status: 200, body: { state: null } }, { status: 200, body: { outcome: 'joined', sid: 'qrstuvwxyz' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Alive);
    expect(calls).toEqual(['https://oh.feega.app/api/cloud/sandbox/status?project=p1', 'https://oh.feega.app/api/cloud/sandbox/open']);
  });

  it('is gone on a computer-hosted project when open joins another session', async () => {
    const { api } = apiAnswering({ status: 200, body: { state: null } }, { status: 200, body: { outcome: 'joined', sid: 'otherothe' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Gone);
  });

  it('is gone on a computer-hosted project when open no longer joins', async () => {
    const { api } = apiAnswering({ status: 200, body: { state: null } }, { status: 200, body: { outcome: 'started' } });

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Gone);
  });

  it('does not start a Cloud machine just to check on it', async () => {
    const { api, calls } = apiAnswering({ status: 200, body: { state: 'stopped' } });

    await checkMachine(api, 'p1', 'qrstuvwxyz');

    expect(calls.some((url) => url.includes('/sandbox/open'))).toBe(false);
  });

  it('is offline when the server does not answer', async () => {
    const { api } = apiAnswering('offline');

    expect(await checkMachine(api, 'p1', 'qrstuvwxyz')).toBe(Check.Offline);
  });
});

describe('after the editor stayed silent', () => {
  it('keeps waiting while the machine is alive', () => {
    expect(afterPatience(Check.Alive, true).move).toBe(Move.Wait);
  });

  it('opens Cloud again by itself when the machine is gone and it has not yet', () => {
    expect(afterPatience(Check.Gone, true).move).toBe(Move.Reopen);
  });

  it('gives a plain reason when the machine is gone and it already opened again', () => {
    const decision = afterPatience(Check.Gone, false);

    expect(decision.move).toBe(Move.Fail);
    expect(decision.line).toBe('The machine stopped before the project opened. Try again.');
  });

  it('keeps waiting when the status is unsure', () => {
    expect(afterPatience(Check.Unsure, true).move).toBe(Move.Wait);
  });

  it('asks to sign in again when the session was refused', () => {
    expect(afterPatience(Check.SignedOut, true)).toEqual({ move: Move.Fail, line: 'Sign in again to open this project.' });
  });

  it('says there is no connection when the server does not answer', () => {
    const decision = afterPatience(Check.Offline, true);

    expect(decision.move).toBe(Move.Fail);
    expect(decision.line).toBe('No connection. Check your internet, then try again.');
  });

  it('has a plain line for an editor that stays silent on a live machine', () => {
    expect(STUCK_LINE).toBe('The editor did not open. Try again in a moment.');
  });
});

describe('after an ended session', () => {
  it('opens Cloud again by itself the first time', () => {
    expect(afterEnded(true).move).toBe(Move.Reopen);
  });

  it('gives a plain reason the second time, never a loop', () => {
    const decision = afterEnded(false);

    expect(decision.move).toBe(Move.Fail);
    expect(decision.line).toBe('This session ended. Try again.');
  });
});

describe('the page the editor shows when the host ends the session', () => {
  const site = 'https://oh.feega.app';

  it.each(['https://oh.feega.app/', 'https://oh.feega.app', 'https://oh.feega.app/login', 'https://oh.feega.app/login?next=%2F'])('%s is a login page, not the editor', (url) => {
    expect(leftForLogin(url, site)).toBe(true);
  });

  it.each(['https://oh.feega.app/app/sandbox/abc', 'https://oh.feega.app/s/abcdefghij'])('%s is an old address of a session, not the editor', (url) => {
    expect(leftForLogin(url, site)).toBe(true);
  });

  it.each(['https://abcdefghij.feega.link/', 'https://abcdefghij.feega.link/login', 'https://abcdefghij.feega.link/s/one'])('%s is a page of the project inside the editor, never a reason to reopen', (url) => {
    expect(leftForLogin(url, site)).toBe(false);
  });

  it.each(['https://oh.feega.app/mobile/enter?code=1', 'https://other.example/', 'not a url'])('%s is left alone', (url) => {
    expect(leftForLogin(url, site)).toBe(false);
  });
});

describe('an editor that keeps asking to open again', () => {
  it('opens again by itself the first time', () => {
    expect(afterReady(null, 1000).move).toBe(Move.Reopen);
  });

  it('stops with a plain reason when it asks again soon, even after it was ready', () => {
    expect(afterReady(1000, 1000 + REOPEN_REST_MS - 1)).toEqual({ move: Move.Fail, line: 'This session ended. Try again.' });
  });

  it('opens again by itself after a long working session', () => {
    expect(afterReady(1000, 1000 + REOPEN_REST_MS).move).toBe(Move.Reopen);
  });
});

describe('coming back to the same page', () => {
  it('adds the page after a hash', () => {
    expect(withBack('https://oh.feega.app/mobile/enter?code=1', 'p=home&x=2')).toBe('https://oh.feega.app/mobile/enter?code=1#p=home&x=2');
  });

  it('joins an existing hash with an ampersand', () => {
    expect(withBack('https://oh.feega.app/mobile/enter?code=1#k=abc', 'p=home')).toBe('https://oh.feega.app/mobile/enter?code=1#k=abc&p=home');
  });

  it('leaves the address alone when there is no page to come back to', () => {
    expect(withBack('https://oh.feega.app/mobile/enter?code=1', '')).toBe('https://oh.feega.app/mobile/enter?code=1');
  });
});
