import { afterEach, describe, expect, it, vi } from 'vitest';
import { MANY, everyMatch, narrowTo, resolveKey, selectorReads, type Candidate } from './selector-match';
import { calmWatch, CALM_MS } from './calm';
import { waitsForTheHand } from './calm-messages';
import { ToView } from '../messages';

const candidate = (source: string, text: string, colour = 'rgb(255, 255, 255)'): Candidate => ({ source, text, colour });

describe('narrowTo', () => {
  it('keeps the only match', () => {
    expect(narrowTo([candidate('a.svelte:3:1', 'Hi')], '')).toEqual(['a.svelte:3:1']);
  });

  it('gives up on a generic selector with nothing to narrow by', () => {
    expect(narrowTo([candidate('a:1:1', 'Buy now'), candidate('a:2:1', 'Faint')], '')).toEqual([]);
  });

  it('narrows by the text in the snippet', () => {
    expect(narrowTo([candidate('a:1:1', 'Buy now'), candidate('a:2:1', 'Faint text')], 'Faint text')).toEqual(['a:2:1']);
  });

  it('narrows by a colour named in the snippet', () => {
    const found = [candidate('a:1:1', 'Buy now'), candidate('a:2:1', 'Faint', 'rgb(42, 49, 88)')];
    expect(narrowTo(found, '1.5:1 (need 4.5:1) — text #2a3158 on #0b1020')).toEqual(['a:2:1']);
  });

  it('gives up when the snippet still fits several', () => {
    const found = [candidate('a:1:1', 'x', 'rgb(42, 49, 88)'), candidate('a:2:1', 'y', 'rgb(42, 49, 88)')];
    expect(narrowTo(found, 'text #2a3158')).toEqual([]);
  });
});

describe('every match or none', () => {
  it('lists each distinct source', () => {
    const found = [candidate('a:1:1', ''), candidate('a:2:1', ''), candidate('a:1:1', '')];
    expect(everyMatch(found)).toEqual(['a:1:1', 'a:2:1']);
  });

  it('gives none when there are too many', () => {
    const found = Array.from({ length: MANY + 1 }, (_, at) => candidate(`a:${at}:1`, ''));
    expect(everyMatch(found)).toEqual([]);
  });
});

it('keys a selector with its snippet', () => {
  expect(resolveKey('p', 'x')).not.toBe(resolveKey('p', 'y'));
});

import { everyMatch } from './selector-match';

describe('while the hand moves the canvas', () => {
  afterEach(() => vi.useRealTimers());

  it('asks the page for no element, and asks when the hand stops', async () => {
    vi.useFakeTimers();
    const calm = calmWatch();
    const find = vi.fn(async () => null);
    calm.moved();

    const done = selectorReads({ find, rest: calm.rest })('.cta');
    await vi.advanceTimersByTimeAsync(CALM_MS - 1);
    expect(find).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(CALM_MS);
    expect(await done).toEqual([]);
    expect(find).toHaveBeenCalledOnce();
  });

  it('holds the reads of the project, never an answer to what the person did', () => {
    expect([ToView.Components, ToView.Drift, ToView.Flows].every((kind) => waitsForTheHand({ kind }))).toBe(true);
    expect([ToView.Edited, ToView.Undone, ToView.AiEvent, ToView.Server].some((kind) => waitsForTheHand({ kind }))).toBe(false);
  });
});
