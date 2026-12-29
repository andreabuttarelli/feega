import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HostCommand } from '../args';
import { hostKeyPrint } from './key-print';
import { Reply, type HostApi } from './api';
import { HostAuth, phoneHost, rejoinedHost, runHostCommand, type HostCommandDeps } from './command';
import { isSid } from '../../../packages/share-protocol/src/sid';
import { hostFiles } from './files';
import { LinkEnd } from './link';
import { PhoneGate } from '../../../inspect/src/host/share/phone-gate';
import { openBook, type BookStorage } from '../../../inspect/src/host/phone/device-book';
import { Pairing } from '../../../inspect/src/host/phone/pairing';
import { Challenges } from '../../../inspect/src/host/phone/proof';
import { parsePhoneLink } from '../../../packages/share-protocol/src/phone-link';

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'feega-cmd-'));
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

const memory = (): BookStorage => {
  let text: string | null = null;

  return { read: () => text, write: (next) => void (text = next) };
};

const phoneGateOf = async (hostId: string) => new PhoneGate({ hostId, book: await openBook(memory()), pairing: new Pairing(), challenges: new Challenges() });

function rig(over: Partial<HostCommandDeps> = {}, api: Partial<HostApi> = {}) {
  const said: string[] = [];
  const calls: string[] = [];
  const files = hostFiles(home);

  const deps: HostCommandDeps = {
    command: HostCommand.Run,
    mode: HostAuth.Account,
    options: { roots: ['/work/web'], name: 'Studio Mac' },
    files,
    api: {
      pair: async (bearer, body) => (calls.push(`pair:${bearer}:${body.name}`), { id: 'abcdefghij', code: 'ABCD-2345' }),
      token: async () => ({ reply: Reply.Waiting }),
      revoke: async (bearer, id) => (calls.push(`revoke:${bearer}:${id}`), true),
      owns: async () => true,
      confirm: async (bearer, code) => (calls.push(`confirm:${bearer}:${code}`), true),
      access: async (bearer, id, access) => (calls.push(`access:${bearer}:${id}:${JSON.stringify(access)}`), true),
      ...api
    },
    web: 'https://oh.feega.app',
    relay: 'wss://relay.feega.link/host',
    hostname: 'laptop',
    version: '0.9.0',
    platform: 'linux',
    bearer: async () => 'bearer-1',
    signIn: async () => (calls.push('sign-in'), 0),
    say: (line) => said.push(line),
    link: async (opening) => (calls.push(`link:${opening.config.id}:${opening.config.relay}`), LinkEnd.Stopped),
    phoneQr: true,
    phones: async (hostId) => phoneGateOf(hostId),
    showCode: (link) => void said.push(`code:${link}`),
    sleep: () => new Promise<void>(() => undefined),
    service: { install: async (job) => void calls.push(`install:${job.command.join(' ')}`), uninstall: async () => void calls.push('uninstall') },
    ...over
  };

  return { deps, said, calls, files };
}

