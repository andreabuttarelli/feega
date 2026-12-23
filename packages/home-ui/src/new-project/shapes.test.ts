import { describe, expect, it } from 'vitest';
import { RequestKind } from './model';
import { looksFor } from './scripted';
import { shaped } from './shapes';

const flatmates = { ...looksFor('an app to split expenses with my flatmates', 0)[0], section: 'This month', button: 'Add an expense', nav: ['Home', 'Bills'], items: [{ title: 'Rent', line: '640 euro, paid by Ana' }, { title: 'Groceries', line: '58 euro, paid by Leo' }, { title: 'Internet', line: '30 euro, paid by Ana' }] };

describe('shaped', () => {
  it('keeps the rows an app look wrote for the request', () => {
    const look = shaped(flatmates, RequestKind.App);

    expect(look.items.map((item) => item.title)).toEqual(['Rent', 'Groceries', 'Internet']);
    expect(look.button).toBe('Add an expense');
    expect(look.section).toBe('This month');
  });

  it('keeps the products a shop look wrote for the request', () => {
    expect(shaped(flatmates, RequestKind.Shop).items[0]!.title).toBe('Rent');
  });
});
