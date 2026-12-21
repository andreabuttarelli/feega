import { describe, expect, it } from 'vitest';
import { DoubleClick, Outcome, afterDoubleClick } from './double-click-edit';

function ports(answers: boolean[], target: DoubleClick = DoubleClick.Page) {
  const calls: string[] = [];
  const queue = [...answers];

  return {
    calls,
    ports: {
      target,
      select: () => calls.push('select'),
      choose: async () => {
        calls.push('choose');
        return queue.shift() ?? false;
      },
      settle: async () => void calls.push('settle'),
      edit: () => calls.push('edit'),
      open: () => calls.push('open')
    }
  };
}

describe('a double click on a frame', () => {
  it('pins the frame before it asks for the element, so a cold frame mounts', async () => {
    const { calls, ports: p } = ports([true]);
    await afterDoubleClick(p);

    expect(calls.slice(0, 2)).toEqual(['select', 'choose']);
  });

  it('starts the edit once the element is found', async () => {
    const { calls, ports: p } = ports([true]);

    expect(await afterDoubleClick(p)).toBe(Outcome.Editing);
    expect(calls).toEqual(['select', 'choose', 'settle', 'edit']);
  });

  it('asks again when the frame was still waking, and still edits', async () => {
    const { calls, ports: p } = ports([false, true]);

    expect(await afterDoubleClick(p)).toBe(Outcome.Editing);
    expect(calls.filter((c) => c === 'choose')).toHaveLength(2);
    expect(calls).toContain('edit');
  });

  it('opens the frame when no element answers, never nothing', async () => {
    const { calls, ports: p } = ports([false, false]);

    expect(await afterDoubleClick(p)).toBe(Outcome.Opened);
    expect(calls).toContain('open');
    expect(calls).not.toContain('edit');
  });

  it('only selects on the overview, where there is no page to type in', async () => {
    const { calls, ports: p } = ports([true], DoubleClick.Overview);

    expect(await afterDoubleClick(p)).toBe(Outcome.Selected);
    expect(calls).not.toContain('edit');
  });
});
