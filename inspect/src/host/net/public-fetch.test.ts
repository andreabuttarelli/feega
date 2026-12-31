import { describe, expect, it, vi } from 'vitest';
import { isPublicAddress, publicFetch } from './public-fetch';

describe('a public address', () => {
  it.each(['127.0.0.1', '10.0.0.4', '172.16.0.1', '172.31.9.9', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', 'ff02::1', 'nonsense'])('is not %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it.each(['93.184.216.34', '172.32.0.1', '8.8.8.8', '2606:4700::1111'])('is %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });
});

const page = (status = 200, location?: string) => new Response(null, { status, headers: location ? { location } : {} });

describe('fetching a page someone else chose', () => {
  const resolve = async (host: string) => (host === 'inside.test' ? ['93.184.216.34', '10.0.0.4'] : ['93.184.216.34']);

  it('refuses a name that resolves to a private address', async () => {
    const send = vi.fn(async () => page());

    await expect(publicFetch({ resolve, send })('https://inside.test/')).rejects.toThrow('private');
    expect(send).not.toHaveBeenCalled();
  });

  it.each(['http://127.0.0.1:3000/', 'http://[::1]/', 'http://2130706433/', 'file:///etc/passwd'])('refuses %s', async (url) => {
    const send = vi.fn(async () => page());

    await expect(publicFetch({ resolve: async () => ['93.184.216.34'], send })(url)).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it('checks every redirect', async () => {
    const send = vi.fn(async () => page(302, 'http://169.254.169.254/latest'));

    await expect(publicFetch({ resolve, send })('https://ok.test/')).rejects.toThrow('private');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('follows a public redirect and gives up on a loop', async () => {
    const once = vi.fn().mockResolvedValueOnce(page(301, '/next')).mockResolvedValueOnce(page());
    expect((await publicFetch({ resolve, send: once })('https://ok.test/')).status).toBe(200);
    expect(once.mock.calls[1][0]).toBe('https://ok.test/next');

    await expect(publicFetch({ resolve, send: async () => page(302, '/again') })('https://ok.test/')).rejects.toThrow('redirects');
  });
});
