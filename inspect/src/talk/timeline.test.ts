import { describe, expect, it } from 'vitest';
import { TalkKind, timelineRecorder } from './timeline';

function rig() {
  let now = 10_000;
  const recorder = timelineRecorder(() => now);

  return { recorder, at: (ms: number) => void (now = ms) };
}

describe('the talk timeline', () => {
  it('stamps events relative to the audio start', () => {
    const t = rig();
    t.recorder.start();
    t.at(12_500);
    t.recorder.note({ kind: TalkKind.Select, source: 'src/Hero.svelte:12', label: 'h1 Plan your launch' });
    t.at(13_000);
    t.recorder.note({ kind: TalkKind.Route, route: '/pricing' });

    expect(t.recorder.events()).toEqual([
      { t: 2500, kind: TalkKind.Select, source: 'src/Hero.svelte:12', label: 'h1 Plan your launch' },
      { t: 3000, kind: TalkKind.Route, route: '/pricing' }
    ]);
  });

  it('keeps nothing before the recording starts', () => {
    const t = rig();
    t.recorder.note({ kind: TalkKind.Click, x: 1, y: 2 });
    t.recorder.start();

    expect(t.recorder.events()).toEqual([]);
  });

  it('keeps one camera event for a pan or zoom gesture', () => {
    const t = rig();
    t.recorder.start();
    t.at(10_100);
    t.recorder.note({ kind: TalkKind.Camera, x: 0, y: 0, zoom: 1 });
    t.at(10_200);
    t.recorder.note({ kind: TalkKind.Camera, x: 40, y: 10, zoom: 1.2 });
    t.at(11_000);
    t.recorder.note({ kind: TalkKind.Camera, x: 90, y: 20, zoom: 1.5 });

    expect(t.recorder.events()).toEqual([
      { t: 200, kind: TalkKind.Camera, x: 40, y: 10, zoom: 1.2 },
      { t: 1000, kind: TalkKind.Camera, x: 90, y: 20, zoom: 1.5 }
    ]);
  });

  it('starts empty again on a new recording', () => {
    const t = rig();
    t.recorder.start();
    t.at(10_500);
    t.recorder.note({ kind: TalkKind.Device, device: 'phone' });
    t.recorder.start();

    expect(t.recorder.events()).toEqual([]);
  });

  it('records clicks and text edits', () => {
    const t = rig();
    t.recorder.start();
    t.at(10_400);
    t.recorder.note({ kind: TalkKind.Click, x: 320, y: 180 });
    t.at(10_900);
    t.recorder.note({ kind: TalkKind.Edit, source: 'src/Hero.svelte:12', text: 'Ship today' });

    expect(t.recorder.events().map((e) => e.kind)).toEqual([TalkKind.Click, TalkKind.Edit]);
  });

  it('hands the events over on stop and ignores what comes after', () => {
    const t = rig();
    t.recorder.start();
    t.at(10_500);
    t.recorder.note({ kind: TalkKind.Route, route: '/about' });
    const stopped = t.recorder.stop();
    t.recorder.note({ kind: TalkKind.Route, route: '/late' });

    expect(stopped).toEqual([{ t: 500, kind: TalkKind.Route, route: '/about' }]);
    expect(t.recorder.events()).toEqual(stopped);
  });
});
