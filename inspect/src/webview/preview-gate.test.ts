import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Approver, HOST_WAIT_GAVE_UP, HOST_WAIT_MS, HOST_WAIT_NOTICE, ImpactKind, ToView, type EditAsk, type Impact } from '../messages';
import { heldOf, hostWait, phoneWords, type Held } from './preview-gate';

const ask: EditAsk = { at: 'src/Hero.svelte:1:1', prop: LiveProp.Color, value: 'blue', css: { color: 'blue' }, cls: { name: 'hero', file: 'src/Hero.css' } };
const files = [{ path: 'src/Hero.css', line: 1, removed: ['color: red;'], added: ['color: blue;'] }];
const held = (over: Partial<Held> = {}): Held => ({ ask, reason: 'x', files, ...over });
const shared = (elements: number): Impact => ({ kind: ImpactKind.Class, name: 'hero', elements, files: [] });

describe('who the bar says wants the change', () => {
  it('names the guest whose change waits for the host', () => {
    const asked = { kind: ToView.Preview as const, ask, reason: 'x', files, by: { userId: 'ada', name: 'Ada', approver: Approver.Host } };

    expect(heldOf(asked).by).toBe('Ada');
  });

  it('names nobody when a member asks about their own change', () => {
    const asked = { kind: ToView.Preview as const, ask, reason: 'x', files, by: { userId: 'ada', name: 'Ada', approver: Approver.Self } };

    expect(heldOf(asked).by).toBeUndefined();
  });
});

describe('the question about a change on a phone', () => {
  it('says how many places a shared colour is used in, and offers all or only here', () => {
    const words = phoneWords(held(), shared(8));

    expect(words).toEqual({ sentence: 'This colour is used in 8 places.', all: 'Change all', here: 'Only here' });
  });

  it('offers only all when the change cannot be kept to the element', () => {
    const { cls: _cls, ...alone } = ask;

    expect(phoneWords(held({ ask: alone }), shared(3)).here).toBeNull();
  });

  it('says a change of unknown reach may touch other places, without the technical reason', () => {
    const words = phoneWords(held({ reason: 'the rule lands in a global stylesheet' }), { kind: ImpactKind.Unknown, reason: 'the rule lands in a global stylesheet' });

    expect(words.sentence).toBe('This colour may be used in other places.');
  });

  it('never says host', () => {
    const words = phoneWords(held(), shared(2));

    expect(JSON.stringify(words).toLowerCase()).not.toContain('host');
  });
});

describe('a change that waits for the host', () => {
  const clock = () => {
    const timers: { at: number; run: () => void }[] = [];
    let now = 0;

    return {
      set: (run: () => void, ms: number) => void timers.push({ at: now + ms, run }),
      tick: (ms: number) => {
        now += ms;
        timers.filter((timer) => timer.at <= now).forEach((timer) => timer.run());
      }
    };
  };

  it('says nothing was saved and goes back when the host has not answered in five seconds', () => {
    const time = clock();
    const log: string[] = [];
    const wait = hostWait({ set: time.set, current: () => HOST_WAIT_NOTICE, goBack: () => log.push('back'), say: (text) => log.push(text) });

    wait.start();
    time.tick(HOST_WAIT_MS - 1);

    expect(log).toEqual([]);

    time.tick(1);

    expect(log).toEqual(['back', HOST_WAIT_GAVE_UP]);
  });

  it('leaves the change alone when the host answered in time', () => {
    const time = clock();
    const log: string[] = [];
    let shown: string | undefined = HOST_WAIT_NOTICE;
    const wait = hostWait({ set: time.set, current: () => shown, goBack: () => log.push('back'), say: (text) => log.push(text) });

    wait.start();
    shown = undefined;
    time.tick(HOST_WAIT_MS);

    expect(log).toEqual([]);
  });
});
