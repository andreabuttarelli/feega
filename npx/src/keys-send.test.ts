import { describe, expect, it } from 'vitest';
import { KeysExit, runKeysSend, type Api, type Ports } from './keys-send';

const CODE = 'fks_code';
const REPO = 'acme/shop';
const SECRET_VALUE = 'sk_live_abcdefghijklmnop';

type Sent = { code: string; repo: string; vars: { key: string; value: string }[] };

function world(over: Partial<Ports> = {}, needed = ['PUBLIC_SUPABASE_URL', 'STRIPE_SECRET_KEY', 'PUBLIC_SITE_URL']) {
  const said: string[] = [];
  const sent: Sent[] = [];
  const asked: string[][] = [];
  const api: Api = {
    open: async () => ({ ok: true, project: 'shop', names: needed }),
    send: async (code, repo, vars) => (sent.push({ code, repo, vars }), { ok: true, names: vars.map((one) => one.key) })
  };
  const ports: Ports = {
    vars: async () => ({ PUBLIC_SUPABASE_URL: 'https://x.supabase.co', STRIPE_SECRET_KEY: SECRET_VALUE, PUBLIC_SITE_URL: 'https://a.test', UNRELATED: 'zzz' }),
    repo: async () => REPO,
    api,
    interactive: false,
    confirm: async (names) => (asked.push(names), true),
    say: (line) => said.push(line),
    ...over
  };

  return { ports, said, sent, asked };
}

const everything = (lines: string[]) => lines.join('\n');

describe('npx feega keys send', () => {
  it('sends the keys the site needs and leaves the secret ones out unless asked', async () => {
    const { ports, sent, said } = world();

    const exit = await runKeysSend({ code: CODE, include: [] }, ports);

    expect(exit).toBe(KeysExit.Done);
    expect(sent).toEqual([{ code: CODE, repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'https://x.supabase.co' }, { key: 'PUBLIC_SITE_URL', value: 'https://a.test' }] }]);
    expect(everything(said)).toContain('Left out: STRIPE_SECRET_KEY. Send it with --include STRIPE_SECRET_KEY.');
  });

  it('sends a secret key named with --include', async () => {
    const { ports, sent } = world();

    await runKeysSend({ code: CODE, include: ['STRIPE_SECRET_KEY'] }, ports);

    expect(sent[0].vars.map((one) => one.key)).toEqual(['PUBLIC_SUPABASE_URL', 'STRIPE_SECRET_KEY', 'PUBLIC_SITE_URL']);
  });

  it('never sends a key the site does not need, even when asked', async () => {
    const { ports, sent, said } = world();

    await runKeysSend({ code: CODE, include: ['UNRELATED'] }, ports);

    expect(sent[0].vars.map((one) => one.key)).not.toContain('UNRELATED');
    expect(everything(said)).toContain('UNRELATED is not one of the keys this site needs.');
  });

  it('prints names and never a value', async () => {
    const { ports, said } = world();

    await runKeysSend({ code: CODE, include: ['STRIPE_SECRET_KEY'] }, ports);

    expect(everything(said)).not.toContain(SECRET_VALUE);
    expect(everything(said)).not.toContain('https://x.supabase.co');
    expect(everything(said)).toContain('Sent 3 keys: PUBLIC_SUPABASE_URL, STRIPE_SECRET_KEY, PUBLIC_SITE_URL.');
  });

  it('says which needed keys are not in the files', async () => {
    const { ports, said } = world({ vars: async () => ({ PUBLIC_SUPABASE_URL: 'https://x.supabase.co' }) });

    await runKeysSend({ code: CODE, include: [] }, ports);

    expect(everything(said)).toContain('Not in your files: STRIPE_SECRET_KEY, PUBLIC_SITE_URL.');
  });

  it('asks in a terminal, with the names, and sends nothing when the answer is no', async () => {
    const { ports, sent, asked } = world({ interactive: true, confirm: async (names) => (asked.push(names), false) });

    const exit = await runKeysSend({ code: CODE, include: [] }, ports);

    expect(asked).toEqual([['PUBLIC_SUPABASE_URL', 'PUBLIC_SITE_URL']]);
    expect(sent).toEqual([]);
    expect(exit).toBe(KeysExit.Refused);
  });

  it('does not ask without a terminal', async () => {
    const { ports, asked } = world();

    await runKeysSend({ code: CODE, include: [] }, ports);

    expect(asked).toEqual([]);
  });

  it('stops when the folder has no GitHub remote', async () => {
    const { ports, sent, said } = world({ repo: async () => null });

    expect(await runKeysSend({ code: CODE, include: [] }, ports)).toBe(KeysExit.Refused);
    expect(sent).toEqual([]);
    expect(everything(said)).toContain('no GitHub remote');
  });

  it('stops with the reason when the code is refused', async () => {
    const { ports, sent, said } = world({ api: { open: async () => ({ ok: false, reason: 'This code has expired.' }), send: async () => ({ ok: false, reason: 'x' }) } });

    expect(await runKeysSend({ code: CODE, include: [] }, ports)).toBe(KeysExit.Refused);
    expect(sent).toEqual([]);
    expect(everything(said)).toContain('This code has expired.');
  });

  it('stops when there is nothing to send', async () => {
    const { ports, sent, said } = world({ vars: async () => ({ UNRELATED: 'zzz' }) });

    expect(await runKeysSend({ code: CODE, include: [] }, ports)).toBe(KeysExit.Refused);
    expect(sent).toEqual([]);
    expect(everything(said)).toContain('Nothing to send.');
  });
});
