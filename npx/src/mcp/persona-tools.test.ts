import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { personasStore } from '../../../inspect/src/host/personas-store';
import { reviewsStore } from '../../../inspect/src/host/reviews-store';
import { Device, type BuyerPersona } from '../../../inspect/src/personas/persona';
import { ReviewStatus } from '../../../inspect/src/personas/reviews';
import { personaTools } from './persona-tools';
import { Shots } from './shots';

let root = '';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'persona-tools-'));
});

const mia: BuyerPersona = { slug: '', name: 'Mia', role: 'Designer', companyType: 'Agency', goals: 'Find the price', frustrations: 'Hidden fees', techSavvy: 4, device: Device.Phone, patience: 2, priceSensitivity: 5, wouldPay: '20 a month', notes: '' };

function rig(look: Record<string, unknown> = { png: 'UE5H', look: { elements: ['h1 "Pricing"'] } }) {
  const asked: string[] = [];
  const tools = personaTools(async (path) => (asked.push(path), look), root);

  return { asked, tools };
}

describe('feega_personas_suggest', () => {
  it('returns the readme, the landing copy and the routes, so the agent can draft personas', async () => {
    writeFileSync(join(root, 'README.md'), '# Acme\nInvoices for freelancers');
    mkdirSync(join(root, 'src/routes/pricing'), { recursive: true });
    writeFileSync(join(root, 'src/routes/+page.svelte'), '<h1>Invoices that chase themselves</h1>');
    writeFileSync(join(root, 'src/routes/pricing/+page.svelte'), '<h1>Pricing</h1>');

    const out = (await rig().tools.feega_personas_suggest.run({})) as Record<string, any>;

    expect(out.readme).toContain('Invoices for freelancers');
    expect(out.landing).toContain('Invoices that chase themselves');
    expect(out.routes).toEqual(['/', '/pricing']);
    expect(out.instructions).toMatch(/feega_personas_write/);
    expect(out.instructions).toMatch(/3 or 4/);
  });

  it('lists the personas that exist, so the agent does not repeat them', async () => {
    await personasStore(root).save(mia);

    expect(((await rig().tools.feega_personas_suggest.run({})) as any).existing).toEqual(['mia']);
  });

  it('works in a folder without a readme or routes', async () => {
    expect(await rig().tools.feega_personas_suggest.run({})).toMatchObject({ readme: '', landing: '', routes: [] });
  });
});

describe('feega_personas_write', () => {
  it('saves each persona as a file in the project and answers with the slugs', async () => {
    const { slug: _slug, ...fields } = mia;

    const out = await rig().tools.feega_personas_write.run({ personas: [fields, { ...fields, name: 'Leo K' }] });

    expect(out).toEqual({ saved: ['mia', 'leo-k'] });
    expect((await personasStore(root).list()).map((p) => p.slug)).toEqual(['leo-k', 'mia']);
  });
});

describe('feega_review_screen', () => {
  it('looks at the route on the persona device and returns the picture, the persona and the ask', async () => {
    await personasStore(root).save(mia);
    const { tools, asked } = rig();

    const out = (await tools.feega_review_screen.run({ route: '/pricing', persona: 'mia' })) as Shots;

    expect(asked).toEqual(['/look?route=%2Fpricing&device=phone']);
    expect(out).toBeInstanceOf(Shots);
    expect(out.png).toBe('UE5H');
    expect(out.data.look).toEqual({ elements: ['h1 "Pricing"'] });
    expect(JSON.stringify(out.data.persona)).toContain('Hidden fees');
    expect(String(out.data.instructions)).toMatch(/feega_review_note/);
  });

  it('takes the device given over the one of the persona', async () => {
    await personasStore(root).save(mia);
    const { tools, asked } = rig();

    await tools.feega_review_screen.run({ route: '/', persona: 'mia', device: 'desktop' });

    expect(asked[0]).toContain('device=desktop');
  });

  it('hands back the open notes of that persona on that page', async () => {
    await personasStore(root).save(mia);
    await reviewsStore(root).add({ route: '/pricing', persona: 'mia', text: 'Price hidden', severity: 'friction' as never });
    await reviewsStore(root).add({ route: '/about', persona: 'mia', text: 'elsewhere', severity: 'friction' as never });

    const out = (await rig().tools.feega_review_screen.run({ route: '/pricing', persona: 'mia' })) as Shots;

    expect((out.data.notes as { text: string }[]).map((n) => n.text)).toEqual(['Price hidden']);
  });

  it('refuses a persona that does not exist and names the ones that do', async () => {
    await personasStore(root).save(mia);

    await expect(rig().tools.feega_review_screen.run({ route: '/', persona: 'zed' })).rejects.toThrow(/mia/);
  });
});

describe('feega_review_note', () => {
  it('stores a note for a persona on a page', async () => {
    const out = (await rig().tools.feega_review_note.run({ route: '/pricing', persona: 'mia', selector: 'h1', text: 'Price hidden', severity: 'friction' })) as { id: string };

    const [note] = await reviewsStore(root).list();
    expect(note).toMatchObject({ id: out.id, route: '/pricing', persona: 'mia', selector: 'h1', status: ReviewStatus.Open });
  });

  it('updates the note by id and can resolve it after a re-review', async () => {
    const note = await reviewsStore(root).add({ route: '/pricing', persona: 'mia', text: 'Price hidden', severity: 'friction' as never });
    const { tools } = rig();

    await tools.feega_review_note.run({ id: note.id, status: 'resolved' });
    await tools.feega_review_note.run({ id: note.id, text: 'Now too small' });

    expect(await reviewsStore(root).list()).toMatchObject([{ status: ReviewStatus.Resolved, text: 'Now too small' }]);
  });

  it('refuses a new note without a route, a persona or a text', async () => {
    await expect(rig().tools.feega_review_note.run({ text: 'x', severity: 'friction' })).rejects.toThrow(/route/);
  });

  it('refuses an unknown id', async () => {
    await expect(rig().tools.feega_review_note.run({ id: 'nope', text: 'x' })).rejects.toThrow(/nope/);
  });
});
