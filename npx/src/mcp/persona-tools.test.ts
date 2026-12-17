import { mkdirSync, mkdtempSync } from 'node:fs';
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
  const tools = personaTools(async (path) => (path === '/root' ? {} : (asked.push(path), look)), root);

  return { asked, tools };
}

describe('the root of the personas', () => {
  it('reads where the editor reads, even when the agent runs in a subfolder', async () => {
    const editorRoot = join(root, 'landing');
    mkdirSync(editorRoot);
    await personasStore(editorRoot).save(mia);
    const tools = personaTools(async (path) => (path === '/root' ? { root: editorRoot } : { png: 'UE5H', look: {} }), join(root, 'elsewhere'));

    const out = (await tools.feega_review_screen.run({ route: '/', persona: 'mia' })) as Shots;

    expect(JSON.stringify(out.data.persona)).toContain('Hidden fees');
  });

  it('falls back to the folder of the agent when no editor answers', async () => {
    const tools = personaTools(async () => { throw new Error('No Feega editor is running.'); }, root);

    await tools.feega_review_note.run({ route: '/', persona: 'mia', text: 'Price hidden' });

    expect((await reviewsStore(root).list()).map((n) => n.text)).toEqual(['Price hidden']);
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
    expect(String(out.data.instructions)).toMatch(/feega_review with action note/);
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
