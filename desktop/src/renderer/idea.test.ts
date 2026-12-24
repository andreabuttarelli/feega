import { describe, expect, it } from 'vitest';
import { ideaOf } from './idea';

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
