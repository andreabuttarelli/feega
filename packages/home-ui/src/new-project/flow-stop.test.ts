import { describe, expect, it } from 'vitest';
import { AskScreen, createFlow, type FlowDeps } from './flow';
import { Moment } from './machine';
import { BuildFailure, type Builder, type LookMaker } from './model';
import { looksFor } from './scripted';

const settled = () => new Promise((done) => setTimeout(done, 5));

async function building() {
  let aborted = false;
  const maker: LookMaker = {
    make: async (request, _round, slots, emit) => slots.forEach((slot) => emit({ kind: 'ready', slot, look: looksFor(request.text, 0)[slot] })),
    change: async () => undefined
  };
  const builder: Builder = {
    build: (_plan, _line, signal) => new Promise((done) => signal.addEventListener('abort', () => ((aborted = true), done({ ok: false, reason: BuildFailure.Cancelled }))))
  };
  const flow = createFlow({ askScreen: AskScreen.Calm, documents: '/docs', slowMs: 60_000, maker, builder, agents: { installed: async () => [] }, leave: () => undefined } as unknown as FlowDeps);
  flow.start('a site for my bakery');
  await settled();
  flow.looks.pick(0);
  flow.looks.choose();

  return { flow, aborted: () => aborted };
}

describe('stopping a new product', () => {
  it('cancels the build and goes back to the looks', async () => {
    const { flow, aborted } = await building();
    expect(flow.state().moment).toBe(Moment.Building);

    flow.stop();
    await settled();

    expect(aborted()).toBe(true);
    expect(flow.state().moment).toBe(Moment.Looks);
    expect(flow.state().failure).toBeNull();
  });
});
