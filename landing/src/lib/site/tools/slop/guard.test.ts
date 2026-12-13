import { describe, expect, it } from 'vitest';
import { assertPublic, CheckError, createGuardedLookup, isBlockedIp, parseTarget, Refusal, type Resolver } from './guard';

const refusal = async (run: () => unknown | Promise<unknown>): Promise<Refusal | null> => {
  try {
    await run();
    return null;
  } catch (error) {
    return error instanceof CheckError ? error.refusal : Promise.reject(error);
  }
};

describe('blocked addresses', () => {
  it.each([
    '0.0.0.0', '10.0.0.1', '10.255.255.255', '100.64.0.1', '127.0.0.1', '127.8.8.8', '169.254.169.254', '172.16.0.1', '172.31.255.255',
    '192.0.0.1', '192.168.1.1', '198.18.0.1', '224.0.0.1', '240.0.0.1', '255.255.255.255',
    '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::1', '2001:db8::1'
  ])('refuses %s', (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.15.0.1', '172.32.0.1', '100.63.0.1', '192.169.0.1', '2606:4700:4700::1111', '2a00:1450:4001::200e', '::ffff:8.8.8.8'])('allows %s', (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });

  it('refuses anything that is not an address', () => {
    expect(isBlockedIp('not-an-ip')).toBe(true);
  });
});

describe('the target', () => {
  it('adds https when no scheme was typed', () => {
    expect(parseTarget('example.com').href).toBe('https://example.com/');
    expect(parseTarget('  example.com/a?b=1 ').href).toBe('https://example.com/a?b=1');
  });

  it('keeps http and https', () => {
    expect(parseTarget('http://example.com').protocol).toBe('http:');
  });

  it.each(['file:///etc/passwd', 'ftp://example.com', 'javascript:alert(1)', 'data:text/html,hi', 'gopher://example.com', 'ws://example.com'])('refuses the scheme in %s', async (raw) => {
    expect(await refusal(() => parseTarget(raw))).toBe(Refusal.BadScheme);
  });

  it('refuses credentials in the url', async () => {
    expect(await refusal(() => parseTarget('https://user:pass@example.com'))).toBe(Refusal.Credentials);
  });

  it('refuses odd ports', async () => {
    expect(await refusal(() => parseTarget('https://example.com:22'))).toBe(Refusal.BadPort);
    expect(parseTarget('https://example.com:8443').port).toBe('8443');
  });

  it('refuses an empty or broken url', async () => {
    expect(await refusal(() => parseTarget(''))).toBe(Refusal.BadUrl);
    expect(await refusal(() => parseTarget('https://'))).toBe(Refusal.BadUrl);
  });

  it('reads host-and-port input as a host', () => {
    expect(parseTarget('example.com:8080').port).toBe('8080');
  });
});

describe('the host', () => {
  const resolving = (map: Record<string, string[]>): Resolver => async (host) => map[host] ?? [];

  it('passes a host that resolves to public addresses only', async () => {
    expect(await refusal(() => assertPublic(new URL('https://example.com'), resolving({ 'example.com': ['93.184.216.34', '2606:4700:4700::1111'] })))).toBeNull();
  });

  it('refuses a host that resolves to a private address', async () => {
    expect(await refusal(() => assertPublic(new URL('https://intranet.test'), resolving({ 'intranet.test': ['10.0.0.5'] })))).toBe(Refusal.PrivateAddress);
  });

  it('refuses a host with even one private address among public ones', async () => {
    expect(await refusal(() => assertPublic(new URL('https://mixed.test'), resolving({ 'mixed.test': ['93.184.216.34', '127.0.0.1'] })))).toBe(Refusal.PrivateAddress);
  });

  it('refuses ip literals without asking dns', async () => {
    const never: Resolver = async () => {
      throw new Error('dns used');
    };

    expect(await refusal(() => assertPublic(new URL('http://127.0.0.1'), never))).toBe(Refusal.PrivateAddress);
    expect(await refusal(() => assertPublic(new URL('http://[::1]/'), never))).toBe(Refusal.PrivateAddress);
    expect(await refusal(() => assertPublic(new URL('http://169.254.169.254/latest'), never))).toBe(Refusal.PrivateAddress);
  });

  it('sees through decimal, octal and hex forms of loopback', async () => {
    const never: Resolver = async () => [];
    for (const raw of ['http://2130706433/', 'http://0x7f.0.0.1/', 'http://0177.0.0.1/', 'http://127.1/']) {
      expect(await refusal(() => assertPublic(new URL(raw), never)), raw).toBe(Refusal.PrivateAddress);
    }
  });

  it('refuses localhost names', async () => {
    const answer = resolving({ localhost: ['127.0.0.1'], 'app.localhost': ['127.0.0.1'] });

    expect(await refusal(() => assertPublic(new URL('http://localhost'), answer))).toBe(Refusal.PrivateAddress);
    expect(await refusal(() => assertPublic(new URL('http://app.localhost'), answer))).toBe(Refusal.PrivateAddress);
  });

  it('refuses a host that does not resolve', async () => {
    expect(await refusal(() => assertPublic(new URL('https://nope.test'), resolving({})))).toBe(Refusal.Unresolvable);
  });

  it('lets private hosts through only when explicitly allowed', async () => {
    expect(await refusal(() => assertPublic(new URL('http://127.0.0.1:4813'), resolving({}), { allowPrivate: true }))).toBeNull();
  });
});

describe('the connect-time lookup', () => {
  const lookupOf = (addresses: string[]) => (_host: string, cb: (error: Error | null, found: { address: string; family: number }[]) => void) =>
    cb(null, addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })));

  it('answers with public addresses', async () => {
    const lookup = createGuardedLookup(lookupOf(['93.184.216.34']));
    const result = await new Promise<{ error: Error | null; value: unknown }>((resolve) => lookup('example.com', { all: true }, (error, value) => resolve({ error, value })));

    expect(result.error).toBeNull();
    expect(result.value).toEqual([{ address: '93.184.216.34', family: 4 }]);
  });

  it('answers a single address when asked for one', async () => {
    const lookup = createGuardedLookup(lookupOf(['93.184.216.34']));
    const result = await new Promise<unknown[]>((resolve) => lookup('example.com', {}, (...args) => resolve(args)));

    expect(result).toEqual([null, '93.184.216.34', 4]);
  });

  it('fails when dns rebinds to a private address', async () => {
    const lookup = createGuardedLookup(lookupOf(['127.0.0.1']));
    const result = await new Promise<{ error: Error | null }>((resolve) => lookup('rebind.test', { all: true }, (error) => resolve({ error })));

    expect(result.error).toBeInstanceOf(CheckError);
    expect((result.error as CheckError).refusal).toBe(Refusal.PrivateAddress);
  });
});
