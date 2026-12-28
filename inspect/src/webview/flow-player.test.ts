import { describe, expect, it } from 'vitest';
import { FlowAudience, StepKind, type LoadedFlow, type Step } from '../host/flow-record';
import { advance, frameAt, Motion, playStepsOf, scenesOf, seekTime, Seek, type PlayStep } from './flow-player';

const box = { x: 0.1, y: 0.2, w: 0.2, h: 0.1 };
const viewport = { w: 1000, h: 1000 };
const step = (over: Partial<PlayStep> = {}): PlayStep => ({ kind: StepKind.Click, label: 'a', url: '/', box, picture: 'data:a', broken: false, ...over });

describe('flow player timing', () => {
  it('plays the steps in order, pointer from the last target to the next', () => {
    const scenes = scenesOf([step(), step({ box: { x: 0.6, y: 0.6, w: 0.2, h: 0.2 } })], viewport);

    expect(scenes[1].start).toBe(scenes[0].end);
    expect(scenes[1].from).toEqual(scenes[0].target);
    expect(frameAt(scenes, scenes[1].start).pointer).toEqual(scenes[0].target);
    expect(frameAt(scenes, seekTime(scenes, 1, Seek.Aim)).ring).not.toBeNull();
    expect(frameAt(scenes, scenes.at(-1)!.end)).toMatchObject({ index: 1, leave: 0 });
  });

  it('slides by the distance scrolled, one screen at most, from zero on a new page', () => {
    const scrolled = (scroll: number, url = '/') => step({ kind: StepKind.Scroll, box: null, scroll, url });
    const shifts = scenesOf([scrolled(300), scrolled(500), scrolled(9000), scrolled(100, '/b'), step({ url: '/b' })], viewport).map((scene) => scene.shift);

    expect(shifts).toEqual([0.3, 0.2, 1, 0.1, 0]);
  });

  it('shows no pointer without a box, a picture or a screen', () => {
    const scenes = scenesOf([step({ kind: StepKind.Navigate, box: null }), step({ picture: null }), step({ kind: StepKind.Tool, picture: null, box: null })], viewport);

    for (const scene of scenes) {
      expect(frameAt(scenes, scene.start + scene.approach).pointer).toBeNull();
      expect(scene.end).toBeGreaterThan(scene.start);
    }
  });

  it('types the value while the input step acts', () => {
    const scenes = scenesOf([step({ kind: StepKind.Input, value: 'hello' })], viewport);

    expect(frameAt(scenes, scenes[0].start).typed).toBeNull();
    expect(frameAt(scenes, scenes[0].end).typed).toBe('hello');
  });

  it('hovers and presses keys without a click, naming the keys', () => {
    const scenes = scenesOf([step({ gesture: { type: 'hover' } }), step({ gesture: { type: 'key', keys: ['ArrowDown', 'Enter'] } })], viewport);

    for (const scene of scenes) {
      expect(frameAt(scenes, scene.start + scene.approach + 1)).toMatchObject({ down: false, ripple: null });
    }
    expect(frameAt(scenes, scenes[0].start + scenes[0].approach).keys).toBeNull();
    expect(frameAt(scenes, scenes[1].start + scenes[1].approach).keys).toBe('Down Enter');
  });

  it('drags from the grabbed point by the recorded distance, held down on the way', () => {
    const scenes = scenesOf([step({ gesture: { type: 'drag', dx: 400, dy: 0, from: { x: 0.25, y: 0.5 } } }), step()], viewport);
    const aim = scenes[0].start + scenes[0].approach;
    const grabbed = frameAt(scenes, aim).pointer!;
    const onTheWay = frameAt(scenes, aim + 500);

    expect([grabbed.x, grabbed.y]).toEqual([expect.closeTo(0.15), expect.closeTo(0.25)]);
    expect(onTheWay.down).toBe(true);
    expect(onTheWay.pointer!.x).toBeGreaterThan(grabbed.x);
    expect(frameAt(scenes, aim + scenes[0].act)).toMatchObject({ down: false, pointer: { x: expect.closeTo(0.55) } });
    expect(scenes[1].from.x).toBeCloseTo(0.55);
  });

  it('runs at the chosen speed, stops at the end and jumps without motion when asked', () => {
    const scenes = scenesOf([step(), step()], viewport);

    expect(advance(scenes, 0, 100, 4)).toBe(400);
    expect(advance(scenes, 0, 1e9, 1)).toBe(scenes[1].end);
    expect(frameAt(scenes, 1, Motion.Reduced).pointer).toEqual(scenes[0].target);
  });

  it('plays a branch as the shared steps of its flow and then its own', () => {
    const saved = (label: string): Step => ({ url: '/', kind: StepKind.Click, label, src: null, box, image: label });
    const loaded = (slug: string, labels: string[], from?: { flow: string; step: number }): LoadedFlow => ({ flow: { name: slug, slug, start: '/', viewport, audience: FlowAudience.Human, steps: labels.map(saved), from }, images: Object.fromEntries(labels.map((label) => [label, `data:${label}`])) });
    const flows = [loaded('main', ['a', 'b', 'c']), loaded('side', ['d'], { flow: 'main', step: 2 })];

    const played = playStepsOf(flows, 'side', { 'main#0': { status: 'broken' as never } });

    expect(played.steps.map((one) => one.picture)).toEqual(['data:a', 'data:d']);
    expect(played.shared).toBe(1);
  });
});
