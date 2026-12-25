import { describe, expect, it } from 'vitest';
import { AgentProblemKind, FlowAudience, StepKind, type Flow, type LoadedFlow } from '../host/flow-record';
import { DeviceMode } from './flow-devices.svelte';
import { FlowMark } from './flow-status';
import { attentionOf, journeysShown } from './journeys';

const journey = (slug: string, more: Partial<Flow> = {}): LoadedFlow => ({ flow: { name: slug, slug, start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: `/${slug}`, kind: StepKind.Click, label: `Click '${slug}'`, src: null, box: null, image: '' }], ...more }, images: {} });
const slugs = (flows: LoadedFlow[]) => flows.map((one) => one.flow.slug);
const people = { audience: FlowAudience.Human, mode: DeviceMode.Desktop, query: '' };

describe('journeys', () => {
  const all = [journey('login'), journey('locked', { from: { flow: 'login', step: 1 } }), journey('phone', { viewport: { w: 390, h: 844 } }), journey('api', { audience: FlowAudience.Agent })];

  it('keeps a branch with the audience of its parent', () => {
    expect(slugs(journeysShown(all, people))).toEqual(['login', 'locked']);
    expect(slugs(journeysShown(all, { ...people, audience: FlowAudience.Agent }))).toEqual(['api']);
  });

  it('keeps the whole family when the search finds a branch', () => {
    expect(slugs(journeysShown(all, { ...people, query: 'LOCKED' }))).toEqual(['login', 'locked']);
    expect(journeysShown(all, { ...people, query: 'nothing' })).toEqual([]);
  });

  it('counts only broken journeys and real findings', () => {
    const finding = { step: 0, kind: AgentProblemKind.NoFeedback, message: 'none' };
    const flows = [journey('a'), journey('b', { findings: [finding, finding] })];

    expect(attentionOf(flows, { a: FlowMark.Broken, b: FlowMark.Recheck })).toEqual({ broken: ['a'], findings: 2, withFindings: 'b' });
    expect(attentionOf(flows, {}).broken).toEqual([]);
  });
});
