import { describe, expect, it } from 'vitest';
import { Origin, SeoKey, type Seo, Framework } from '@feega/site-text/seo/index';
import { addressOf, renderedInto, cardOf, Hint, hintOf, Network, NETWORKS, networkCardOf, resultOf } from './seo-view';

describe('the SEO panel model', () => {
  it('counts against the title and description limits', () => {
    expect(hintOf(SeoKey.Title, '')).toMatchObject({ state: Hint.Empty, limit: 60 });
    expect(hintOf(SeoKey.Title, 'a'.repeat(60))).toMatchObject({ state: Hint.Good, count: 60 });
    expect(hintOf(SeoKey.Title, 'a'.repeat(61))).toMatchObject({ state: Hint.Long });
    expect(hintOf(SeoKey.Description, 'a'.repeat(156))).toMatchObject({ state: Hint.Long, limit: 155 });
    expect(hintOf(SeoKey.Canonical, 'https://a.co/').limit).toBeNull();
  });

  it('shows the result the way a search engine cuts it', () => {
    const out = resultOf('https://acme.com', '/blog/hello', 'a'.repeat(80), 'b'.repeat(200));

    expect(out.crumb).toBe('acme.com › blog › hello');
    expect(out.title).toHaveLength(60);
    expect(out.title.endsWith('…')).toBe(true);
    expect(out.description).toHaveLength(155);
    expect(resultOf('https://acme.com', '/', '', '').title).toBe('Untitled page');
  });

  it('resolves the social image against the preview base', () => {
    expect(addressOf('/og.png', 'http://localhost:3001/')).toBe('http://localhost:3001/og.png');
    expect(addressOf('https://cdn.co/a.png', 'http://localhost:3001')).toBe('https://cdn.co/a.png');
    expect(cardOf('https://acme.com', 'http://x', 'T', 'D', 'og.png')).toEqual({ host: 'ACME.COM', title: 'T', description: 'D', image: 'http://x/og.png' });
  });
});

describe('the network previews', () => {
  const long = { title: 'a'.repeat(120), description: 'b'.repeat(400) };

  it('lists the networks in tab order', () => {
    expect(NETWORKS).toEqual([Network.Google, Network.X, Network.LinkedIn, Network.Facebook, Network.Messages, Network.Slack]);
  });

  it.each([
    [Network.X, 2, 70, 125],
    [Network.LinkedIn, 1.91, 70, 0],
    [Network.Facebook, 1.91, 88, 110],
    [Network.Messages, 1.91, 80, 160],
    [Network.Slack, 1.91, 80, 300]
  ])('%s keeps its image ratio and cuts text at its own limits', (network, ratio, titleLimit, descriptionLimit) => {
    const card = networkCardOf(network, { origin: 'https://acme.com', base: 'https://acme.com', ...long, image: '/og.png', video: '' });

    expect(card.ratio).toBe(ratio);
    expect(card.title).toHaveLength(titleLimit);
    expect(card.description).toHaveLength(descriptionLimit);
  });

  it('shows the host the way each network writes it', () => {
    const input = { origin: 'https://acme.com', base: 'https://acme.com', title: 'T', description: 'D', image: '', video: '' };

    expect(networkCardOf(Network.Facebook, input).host).toBe('ACME.COM');
    expect(networkCardOf(Network.LinkedIn, input).host).toBe('acme.com');
    expect(networkCardOf(Network.X, input).host).toBe('From acme.com');
  });

  it('marks the card as a video when og:video is set', () => {
    const input = { origin: 'https://acme.com', base: 'https://acme.com', title: 'T', description: 'D', image: '/og.png' };

    expect(networkCardOf(Network.X, { ...input, video: '/a.mp4' }).video).toBe(true);
    expect(networkCardOf(Network.X, { ...input, video: '' }).video).toBe(false);
  });

  it('fills a field computed in code with the value the page renders, still locked', () => {
    const seo: Seo = { framework: Framework.SvelteKit, file: 'a', fields: [{ key: SeoKey.Title, value: '', origin: Origin.Locked, file: 'a', note: 'Set by the developer' }, { key: SeoKey.Description, value: 'Own', origin: Origin.Page, file: 'a', note: '' }] };

    const out = renderedInto(seo, { [SeoKey.Title]: 'Rendered', [SeoKey.Description]: 'Other' });

    expect(out!.fields).toEqual([{ ...seo.fields[0], value: 'Rendered' }, seo.fields[1]]);
    expect(renderedInto(null, {})).toBeNull();
  });
});