describe('npx feega host', () => {
  it('pairs on first run: prints the code and the page that confirms it, keeps the key and host.json, then links', async () => {
    const { deps, said, calls, files } = rig();

    expect(await runHostCommand(deps)).toBe(0);

    expect(said.join('\n')).toContain('ABCD-2345');
    expect(said.join('\n')).toContain('https://oh.feega.app/app/hosts');
    expect(said.join('\n')).toContain('Remote access stays off');
    expect(calls).toEqual(['pair:bearer-1:Studio Mac', 'link:abcdefghij:wss://relay.feega.link/host']);
    expect(await files.read()).toMatchObject({ id: 'abcdefghij', name: 'Studio Mac', roots: ['/work/web'], caps: { agents: true, terminal: false } });
  });

  it('hands the host key to the link, and remembers --allow-unsealed in host.json', async () => {
    const seen: string[] = [];
    const { deps, files } = rig({ options: { roots: [], allowUnsealed: true }, link: async (opening) => (seen.push(`${opening.publicKey.length > 10}`), LinkEnd.Stopped) });

    await runHostCommand(deps);

    expect(await files.read()).toMatchObject({ allowUnsealed: true });
    expect(seen).toEqual(['true']);

  });

  it('serves only sealed clients unless told otherwise', async () => {
    const strict = rig({ options: { roots: [] } });
    await runHostCommand(strict.deps);

    expect((await strict.files.read())?.allowUnsealed).toBeUndefined();
  });

  it('names the host after the computer when no name is given', async () => {
    const { deps, calls } = rig({ options: { roots: [] } });

    await runHostCommand(deps);

    expect(calls[0]).toBe('pair:bearer-1:laptop');
  });

  it('signs in with a code first when the computer has no session', async () => {
    let signedIn = false;
    const { deps, calls } = rig({
      bearer: async () => (signedIn ? 'bearer-2' : null),
      signIn: async () => ((signedIn = true), 0)
    });

    expect(await runHostCommand(deps)).toBe(0);
    expect(calls[0]).toBe('pair:bearer-2:Studio Mac');
  });

  it('stops when sign-in does not finish', async () => {
    const { deps, calls, said } = rig({ bearer: async () => null, signIn: async () => 1 });

    expect(await runHostCommand(deps)).toBe(1);
    expect(calls).toEqual([]);
    expect(said.join('\n')).toContain('sign in');
  });

  it('does not pair again on the next run, and takes a new relay address', async () => {
    const first = rig();
    await runHostCommand(first.deps);

    const second = rig({ options: { roots: [], relay: 'wss://my.relay:8443/host' }, relay: 'wss://relay.feega.link/host' });
    await runHostCommand(second.deps);

    expect(second.calls).toEqual(['link:abcdefghij:wss://my.relay:8443/host']);
  });

  it('says why pairing was refused and exits 1', async () => {
    const { deps, said } = rig({}, { pair: async () => ({ refused: 'not_allowed' }) });

    expect(await runHostCommand(deps)).toBe(1);
    expect(said.join('\n')).toContain('not_allowed');
  });

  it('exits 1 when the host was revoked', async () => {
    const { deps } = rig({ link: async () => LinkEnd.Revoked });

    expect(await runHostCommand(deps)).toBe(1);
  });
});

describe('npx feega host install', () => {
  it('asks for a first run before installing, because pairing needs a person', async () => {
    const { deps, calls, said } = rig({ command: HostCommand.Install });

    expect(await runHostCommand(deps)).toBe(1);
    expect(calls).toEqual([]);
    expect(said.join('\n')).toContain('npx feega host');
  });

  it('installs the service with the options the host was configured with', async () => {
    await runHostCommand(rig().deps);
    const { deps, calls } = rig({ command: HostCommand.Install, options: { roots: [] } });

    expect(await runHostCommand(deps)).toBe(0);
    expect(calls).toEqual(['install:npx feega host --root /work/web --relay wss://relay.feega.link/host --web https://oh.feega.app']);
  });
});

describe('npx feega host revoke', () => {
  it('revokes in the account, removes the service, and forgets the key', async () => {
    const first = rig();
    await runHostCommand(first.deps);
    const { deps, calls, files } = rig({ command: HostCommand.Revoke });

    expect(await runHostCommand(deps)).toBe(0);

    expect(calls).toEqual(['revoke:bearer-1:abcdefghij', 'uninstall']);
    expect(await files.read()).toBeNull();
  });

  it('keeps the key when the account could not revoke it', async () => {
    await runHostCommand(rig().deps);
    const { deps, files } = rig({ command: HostCommand.Revoke }, { revoke: async () => false });

    expect(await runHostCommand(deps)).toBe(1);
    expect(await files.read()).not.toBeNull();
  });
});

