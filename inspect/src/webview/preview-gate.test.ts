import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Approver, Gate, HOST_WAIT_GAVE_UP, HOST_WAIT_MS, HOST_WAIT_NOTICE, ImpactKind, ToHost, ToView, type EditAsk, type Impact } from '../messages';
import { Scope } from '@feega/live-edit/scoped-rule';
import { afterAnswer, allMessage, allMessage, applyMessage, elementMessage, heldOf, hostWait, isElsewhere, lineUp, phoneWords, sourceOfHeld, type Held } from './preview-gate';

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

  it('offers only here too when the change has no class target', () => {
    const { cls: _cls, ...alone } = ask;

    expect(phoneWords(held({ ask: alone }), shared(3)).here).toBe('Only here');
  });

  it('offers only all for a text change', () => {
    expect(phoneWords(held({ ask: { ...ask, prop: LiveProp.Text } }), shared(3)).here).toBeNull();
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

describe('questions that wait while the user picks something else', () => {
  const at = (where: string): Held => held({ ask: { ...ask, at: where } });

  it('keeps the first question and lines the second one up behind it', () => {
    const first = at('src/A.svelte:1:1');
    const second = at('src/B.svelte:2:2');

    expect(lineUp({ current: first, rest: [] }, second)).toEqual({ current: first, rest: [second] });
  });

  it('shows the question when nothing is waiting', () => {
    const only = at('src/A.svelte:1:1');

    expect(lineUp({ current: null, rest: [] }, only)).toEqual({ current: only, rest: [] });
  });

  it('replaces the question about the same element instead of stacking it', () => {
    const first = at('src/A.svelte:1:1');
    const again = { ...at('src/A.svelte:1:1'), reason: 'newer' };

    expect(lineUp({ current: first, rest: [] }, again)).toEqual({ current: again, rest: [] });
  });

  it('moves to the next question after an answer, and to none after the last', () => {
    const next = at('src/B.svelte:2:2');

    expect(afterAnswer({ current: at('src/A.svelte:1:1'), rest: [next] })).toEqual({ current: next, rest: [] });
    expect(afterAnswer({ current: next, rest: [] })).toEqual({ current: null, rest: [] });
  });

  it('knows a question is about another element than the one picked', () => {
    expect(isElsewhere(at('src/A.svelte:1:1'), 'src/B.svelte:2:2')).toBe(true);
    expect(isElsewhere(at('src/A.svelte:1:1'), 'src/A.svelte:1:1')).toBe(false);
    expect(isElsewhere(at('src/A.svelte:1:1'), null)).toBe(true);
  });

  it('gets the source of the question to put the page back', () => {
    expect(sourceOfHeld(at('src/components/Hero.tsx:4:10'))).toEqual({ file: 'src/components/Hero.tsx', line: 4, col: 10 });
  });
});

describe('the two ways to apply a held style change, the same on desktop and phone', () => {
  const { cls: _cls, ...plain } = ask;
  const elementAsk: EditAsk = { ...plain, scope: Scope.Element };
  const sent = (message: ReturnType<typeof applyMessage> | null) => (message && 'ask' in message ? message : null);

  it.each([
    ['an element ask', elementAsk],
    ['a class ask', ask]
  ])('%s: Change all writes the rule, Only here gives the element its own class', (_name, base) => {
    const all = sent(applyMessage(held({ ask: base })));
    const here = sent(elementMessage(held({ ask: base })));

    expect(all).toMatchObject({ kind: ToHost.Edit, gate: Gate.Apply });
    expect(all!.ask).toEqual(base);
    expect(here).toMatchObject({ kind: ToHost.Edit, gate: Gate.Apply, ask: { scope: Scope.Element } });
    expect((here!.ask as EditAsk).cls).toBeUndefined();
  });

  it('on the phone, Change all asks for the class scope and leaves a class target alone', () => {
    expect(sent(allMessage(held({ ask: elementAsk })))!.ask).toEqual({ ...elementAsk, scope: Scope.Class });
    expect(sent(allMessage(held({ ask })))!.ask).toEqual(ask);
  });

  it('a text change has no Only here', () => {
    expect(elementMessage(held({ ask: { ...elementAsk, prop: LiveProp.Text } }))).toBeNull();
  });
});
