import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { Next, mailbox } from './mailbox';
import { ActionKind, type Action, type LivePersona, type Result, type Turn } from './types';

const ada: LivePersona = { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 5 };
const bo: LivePersona = { ...ada, id: 'bo', name: 'Bo' };
const turnOf = (persona: LivePersona, step = 1): Turn => ({ persona, step, stepsLeft: 4, last: null, url: '/', title: '', text: '', screenshot: null, elements: [] });
const CLICK: Action = { kind: ActionKind.Click, ref: 'e0' };

function rig(waitMs = 5) {
  const sent: [string, Action][] = [];
  const box = mailbox({ send: (persona, action) => void sent.push([persona, action]), waitMs });

  return { box, sent };
}

describe('mailbox', () => {
  it('says there is no run before one begins', async () => {
    const { box } = rig();

    expect(await box.next()).toEqual({ kind: Next.NoRun });
  });

  it('hands out the pending turns of the personas round robin', async () => {
    const { box } = rig();
    box.begin([ada, bo]);
    box.offer(turnOf(ada));
    box.offer(turnOf(bo));

    const first = await box.next();
    const second = await box.next();

    expect([first, second].map((r) => r.kind === Next.Turn && r.turn.persona.id)).toEqual(['ada', 'bo']);
  });

  it('does not hand the same turn out twice', async () => {
    const { box } = rig();
    box.begin([ada]);
    box.offer(turnOf(ada));
    await box.next();

    expect(await box.next()).toEqual({ kind: Next.Waiting });
  });

  it('wakes a waiting next when a turn arrives', async () => {
    const { box } = rig(1000);
    box.begin([ada]);
    const waiting = box.next();
    box.offer(turnOf(ada));

    expect((await waiting).kind).toBe(Next.Turn);
  });

  it('forwards an act of a persona with a handed turn, once', async () => {
    const { box, sent } = rig();
    box.begin([ada]);
    box.offer(turnOf(ada));
    await box.next();

    expect(box.act('ada', CLICK)).toEqual({ ok: true });
    expect(box.act('ada', CLICK)).toMatchObject({ ok: false });
    expect(sent).toEqual([['ada', CLICK]]);
  });

  it('keeps the turn open after a note so the agent can still act', async () => {
    const { box, sent } = rig();
    box.begin([ada]);
    box.offer(turnOf(ada));
    await box.next();
    const note: Action = { kind: ActionKind.Note, text: 'Hard to find', severity: Severity.Friction };

    expect(box.act('ada', note)).toEqual({ ok: true });
    expect(box.act('ada', CLICK)).toEqual({ ok: true });
    expect(sent.map(([, a]) => a.kind)).toEqual([ActionKind.Note, ActionKind.Click]);
  });

  it('refuses an act for a persona that was not handed a turn', () => {
    const { box } = rig();
    box.begin([ada]);

    expect(box.act('ada', CLICK)).toMatchObject({ ok: false });
    expect(box.act('ghost', CLICK)).toMatchObject({ ok: false });
  });

  it('reports the results once every persona has finished', async () => {
    const { box } = rig();
    box.begin([ada, bo]);
    const results: Result[] = [{ persona: 'ada', success: true, summary: 'ok', steps: 3 }, { persona: 'bo', success: false, summary: 'stuck', steps: 5 }];
    box.finish(results[0]);
    box.finish(results[1]);

    expect(await box.next()).toEqual({ kind: Next.Finished, results });
  });

  it('forgets everything when stopped', async () => {
    const { box } = rig();
    box.begin([ada]);
    box.offer(turnOf(ada));
    box.stop();

    expect(await box.next()).toEqual({ kind: Next.NoRun });
  });
});
