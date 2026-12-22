import { describe, expect, it, vi } from 'vitest';
import { StepKind, type Flow, type LoadedFlow } from '../host/flow-record';
import { pictureFiller } from './flow-pictures';

const flowOf = (slug: string, image: string): Flow => ({ name: slug, slug, start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: 'l', src: null, box: null, image }] });
const loaded = (flow: Flow, withPicture: boolean): LoadedFlow => ({ flow, images: withPicture ? { [flow.steps[0].image]: 'data:' } : {} });

function setup(flows: LoadedFlow[], ready = true) {
  const replay = vi.fn(async (_slug: string) => ({ failure: null, error: null }));
  const filler = pictureFiller({ flows: () => flows, replay, ready: () => ready });

  return { replay, filler };
}

describe('pictureFiller', () => {
  it('replays a flow whose steps have no picture', async () => {
    const { replay, filler } = setup([loaded(flowOf('a', ''), false)]);

    await filler.poke();

    expect(replay).toHaveBeenCalledWith('a');
  });

  it('replays a flow whose picture paths exist but whose files do not', async () => {
    const { replay, filler } = setup([loaded(flowOf('a', 'a/01.webp'), false)]);

    await filler.poke();

    expect(replay).toHaveBeenCalledWith('a');
  });

  it('leaves a flow that has all its pictures alone', async () => {
    const { replay, filler } = setup([loaded(flowOf('a', 'a/01.webp'), true)]);

    await filler.poke();

    expect(replay).not.toHaveBeenCalled();
  });

  it('tries a flow once, so a step that cannot be captured does not loop', async () => {
    const { replay, filler } = setup([loaded(flowOf('a', ''), false)]);

    await filler.poke();
    await filler.poke();

    expect(replay).toHaveBeenCalledTimes(1);
  });

  it('tries a flow again once its steps change', async () => {
    const flows = [loaded(flowOf('a', ''), false)];
    const { replay, filler } = setup(flows);
    await filler.poke();

    flows[0] = loaded({ ...flowOf('a', ''), start: '/other' }, false);
    await filler.poke();

    expect(replay).toHaveBeenCalledTimes(2);
  });

  it('waits while it is not ready', async () => {
    const { replay, filler } = setup([loaded(flowOf('a', ''), false)], false);

    await filler.poke();

    expect(replay).not.toHaveBeenCalled();
  });
});

describe('missing pictures', () => {
  it('counts the flows that still lack a picture and have not been tried', async () => {
    const { filler } = setup([loaded(flowOf('a', ''), false), loaded(flowOf('b', 'b/01.webp'), true)]);

    expect(filler.missing()).toBe(1);

    await filler.poke();

    expect(filler.missing()).toBe(0);
  });
});
