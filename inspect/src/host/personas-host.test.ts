import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToView, type ViewMessage } from '../messages';
import { Device, PERSONAS_DIR, type BuyerPersona } from '../personas/persona';
import { ReviewStatus } from '../personas/reviews';
import { Severity } from '../webview/swarm-scenario';
import { personasHost } from './personas-host';
import { reviewsStore } from './reviews-store';

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'personas-host-'));
});

afterEach(() => rm(root, { recursive: true, force: true }));

const mia: BuyerPersona = { slug: '', name: 'Mia', role: 'Designer', companyType: '', goals: 'g', frustrations: '', techSavvy: 3, device: Device.Desktop, patience: 3, priceSensitivity: 3, wouldPay: '', notes: '' };

function rig() {
  const sent: ViewMessage[] = [];
  const host = personasHost({ root: () => root, post: (message) => void sent.push(message) });

  return { sent, host };
}

const last = <K extends ToView>(sent: ViewMessage[], kind: K) => sent.filter((m) => m.kind === kind).at(-1) as Extract<ViewMessage, { kind: K }>;

describe('personas host', () => {
  it('shows the saved personas and notes to the view', async () => {
    const { sent, host } = rig();
    await host.save(mia);
    sent.length = 0;

    await host.show();

    expect(last(sent, ToView.Personas).personas.map((p) => p.slug)).toEqual(['mia']);
    expect(last(sent, ToView.Reviews).notes).toEqual([]);
  });

  it('tells the view after saving and after removing', async () => {
    const { sent, host } = rig();

    await host.save(mia);
    expect(last(sent, ToView.Personas).personas).toHaveLength(1);

    await host.remove('mia');
    expect(last(sent, ToView.Personas).personas).toHaveLength(0);
  });

  it('marks the notes of an edited page file maybe fixed and tells the view', async () => {
    const { sent, host } = rig();
    await reviewsStore(root).add({ route: '/pricing', persona: 'mia', text: 'x', severity: Severity.Friction });

    await host.edited(join(root, 'src/routes/pricing/+page.svelte'));

    expect(last(sent, ToView.Reviews).notes[0].status).toBe(ReviewStatus.MaybeFixed);
  });

  it('says nothing when an edit touches no note', async () => {
    const { sent, host } = rig();

    await host.edited('src/lib/x.ts');

    expect(sent).toEqual([]);
  });

  it('updates and removes a note', async () => {
    const { sent, host } = rig();
    const note = await reviewsStore(root).add({ route: '/', persona: 'mia', text: 'x', severity: Severity.Friction });

    await host.updateNote(note.id, { status: ReviewStatus.Resolved });
    expect(last(sent, ToView.Reviews).notes[0].status).toBe(ReviewStatus.Resolved);

    await host.removeNote(note.id);
    expect(last(sent, ToView.Reviews).notes).toEqual([]);
  });

  it('shows a persona file written from outside, such as by an agent', async () => {
    const { sent, host } = rig();
    await mkdir(join(root, PERSONAS_DIR), { recursive: true });
    const watching = host.watch();

    const keepWriting = setInterval(() => void writeFile(join(root, PERSONAS_DIR, 'leo.md'), '---\nname: Leo\n---\n'), 200);
    await vi.waitFor(() => expect(sent.some((m) => m.kind === ToView.Personas)).toBe(true), { timeout: 5000, interval: 100 });
    clearInterval(keepWriting);
    watching.dispose();

    expect(last(sent, ToView.Personas).personas.map((p) => p.slug)).toEqual(['leo']);
  });
});
