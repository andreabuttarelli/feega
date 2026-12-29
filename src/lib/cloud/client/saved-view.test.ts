import { describe, expect, it } from 'vitest';
import type { SavedSummary } from '../saved-summary';
import { BarAction, savedViewOf } from './saved-view';

const NOW = Date.UTC(2026, 11, 22, 14, 40);
const DAY = 86_400_000;
const summary = (over: Partial<SavedSummary> = {}): SavedSummary => ({ linkUrl: 'https://github.com/acme/site/tree/feega/x', pullUrl: null, savedAtMs: NOW - 2 * 60_000, failures: 0, error: null, copyUntilMs: null, hasCopy: false, allowUrl: null, ...over });

describe('what the person sees about saving', () => {
  it('shows nothing before anything was tried', () => {
    expect(savedViewOf(null, { nowMs: NOW, member: true })).toBeNull();
  });

  it('shows the quiet line with the link when saving works', () => {
    expect(savedViewOf(summary(), { nowMs: NOW, member: true })).toEqual({ kind: 'saved', text: 'Saved to GitHub, 2 min ago', href: 'https://github.com/acme/site/tree/feega/x', title: null });
  });

  it('says just now inside the first minute', () => {
    expect(savedViewOf(summary({ savedAtMs: NOW - 10_000 }), { nowMs: NOW, member: true })).toMatchObject({ text: 'Saved to GitHub, just now' });
  });

  it('shows the red bar with Connect GitHub when GitHub is not connected', () => {
    expect(savedViewOf(summary({ error: 'github-not-connected', savedAtMs: null }), { nowMs: NOW, member: true })).toEqual({ kind: 'bar', text: "GitHub isn't connected. Your work isn't saved outside this cloud project.", button: { label: 'Connect GitHub', action: BarAction.Connect }, extra: null });
  });

  it('says plainly that GitHub will not let Feega save, with the button to allow it', () => {
    expect(savedViewOf(summary({ error: 'no-write' }), { nowMs: NOW, member: true })).toEqual({ kind: 'bar', text: "GitHub won't let Feega save this project yet. Your work is only in this cloud project.", button: { label: 'Allow it on GitHub', action: BarAction.Allow }, extra: null });
  });

  it('waits for a few failures before saying it is not saving', () => {
    expect(savedViewOf(summary({ failures: 2, error: 'boom' }), { nowMs: NOW, member: true })?.kind).toBe('saved');
    expect(savedViewOf(summary({ failures: 3, error: 'boom', savedAtMs: Date.UTC(2026, 11, 22, 14, 32) }), { nowMs: NOW, member: true })).toMatchObject({ kind: 'bar', text: 'Not saved since 14:32.', button: { label: 'Try again', action: BarAction.Retry } });
  });

  it('says a private copy is kept, truthfully, with the days left', () => {
    const view = savedViewOf(summary({ error: 'no-write', copyUntilMs: NOW + 14 * DAY, hasCopy: true }), { nowMs: NOW, member: true });

    expect(view).toMatchObject({ kind: 'bar', text: "GitHub won't let Feega save this project yet. Your work is safe with us for 14 days." });
  });

  it('gives a visitor the text without the button', () => {
    expect(savedViewOf(summary({ error: 'no-write' }), { nowMs: NOW, member: false })).toMatchObject({ kind: 'bar', button: null });
  });

  it('offers the download of the copy to members, never to visitors', () => {
    const kept = summary({ error: 'no-write', copyUntilMs: NOW + DAY, hasCopy: true });

    expect(savedViewOf(kept, { nowMs: NOW, member: true })).toMatchObject({ extra: { label: 'Download the copy', action: BarAction.Download } });
    expect(savedViewOf(kept, { nowMs: NOW, member: false })).toMatchObject({ extra: null });
  });

  it('still offers the copy after its 14 days while it exists', () => {
    const view = savedViewOf(summary({ error: 'no-write', copyUntilMs: NOW - DAY, hasCopy: true }), { nowMs: NOW, member: true });

    expect(view).toMatchObject({ text: "GitHub won't let Feega save this project yet. Your work is safe with us for now.", extra: { action: BarAction.Download } });
  });

  it('has no download without a copy', () => {
    expect(savedViewOf(summary({ error: 'no-write' }), { nowMs: NOW, member: true })).toMatchObject({ extra: null });
  });

  it('adds the plain sentences about files that clashed on a reopen', () => {
    const view = savedViewOf(summary({ notes: ['a.txt changed on GitHub and here. Your version stays.'] }), { nowMs: NOW, member: true });

    expect(view).toMatchObject({ kind: 'saved', notes: ['a.txt changed on GitHub and here. Your version stays.'] });
  });

  it.each([
    ['protected', "GitHub's branch rules block Feega's branch. Allow branches named feega/*. Your work is only in this cloud project."],
    ['moved', 'The saved branch changed on GitHub, so Feega did not overwrite it. Your work is only in this cloud project.'],
    ['too-big', 'Some files are too big to save to GitHub from here. Remove them or add them to .gitignore. Your work is only in this cloud project.'],
    ['failed:502', 'GitHub did not accept the save. Your work is only in this cloud project.']
  ])('tells the person about a refusal of kind %s and offers to try again', (error, text) => {
    expect(savedViewOf(summary({ error }), { nowMs: NOW, member: true })).toMatchObject({ kind: 'bar', text, button: { label: 'Try again', action: BarAction.Retry } });
  });

  it('says it waits for the owner after the person asked, with the same button to go back to GitHub', () => {
    const view = savedViewOf(summary({ error: 'no-write:asked', owner: 'anomaliaso', hasCopy: true, copyUntilMs: NOW + 3 * DAY }), { nowMs: NOW, member: true });

    expect(view).toMatchObject({ kind: 'bar', text: 'Waiting for anomaliaso to approve Feega on GitHub. Your work is safe with us for 3 days.', button: { label: 'Allow it on GitHub', action: BarAction.Allow } });
  });

  it('says saved with Feega, with the reason on hover, when the work stays in the private copy of a public repo', () => {
    const view = savedViewOf(summary({ privateOnly: true, hasCopy: true }), { nowMs: NOW, member: true });

    expect(view).toEqual({ kind: 'saved', text: 'Saved with Feega, 2 min ago', href: null, title: 'Saved with Feega. This repo is public, so it goes to GitHub only when you say so.' });
  });
});
