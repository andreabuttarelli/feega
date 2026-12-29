import { expect, it } from 'vitest';
import { authoredClasses } from './authored-classes';

it('leaves out the classes a framework generates', () => {
  expect(authoredClasses('s-EBcx1xQzQ1aB button svelte-1x2y3z Hero_title__a1B2c')).toEqual(['button']);
});

it('finds none on an element that only has generated classes', () => {
  expect(authoredClasses('s-EBcx1xQzQ1aB')).toEqual([]);
});
