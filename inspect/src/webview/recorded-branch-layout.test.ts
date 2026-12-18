import { describe, expect, it } from 'vitest';
import { StepKind, type LoadedFlow } from '../host/flow-record';
import { RECORDED_BRANCH_PITCH, RECORDED_CARD, RECORDED_GAP, layoutRecorded, recordedArrows, FRAME_GAP } from './recorded-layout';

const step = (n: number) => ({ url: `/s${n}`, kind: StepKind.Click, label: `Click 'Step ${n}'`, src: null, box: { x: 100 / 1280, y: 50 / 800, w: 200 / 1280, h: 40 / 800 }, image: `f/0${n}.webp` });
const flow = (slug: string, count = 3): LoadedFlow => ({ flow: { name: slug, slug, start: '/', viewport: { w: 1280, h: 800 }, steps: Array.from({ length: count }, (_, i) => step(i + 1)) }, images: {} });
const branchOf = (slug: string, parent: string, at: number, count = 3): LoadedFlow => {
  const made = flow(slug, count);
  made.flow.from = { flow: parent, step: at };

  return made;
};
const ORIGIN = { x: 0, y: 5000 };
const world = () => layoutRecorded([flow('a', 4), branchOf('b', 'a', 2)], ORIGIN, {}, {});
const columnX = (column: number) => column * (RECORDED_CARD.w + RECORDED_GAP);

describe('branches in the layout', () => {
  it('draws the cards of a branch from the column after the fork, one row below the parent', () => {
    const { cards } = world();
    const drawn = cards.filter((c) => c.flow === 'b');

    expect(drawn.map((c) => [c.index, c.step, c.x])).toEqual([[1, 1, columnX(2)], [2, 2, columnX(3)]]);
    expect(drawn.every((c) => c.y === cards[0].y + RECORDED_BRANCH_PITCH)).toBe(true);
  });

  it('keeps a branch inside the panel of its parent and grows the panel with it', () => {
    const alone = layoutRecorded([flow('a', 4)], ORIGIN, {}, {});
    const { rows, branches } = world();

    expect(rows.map((r) => r.slug)).toEqual(['a']);
    expect(rows[0].panelHeight).toBe(alone.rows[0].panelHeight + RECORDED_BRANCH_PITCH);
    expect(branches.map((b) => [b.slug, b.id, b.parent])).toEqual([['b', 'F1.1', 'a']]);
  });

  it('pushes the next flow down by the room its branches take', () => {
    const plain = layoutRecorded([flow('a', 4), flow('c')], ORIGIN, {}, {});
    const branched = layoutRecorded([flow('a', 4), branchOf('b', 'a', 2), flow('c')], ORIGIN, {}, {});

    expect(branched.rows[1].y - plain.rows[1].y).toBe(RECORDED_BRANCH_PITCH);
  });

  it('stacks two branches of one parent', () => {
    const { cards } = layoutRecorded([flow('a', 4), branchOf('b', 'a', 2), branchOf('c', 'a', 3)], ORIGIN, {}, {});
    const first = cards.find((c) => c.flow === 'b')!;
    const second = cards.find((c) => c.flow === 'c')!;

    expect(second.y - first.y).toBe(RECORDED_BRANCH_PITCH);
  });

  it('widens the panel when a branch runs past the end of its parent', () => {
    const { rows } = layoutRecorded([flow('a', 2), branchOf('b', 'a', 2, 5)], ORIGIN, {}, {});

    expect(rows[0].width).toBe(columnX(5) + RECORDED_CARD.w);
  });

  it('draws a branch whose parent is gone as a flow of its own', () => {
    const { rows, cards } = layoutRecorded([branchOf('b', 'missing', 2)], ORIGIN, {}, {});

    expect(rows.map((r) => r.slug)).toEqual(['b']);
    expect(cards.map((c) => c.index)).toEqual([0, 1, 2]);
  });

  it('draws a branch of a branch as a flow of its own', () => {
    const { rows } = layoutRecorded([flow('a'), branchOf('b', 'a', 1), branchOf('c', 'b', 1)], ORIGIN, {}, {});

    expect(rows.map((r) => r.slug)).toEqual(['a', 'c']);
  });
});

describe('branch captions', () => {
  it('names the first card of a branch after the action that left the fork, then its own', () => {
    const { cards } = world();
    const [first, second] = cards.filter((c) => c.flow === 'b');

    expect(first.label).toBe("Click 'Step 1' then Click 'Step 2'");
    expect(second.label).toBe("Click 'Step 3'");
  });

  it('names the first card after the fork action alone when its own step is only a page change', () => {
    const made = branchOf('b', 'a', 2, 2);
    made.flow.steps[1].kind = StepKind.Navigate;
    const [first] = layoutRecorded([flow('a', 4), made], ORIGIN, {}, {}).cards.filter((c) => c.flow === 'b');

    expect(first.label).toBe("Click 'Step 1'");
  });
});

describe('branch arrows', () => {
  it('joins the fork card to the first card of the branch with an elbow that leaves from under the fork card', () => {
    const { cards } = world();
    const arrow = recordedArrows(cards).find((a) => a.target === 'b#1')!;
    const fork = cards.find((c) => c.key === 'a#1')!;
    const first = cards.find((c) => c.key === 'b#1')!;

    expect(arrow.key).toBe('a#1>b#1');
    expect(arrow.to).toEqual({ x: first.x - FRAME_GAP, y: first.y + first.height / 2 });
    expect(arrow.from).toEqual({ x: fork.x + fork.width / 2, y: fork.y + fork.height + FRAME_GAP });
    expect(arrow.d).toBe(`M ${arrow.from.x} ${arrow.from.y} V ${arrow.to.y} H ${arrow.to.x}`);
    expect(arrow.source).toBeNull();
  });

  it('keeps joining the cards of a branch to each other, and none for the hidden first step', () => {
    const { cards } = world();

    expect(recordedArrows(cards).map((a) => a.key).sort()).toEqual(['a#0>a#1', 'a#1>a#2', 'a#1>b#1', 'a#2>a#3', 'b#1>b#2']);
  });
});