describe('npx feega host status', () => {
  it('says whether the host is waiting for its code, paired, or has remote access off', async () => {
    await runHostCommand(rig().deps);
    const waiting = rig({ command: HostCommand.Status });
    const off = rig({ command: HostCommand.Status }, { token: async () => ({ reply: Reply.RemoteOff }) });

    await runHostCommand(waiting.deps);
    await runHostCommand(off.deps);

    expect(waiting.said.join('\n')).toContain('waiting for the pairing code');
    expect(off.said.join('\n')).toContain('remote access is off');
  });

  it('says there is no host on this computer', async () => {
    const { deps, said } = rig({ command: HostCommand.Status });

    expect(await runHostCommand(deps)).toBe(1);
    expect(said.join('\n')).toContain('not a host');
  });
});

describe('npx feega host on a relay you run', () => {
  const operator = (over: Partial<HostCommandDeps> = {}) => rig({ mode: HostAuth.Operator, options: { roots: ['/work/web'], relay: 'wss://my.relay:8443' }, bearer: async () => null, ...over });

  it('needs no account: no sign-in, no pairing code, links under a new host id', async () => {
    const { deps, calls, files, said } = operator();

    expect(await runHostCommand(deps)).toBe(0);

    const config = await files.read();
    expect(isSid(config?.id)).toBe(true);
    expect(config).toMatchObject({ relay: 'wss://my.relay:8443/host', web: 'https://my.relay:8443', roots: ['/work/web'], selfHosted: true });
    expect(calls).toEqual([`link:${config?.id}:wss://my.relay:8443/host`]);
    expect(said.join('\n')).not.toContain('pairing code');
  });

  it('keeps the same host id on the next run', async () => {
    const first = operator();
    await runHostCommand(first.deps);
    const id = (await first.files.read())?.id;

    const second = operator();
    await runHostCommand(second.deps);

    expect(second.calls).toEqual([`link:${id}:wss://my.relay:8443/host`]);
  });

  it('forgets its key and service on revoke, without asking any account', async () => {
    await runHostCommand(operator().deps);
    const { deps, calls, files } = operator({ command: HostCommand.Revoke });

    expect(await runHostCommand(deps)).toBe(0);

    expect(calls).toEqual(['uninstall']);
    expect(await files.read()).toBeNull();
  });

  it('shows the host id and the relay as status', async () => {
    await runHostCommand(operator().deps);
    const { deps, said } = operator({ command: HostCommand.Status });

    expect(await runHostCommand(deps)).toBe(0);
    expect(said.join('\n')).toContain('my.relay:8443');
  });
});

