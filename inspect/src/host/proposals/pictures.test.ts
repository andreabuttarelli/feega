import { describe, expect, it } from 'vitest';
import { MAX_PICTURE_BYTES, PictureSide, proposalPictures, type PictureDeps } from './pictures';
import { ProposalState, type Proposal } from './proposal';

const proposal = (over: Partial<Proposal> = {}): Proposal => ({ id: 'p1', agent: 'Designer', project: 'site', route: '/pricing', line: 'Bolder hero', variant: 'v1', signal: { kind: 'manual', fingerprint: 'v1' }, state: ProposalState.Ready, at: '2026-12-22T10:00:00.000Z', ...over });

const PNG = Buffer.from('png-bytes').toString('base64');

const harness = (over: Partial<PictureDeps> = {}) => {
  const sent: Record<string, unknown>[] = [];
  const rendered: { base: string; route: string }[] = [];
  const deps: PictureDeps = {
    ready: async () => [proposal()],
    beforeUrl: () => 'http://app',
    afterUrl: async (variant) => `http://variant/${variant}`,
    render: async (base, route) => (rendered.push({ base, route }), { png: PNG }),
    ...over
  };

  return { sent, rendered, run: (id: string) => proposalPictures(deps)(id, (message) => sent.push(message)) };
};

const bySide = (sent: Record<string, unknown>[], side: PictureSide) => sent.find((message) => message.side === side);

describe('pictures of a proposal for the phone', () => {
  it('sends the page before and the variant after, one message each', async () => {
    const { sent, rendered, run } = harness();

    await run('p1');

    expect(bySide(sent, PictureSide.Before)).toEqual({ kind: 'proposal-picture', id: 'p1', side: 'before', png: PNG });
    expect(bySide(sent, PictureSide.After)).toEqual({ kind: 'proposal-picture', id: 'p1', side: 'after', png: PNG });
    expect(rendered).toContainEqual({ base: 'http://app', route: '/pricing' });
    expect(rendered).toContainEqual({ base: 'http://variant/v1', route: '/pricing' });
  });

  it('renders nothing for an id the computer does not list as ready', async () => {
    const { sent, rendered, run } = harness();

    await run('http://evil.example/x');

    expect(rendered).toEqual([]);
    expect(sent.every((message) => typeof message.reason === 'string' && message.png === undefined)).toBe(true);
  });

  it('says why when the browser cannot render', async () => {
    const { sent, run } = harness({ render: async () => ({ error: 'No headless browser is installed here, so the page cannot be rendered.' }) });

    await run('p1');

    expect(bySide(sent, PictureSide.After)).toMatchObject({ reason: expect.stringContaining('No headless browser') });
  });

  it('says why when the app is not running', async () => {
    const { sent, run } = harness({ beforeUrl: () => null, afterUrl: async () => null });

    await run('p1');

    expect(sent.map((message) => message.png)).toEqual([undefined, undefined]);
    expect(sent.every((message) => typeof message.reason === 'string')).toBe(true);
  });

  it('refuses a picture over the size one frame may carry', async () => {
    const big = Buffer.alloc(MAX_PICTURE_BYTES + 1).toString('base64');
    const { sent, run } = harness({ render: async () => ({ png: big }) });

    await run('p1');

    expect(sent.every((message) => message.png === undefined && typeof message.reason === 'string')).toBe(true);
  });

  it('has no picture for a data proposal, which changes no page', async () => {
    const { sent, rendered, run } = harness({ ready: async () => [proposal({ data: { finding: 'f', view: 'v', files: [] } })] });

    await run('p1');

    expect(rendered).toEqual([]);
    expect(sent.every((message) => typeof message.reason === 'string')).toBe(true);
  });

  it('keeps one side when the other fails', async () => {
    const { sent, run } = harness({ render: async (base) => (base === 'http://app' ? { png: PNG } : { error: 'boom' }) });

    await run('p1');

    expect(bySide(sent, PictureSide.Before)).toMatchObject({ png: PNG });
    expect(bySide(sent, PictureSide.After)).toMatchObject({ reason: 'boom' });
  });
});
