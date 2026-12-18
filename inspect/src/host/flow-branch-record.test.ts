import { describe, expect, it } from 'vitest';
import { StepKind, parseFlow, serializeFlow, type Flow } from './flow-record';

const flow = (): Flow => ({ name: 'Onboarding', slug: 'onboarding', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'Sign up'", src: 'src/routes/+page.svelte:4:3', box: { x: 0.01, y: 0.02, w: 0.06, h: 0.04 }, image: 'onboarding/01.webp' }] });
const branch = (): Flow => ({ ...flow(), name: 'Forgot', slug: 'forgot', from: { flow: 'onboarding', step: 1 } });

describe('a flow that forks from another', () => {
  it('keeps where it forks from through a save and a load', () => {
    expect(parseFlow(serializeFlow(branch()))?.from).toEqual({ flow: 'onboarding', step: 1 });
  });

  it('still reads a flow file written before branches, without a fork', () => {
    const loaded = parseFlow(serializeFlow(flow()));

    expect(loaded).not.toBeNull();
    expect(loaded && 'from' in loaded).toBe(false);
  });

  it('refuses a fork that names no flow or a step below one', () => {
    expect(parseFlow(JSON.stringify({ ...flow(), from: { flow: 5, step: 1 } }))).toBeNull();
    expect(parseFlow(JSON.stringify({ ...flow(), from: { flow: 'onboarding', step: 0 } }))).toBeNull();
  });
});
