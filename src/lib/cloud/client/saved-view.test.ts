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
    expect(savedViewOf(summary(), { nowMs: NOW, member: true })).toEqual({ kind: 'saved', text: 'Saved to GitHub, 2 min ago', href: 'https://github.com/acme/site/tree/feega/x' });
  });

  it('says just now inside the first minute', () => {
    expect(savedViewOf(summary({ savedAtMs: NOW - 10_000 }), { nowMs: NOW, member: true })).toMatchObject({ text: 'Saved to GitHub, just now' });
  });

  it('shows the red bar with Connect GitHub when GitHub is not connected', () => {
    expect(savedViewOf(summary({ error: 'github-not-connected', savedAtMs: null }), { nowMs: NOW, member: true })).toEqual({ kind: 'bar', text: "GitHub isn't connected. Your work isn't saved outside this machine.", button: { label: 'Connect GitHub', action: BarAction.Connect }, extra: null });
  });

  it('shows Allow access when GitHub refuses the write', () => {
    expect(savedViewOf(summary({ error: 'no-write' }), { nowMs: NOW, member: true })).toEqual({ kind: 'bar', text: "Feega can't write to this repository.", button: { label: 'Allow access', action: BarAction.Allow }, extra: null });
  });

  it('waits for a few failures before saying it is not saving', () => {
    expect(savedViewOf(summary({ failures: 2, error: 'boom' }), { nowMs: NOW, member: true })?.kind).toBe('saved');
    expect(savedViewOf(summary({ failures: 3, error: 'boom', savedAtMs: Date.UTC(2026, 11, 22, 14, 32) }), { nowMs: NOW, member: true })).toMatchObject({ kind: 'bar', text: 'Not saved since 14:32.', button: { label: 'Try again', action: BarAction.Retry } });
  });

  it('says a private copy is kept, truthfully, with the days left', () => {
    const view = savedViewOf(summary({ error: 'no-write', copyUntilMs: NOW + 14 * DAY, hasCopy: true }), { nowMs: NOW, member: true });

    expect(view).toMatchObject({ kind: 'bar', text: "Feega can't write to this repository. A private copy is kept for 14 days." });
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

    expect(view).toMatchObject({ text: "Feega can't write to this repository. A private copy is still kept.", extra: { action: BarAction.Download } });
  });

  it('has no download without a copy', () => {
    expect(savedViewOf(summary({ error: 'no-write' }), { nowMs: NOW, member: true })).toMatchObject({ extra: null });
  });

  it('adds the plain sentences about files that clashed on a reopen', () => {
    const view = savedViewOf(summary({ notes: ['a.txt changed on GitHub and here. Your version stays.'] }), { nowMs: NOW, member: true });

    expect(view).toMatchObject({ kind: 'saved', notes: ['a.txt changed on GitHub and here. Your version stays.'] });
  });
});
