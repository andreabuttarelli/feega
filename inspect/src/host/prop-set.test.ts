import { describe, expect, it } from 'vitest';
import type { ApplyAsk } from '../messages';
import { PropKind, type PropControl } from '../../../packages/source-map/src/prop-model';
import { controlsReply, setProps, type SetDeps } from './prop-set';

const CONTROLS: PropControl[] = [
  { name: 'title', kind: PropKind.Text, required: true },
  { name: 'size', kind: PropKind.Select, required: false, options: ['sm', 'md', 'lg'] },
  { name: 'opacity', kind: PropKind.Number, required: false, min: 0, max: 1 },
  { name: 'secret', kind: PropKind.Text, required: false, hidden: true },
  { name: 'onPick', kind: PropKind.Callback, required: false }
];

function setup(controls: PropControl[] | null = CONTROLS, outcome: { ok: true } | { ok: false; reason: string } = { ok: true }) {
  const applied: ApplyAsk[] = [];
  const deps: SetDeps = {
    controls: async () => controls,
    apply: async (ask) => (applied.push(ask), outcome)
  };

  return { deps, applied };
}

const ASK = { component: 'src/Card.tsx', usage: 'src/Home.tsx:10:5' };

describe('setProps', () => {
  it('writes valid values and removals through the same path as the UI', async () => {
    const { deps, applied } = setup();

    const out = await setProps(deps, { ...ASK, set: { title: 'Hi', size: 'lg', opacity: 0.5 }, remove: ['size'].slice(1) });

    expect(out).toEqual({ ok: true, set: ['title', 'size', 'opacity'], removed: [] });
    expect(applied).toEqual([{ component: 'src/Card.tsx', usage: 'src/Home.tsx:10:5', set: { title: 'Hi', size: 'lg', opacity: 0.5 }, remove: [] }]);
  });

  it('resets a prop by removing it', async () => {
    const { deps, applied } = setup();

    expect(await setProps(deps, { ...ASK, remove: ['title'] })).toEqual({ ok: true, set: [], removed: ['title'] });
    expect(applied[0].remove).toEqual(['title']);
  });

  it('refuses an unknown prop and lists the known ones', async () => {
    const { deps, applied } = setup();

    const out = await setProps(deps, { ...ASK, set: { nope: 1 } });

    expect(out).toMatchObject({ ok: false });
    expect(out.ok ? '' : out.errors[0]).toMatch(/nope.*title, size, opacity/);
    expect(applied).toEqual([]);
  });

  it('refuses an invalid value with the reason of the control', async () => {
    const { deps, applied } = setup();

    const out = await setProps(deps, { ...ASK, set: { opacity: 4, size: 'xl' } });

    expect(out.ok ? [] : out.errors).toEqual(['opacity: the number must be between 0 and 1', 'size: use one of sm, md, lg']);
    expect(applied).toEqual([]);
  });

  it('refuses hidden props and handlers', async () => {
    const { deps } = setup();

    const out = await setProps(deps, { ...ASK, set: { secret: 'x', onPick: 'x' } });

    expect(out.ok ? [] : out.errors).toEqual(['secret: hidden by the component author', 'onPick: stays in code and cannot be set from outside']);
  });

  it('writes nothing when one of several values is invalid', async () => {
    const { deps, applied } = setup();

    await setProps(deps, { ...ASK, set: { title: 'ok', opacity: 9 } });

    expect(applied).toEqual([]);
  });

  it('says when the props of the component cannot be read', async () => {
    const { deps } = setup(null);

    expect(await setProps(deps, { ...ASK, set: { title: 'x' } })).toEqual({ ok: false, errors: ['The props of src/Card.tsx could not be read.'] });
  });

  it('passes the failure of the write back', async () => {
    const { deps } = setup(CONTROLS, { ok: false, reason: 'usage not found' });

    expect(await setProps(deps, { ...ASK, set: { title: 'x' } })).toEqual({ ok: false, errors: ['usage not found'] });
  });

  it('normalises a date the way the control does', async () => {
    const { deps, applied } = setup([{ name: 'when', kind: PropKind.Date, required: false }]);

    await setProps(deps, { ...ASK, set: { when: '2026-02-03' } });

    expect(applied[0].set).toEqual({ when: { $date: '2026-02-03T00:00:00.000Z' } });
  });
});

describe('controlsReply', () => {
  it('lists what an agent can set and leaves out hidden props and handlers', async () => {
    const { deps } = setup();

    const out = await controlsReply(deps, 'src/Card.tsx');

    expect(out).toMatchObject({ ok: true });
    expect(out.ok ? out.controls.map((c) => c.name) : []).toEqual(['title', 'size', 'opacity']);
  });
});
