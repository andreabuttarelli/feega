import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AccountState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { accountOfBody, memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';
import { Device, Editor, type UsageEvent } from './usage';
import type { Team } from './teams';

const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@b.co' })).toString('base64url')}.s`;
const tokens = { access_token: jwt, refresh_token: 'r', expires_at: 99 };
const accounts = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Account).map((m) => (m as Extract<ViewMessage, { kind: ToView.Account }>).state);

function setup(teams: Team[] = []) {
  const sent: ViewMessage[] = [];
  const toasts: string[] = [];
  const opened: string[] = [];
  const chosen: string[] = [];
  const usageSent: UsageEvent[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const stored = new Map<string, unknown>();
  const account = memoryAccountStore();
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => stored.get(key),
    store: async (key: string, value: unknown) => void stored.set(key, value),
    log: () => undefined,
    openExternal: (url: string) => opened.push(url),
    notify: (text: string) => toasts.push(text),
    warn: async () => false,
    account,
    teams: { teamUrl: 'https://oh.test/app/team', teams: async () => teams, chooseTeam: async (id: string) => void chosen.push(id) },
    onboarding: memoryOnboardingStore(),
    usage: {
      identity: () => ({ installId: '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10', version: '1', editor: Editor.Npx, os: 'linux', arch: 'x64', device: Device.Cli }),
      enabled: () => true,
      send: async (events: UsageEvent[]) => void usageSent.push(...events),
      every: () => () => undefined
    }
  } as unknown as Platform;
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-acc-')));
  const send = (m: HostMessage) => handle(m);
  const post = async (state: string) => {
    const url = new URL(opened[opened.length - 1]);
    return fetch(`http://127.0.0.1:${url.searchParams.get('cli_port')}/session`, { method: 'POST', body: JSON.stringify({ ...tokens, state }) });
  };
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 200 && !check(); i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  return { sent, toasts, opened, chosen, account, send, post, until, session, usageSent };
}

const teamLists = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Teams).map((m) => (m as Extract<ViewMessage, { kind: ToView.Teams }>).teams);
const ACME: Team = { id: 'o1', name: 'Acme', slug: 'acme', role: 'owner', active: true };

describe('account nella sessione', () => {
  it('al ready dice signed out se non c e una sessione', async () => {
    const t = setup();
    t.send({ kind: ToHost.Ready });
    await t.until(() => accounts(t.sent).length > 0);
    expect(t.sent.find((m) => m.kind === ToView.Account)).toEqual({ kind: ToView.Account, state: AccountState.SignedOut });
  });

  it('al ready mostra l email della sessione salvata', async () => {
    const t = setup();
    await t.account.write(accountOfBody(tokens)!);
    t.send({ kind: ToHost.Ready });
    await t.until(() => accounts(t.sent).length > 0);
    expect(t.sent.find((m) => m.kind === ToView.Account)).toEqual({ kind: ToView.Account, state: AccountState.SignedIn, email: 'a@b.co' });
  });

  it('sign in apre il browser, attende, salva e avvisa', async () => {
    const t = setup();
    t.send({ kind: ToHost.SignIn });
    await t.until(() => t.opened.length > 0);
    expect(accounts(t.sent)).toEqual([AccountState.Waiting]);
    const state = new URL(t.opened[0]).searchParams.get('cli_state')!;
    await t.post(state);
    await t.until(() => t.toasts.length > 0);
    expect(accounts(t.sent)).toEqual([AccountState.Waiting, AccountState.SignedIn]);
    expect((await t.account.read())?.user.email).toBe('a@b.co');
    expect(t.toasts).toEqual(['Signed in as a@b.co']);
  });

  it('con uno state sbagliato non salva nulla', async () => {
    const t = setup();
    t.send({ kind: ToHost.SignIn });
    await t.until(() => t.opened.length > 0);
    expect((await t.post('evil')).status).toBe(400);
    expect(await t.account.read()).toBeNull();
    t.send({ kind: ToHost.CancelSignIn });
  });

  it('annullare mostra lo stato cancelled', async () => {
    const t = setup();
    t.send({ kind: ToHost.SignIn });
    await t.until(() => t.opened.length > 0);
    t.send({ kind: ToHost.CancelSignIn });
    await t.until(() => accounts(t.sent).length > 1);
    expect(accounts(t.sent)).toEqual([AccountState.Waiting, AccountState.Cancelled]);
    expect(await t.account.read()).toBeNull();
  });

  it('sign out cancella la sessione', async () => {
    const t = setup();
    await t.account.write(accountOfBody(tokens)!);
    t.send({ kind: ToHost.SignOut });
    await t.until(() => accounts(t.sent).length > 0);
    expect(await t.account.read()).toBeNull();
    expect(accounts(t.sent)).toEqual([AccountState.SignedOut]);
  });

  it('sign in e sign out finiscono nella telemetria senza dati dell account', async () => {
    const t = setup();
    t.send({ kind: ToHost.SignIn });
    await t.until(() => t.opened.length > 0);
    await t.post(new URL(t.opened[0]).searchParams.get('cli_state')!);
    await t.until(() => t.toasts.length > 0);
    t.send({ kind: ToHost.SignOut });
    await t.until(() => accounts(t.sent).length > 2);
    await t.session.stop();

    expect(t.usageSent.map((e) => e.event)).toEqual(['opened', 'session_start', 'sign_in_prompted', 'sign_in', 'sign_out', 'session_end']);
    expect(JSON.stringify(t.usageSent)).not.toContain('a@b.co');
  });

  it('al ready mostra i team di chi e entrato', async () => {
    const t = setup([ACME]);
    await t.account.write(accountOfBody(tokens)!);
    t.send({ kind: ToHost.Ready });
    await t.until(() => teamLists(t.sent).length > 0);
    expect(teamLists(t.sent)).toEqual([[ACME]]);
  });

  it('i team portano l\'indirizzo per gestirli, cosi la webview lo apre da se', async () => {
    const t = setup([ACME]);
    t.send({ kind: ToHost.Ready });
    await t.until(() => teamLists(t.sent).length > 0);
    const shown = t.sent.find((m) => m.kind === ToView.Teams) as Extract<ViewMessage, { kind: ToView.Teams }>;
    expect(shown.manageUrl).toBe('https://oh.test/app/team');
  });

  it('al ready senza account non mostra team', async () => {
    const t = setup([ACME]);
    t.send({ kind: ToHost.Ready });
    await t.until(() => teamLists(t.sent).length > 0);
    expect(teamLists(t.sent)).toEqual([[]]);
  });

  it('scegliere un team lo salva sull account e riaggiorna la lista', async () => {
    const t = setup([ACME]);
    await t.account.write(accountOfBody(tokens)!);
    t.send({ kind: ToHost.ChooseTeam, id: 'o2' });
    await t.until(() => teamLists(t.sent).length > 0);
    expect(t.chosen).toEqual(['o2']);
  });

  it('gestire il team apre la pagina team del web nel browser', async () => {
    const t = setup([ACME]);
    t.send({ kind: ToHost.ManageTeam });
    expect(t.opened).toEqual(['https://oh.test/app/team']);
  });

  it('dopo il sign out i team spariscono', async () => {
    const t = setup([ACME]);
    await t.account.write(accountOfBody(tokens)!);
    t.send({ kind: ToHost.SignOut });
    await t.until(() => teamLists(t.sent).length > 0);
    expect(teamLists(t.sent)).toEqual([[]]);
  });
});
