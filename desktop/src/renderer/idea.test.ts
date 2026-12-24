import { describe, expect, it } from 'vitest';
import { start } from '../../../packages/home-ui/src/new-project/machine';
import { Source } from '../../../packages/home-ui/src/new-project/model';
import { ideaOf, sayOf } from './idea';

describe('idea shown to the person', () => {
  it.each([
    ["voglio fare un'app per i tavoli", "un'app per i tavoli"],
    ['I want to build a landing for my bakery', 'a landing for my bakery'],
    ['new product: a habit tracker', 'a habit tracker'],
    ['make a dashboard for my sales.', 'a dashboard for my sales'],
    ['a recipe book', 'a recipe book']
  ])('%s', (request, idea) => {
    expect(ideaOf(request)).toBe(idea);
  });
});

describe('what Feego says before the idea', () => {
  const asking = start({} as never);

  it('asks what we are making', () => {
    expect(sayOf(asking)).toBe('what are we making?');
  });

  it('asks for the link of the chosen tool and never for pasting', () => {
    expect(sayOf({ ...asking, source: Source.Figma })).toBe('send me the Figma link.');
    expect(sayOf({ ...asking, source: Source.Penpot })).toBe('send me the Penpot link.');
  });
});
