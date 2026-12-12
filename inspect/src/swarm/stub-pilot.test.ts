import { describe, expect, it } from 'vitest';
import { Screen, Severity } from '../webview/swarm-scenario';
import { startMood } from './mood';
import { stubPilot, stubVerdict } from './stub-pilot';
import { Buy } from './verdict';
import { ActionKind, Role, type Element, type LivePersona, type Turn } from './types';

const persona: LivePersona = { id: 'ada', name: 'Ada', goal: 'sign up for the product', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 8 };
const el = (ref: string, text: string, role: Role, extra: Partial<Element> = {}): Element => ({ ref, text, role, rect: { x: 0, y: 0, w: 120, h: 40 }, ...extra });
const turn = (elements: Element[], extra: Partial<Turn> = {}): Turn => ({ mood: startMood(), persona, step: 1, stepsLeft: 7, last: null, url: '/', title: '', text: '', screenshot: null, elements, ...extra });
const quiet = async () => undefined;

describe('stubPilot', () => {
  it('clicks the link whose text and address match the goal', async () => {
    const pilot = stubPilot();

    const move = await pilot.decide(turn([el('e0', 'Pricing', Role.Link, { href: '/pricing' }), el('e1', 'Start free', Role.Link, { href: '/signup' })]), quiet);

    expect(move).toEqual({ kind: ActionKind.Click, ref: 'e1' });
  });

  it('fills the empty fields with fake data, one at a time, then submits', async () => {
    const pilot = stubPilot();
    const form = [el('e0', 'Email', Role.Input, { type: 'text' }), el('e1', 'Create account', Role.Button)];

    const first = await pilot.decide(turn(form), quiet);
    const second = await pilot.decide(turn(form, { step: 2 }), quiet);

    expect(first).toEqual({ kind: ActionKind.Type, ref: 'e0', text: 'test@example.com' });
    expect(second).toEqual({ kind: ActionKind.Click, ref: 'e1' });
  });

  it('finishes with success when the page after the submit shows no error', async () => {
    const pilot = stubPilot();
    const form = [el('e0', 'Email', Role.Input), el('e1', 'Create account', Role.Button)];
    await pilot.decide(turn(form), quiet);
    await pilot.decide(turn(form, { step: 2 }), quiet);

    const move = await pilot.decide(turn(form, { step: 3, text: 'You are in. Check your inbox.' }), quiet);

    expect(move).toMatchObject({ kind: ActionKind.Done, success: true, summary: 'Finished: sign up for the product (on /)' });
  });

  it('leaves a blocker note and fails when the page after the submit shows an error', async () => {
    const pilot = stubPilot();
    const notes: [string, Severity][] = [];
    const form = [el('e0', 'Email', Role.Input), el('e1', 'Create account', Role.Button)];
    await pilot.decide(turn(form), quiet);
    await pilot.decide(turn(form, { step: 2 }), quiet);

    const move = await pilot.decide(turn(form, { step: 3, text: 'Something went wrong. Try again later.' }), async (text, severity) => void notes.push([text, severity]));

    expect(move).toMatchObject({ kind: ActionKind.Done, success: false });
    expect(notes).toEqual([['The page showed an error after the form was sent: Something went wrong. Try again later.', Severity.Blocker]]);
  });

  it('scrolls once when nothing matches, then gives up with a note', async () => {
    const pilot = stubPilot();
    const bare = [el('e0', 'About', Role.Link, { href: '/about' })];
    const notes: string[] = [];

    const first = await pilot.decide(turn(bare), quiet);
    const second = await pilot.decide(turn(bare, { step: 2 }), async (text) => void notes.push(text));

    expect(first).toMatchObject({ kind: ActionKind.Scroll });
    expect(second).toMatchObject({ kind: ActionKind.Done, success: false });
    expect(notes).toEqual(['Could not find a way to sign up for the product']);
  });

  it('notes a tap target that is too small on a phone', async () => {
    const pilot = stubPilot();
    const phone = { ...persona, screen: Screen.Phone };
    const notes: string[] = [];
    const tiny = el('e0', 'Start free', Role.Link, { href: '/signup', rect: { x: 0, y: 0, w: 60, h: 18 } });

    const move = await pilot.decide(turn([tiny], { persona: phone }), async (text) => void notes.push(text));

    expect(move).toEqual({ kind: ActionKind.Click, ref: 'e0' });
    expect(notes).toEqual(['"Start free" is small to tap on a phone']);
  });

  it('does not click the same link twice from the same page', async () => {
    const pilot = stubPilot();
    const page = [el('e0', 'Start free', Role.Link, { href: '/signup' })];

    await pilot.decide(turn(page), quiet);
    const again = await pilot.decide(turn(page, { step: 2 }), quiet);

    expect(again.kind).not.toBe(ActionKind.Click);
  });

  it('closes a success with a verdict that follows the mood', async () => {
    const pilot = stubPilot();
    const form = [el('e0', 'Email', Role.Input), el('e1', 'Create account', Role.Button)];
    await pilot.decide(turn(form), quiet);
    await pilot.decide(turn(form, { step: 2 }), quiet);

    const move = await pilot.decide(turn(form, { step: 3, text: 'You are in. 12 a month after the trial.' }), quiet);

    expect(move).toMatchObject({ kind: ActionKind.Done, success: true, verdict: { wouldBuy: Buy.Yes, wouldSignUp: true, price: { reaction: 'fair' } } });
  });

  it('answers an abandonment with a no and a quote about leaving', async () => {
    const pilot = stubPilot();

    const move = await pilot.decide(turn([], { abandoned: 'no progress' }), quiet);

    expect(move).toMatchObject({ kind: ActionKind.Done, success: false, verdict: { wouldBuy: Buy.No, wouldSignUp: false, topObjection: 'no progress' } });
    expect((move as { verdict: { quote: string } }).verdict.quote).toMatch(/so I left/);
  });
});

describe('stubVerdict', () => {
  const mood = { patience: 20, satisfaction: 80, frustration: 40, confusion: 10 };

  it('is deterministic and keeps ratings in 1 to 5 and nps in 0 to 10', () => {
    const a = stubVerdict('Find the price', true, mood, '', false);

    expect(a).toEqual(stubVerdict('Find the price', true, mood, '', false));
    expect(a.needFit).toBeGreaterThanOrEqual(1);
    expect(a.trust).toBeLessThanOrEqual(5);
    expect(a.nps).toBeLessThanOrEqual(10);
    expect(stubVerdict('x', false, { ...mood, satisfaction: 0, frustration: 100 }, 'r', false).nps).toBe(0);
  });

  it('only reacts to a price when one was seen', () => {
    expect(stubVerdict('x', true, mood, '', false).price).toBeNull();
    expect(stubVerdict('x', true, mood, '', true).price).not.toBeNull();
  });
});