describe('npx feega pair', () => {
  const pairing = (over: Partial<HostCommandDeps> = {}, api: Partial<HostApi> = {}) => rig({ command: HostCommand.Pair, ...over }, api);

  it('does nothing while the switch is off', async () => {
    const { deps, calls, said } = pairing({ phoneQr: false });

    expect(await runHostCommand(deps)).toBe(1);
    expect(calls).toEqual([]);
    expect(said.join('\n')).toContain('not available');
  });

  it('registers this computer for the signed-in account, private to it, with no code to type', async () => {
    const { deps, calls } = pairing();

    expect(await runHostCommand(deps)).toBe(0);

    expect(calls).toEqual(['pair:bearer-1:Studio Mac', 'confirm:bearer-1:ABCD-2345', 'access:bearer-1:abcdefghij:{"shared":false,"remote":true}', 'link:abcdefghij:wss://relay.feega.link/host']);
  });

  it('shows a link on the Feega web app whose secrets sit in the fragment, with this host key', async () => {
    const { deps, said, files } = pairing();

    await runHostCommand(deps);

    const shown = said.find((line) => line.startsWith('code:'))!.slice('code:'.length);
    const parsed = parsePhoneLink(shown);
    expect(parsed).toMatchObject({ origin: 'https://oh.feega.app', hostId: 'abcdefghij', keyPrint: hostKeyPrint((await files.key()).publicKey) });
    expect(shown.split('#')[0]).toBe('https://oh.feega.app/pair');
  });

  it('keeps serving the folder it runs in without rewriting the host of an always-on server', async () => {
    await runHostCommand(rig({ options: { roots: ['/srv/site'] } }).deps);
    const { deps, calls, files } = pairing({ options: { roots: ['/work/app'] } });

    await runHostCommand(deps);

    expect(calls).toEqual(['access:bearer-1:abcdefghij:{"remote":true}', 'link:abcdefghij:wss://relay.feega.link/host']);
    expect((await files.read())?.roots).toEqual(['/srv/site']);
  });

  it('hands the link a gate that holds the phones', async () => {
    let gate: PhoneGate | undefined;
    const { deps } = pairing({ link: async (opening) => ((gate = opening.phones), LinkEnd.Stopped) });

    await runHostCommand(deps);

    expect(gate).toBeInstanceOf(PhoneGate);
  });

  it('says so when a phone connects, and stops showing codes', async () => {
    const shown: string[] = [];
    const { deps, said } = pairing({
      showCode: (link) => void shown.push(link),
      link: async (opening) => {
        const { token } = parsePhoneLink(shown.at(-1)!)!;
        opening.phones!.enroll({ token, name: 'iPhone', publicKey: (await (await import('../../../packages/share-protocol/src/host-proof')).hostKeyPair()).publicKey });

        return LinkEnd.Stopped;
      }
    });

    await runHostCommand(deps);

    expect(said.join('\n')).toContain('iPhone connected');
    expect(shown).toHaveLength(1);
  });

  it('stops without a sign-in', async () => {
    const { deps, calls } = pairing({ bearer: async () => null, signIn: async () => 1 });

    expect(await runHostCommand(deps)).toBe(1);
    expect(calls).toEqual([]);
  });

  it('refuses a relay you run yourself, which has no account to check a phone against', async () => {
    const { deps, said } = pairing({ mode: HostAuth.Operator });

    expect(await runHostCommand(deps)).toBe(1);
    expect(said.join('\n')).toContain('account');
  });

  it('exits 1 when the account does not take the computer', async () => {
    const { deps, files } = pairing({}, { confirm: async () => false });

    expect(await runHostCommand(deps)).toBe(1);
    expect(await files.read()).toBeNull();
  });
});

describe('connecting the computer by itself', () => {
  it('registers once when the account is signed in', async () => {
    const { deps, calls, files } = rig();

    expect(await rejoinedHost(deps)).toMatchObject({ id: 'abcdefghij' });
    expect((await files.read())?.id).toBe('abcdefghij');
    expect(calls.some((call) => call.startsWith('pair:'))).toBe(true);
  });

  it('leaves access as the person set it on a computer already known', async () => {
    const { deps, calls } = rig();
    await rejoinedHost(deps);
    calls.length = 0;

    await rejoinedHost(deps);

    expect(calls).toEqual([]);
  });

  it('keeps off a computer that another account owns', async () => {
    const { deps } = rig({}, { owns: async () => false });
    await rejoinedHost(deps);

    expect(await rejoinedHost(deps)).toBeNull();
  });

  it('does nothing while signed out', async () => {
    const { deps, calls } = rig({ bearer: async () => null });

    expect(await rejoinedHost(deps)).toBeNull();
    expect(calls).toEqual([]);
  });
});

describe('after npx feega host revoke', () => {
  it('opening the editor does not register the computer again', async () => {
    const { deps, calls } = rig();
    await rejoinedHost(deps);
    await runHostCommand({ ...deps, command: HostCommand.Revoke });
    calls.length = 0;

    expect(await rejoinedHost(deps)).toBeNull();
    expect(calls).toEqual([]);
  });

  it('asking for the code registers it again, and then the editor keeps it', async () => {
    const { deps } = rig();
    await rejoinedHost(deps);
    await runHostCommand({ ...deps, command: HostCommand.Revoke });

    expect(await phoneHost(deps)).not.toBeNull();
    expect(await rejoinedHost(deps)).not.toBeNull();
  });
});
