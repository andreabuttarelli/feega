import { describe, expect, it } from 'vitest';
import { money } from './money';

describe('money', () => {
  it('drops the cents of a whole amount', () => {
    expect(money(12000, 'eur')).toBe('€120');
  });

  it('keeps two decimals otherwise', () => {
    expect(money(1850, 'eur')).toBe('€18.50');
  });

  it('follows the currency', () => {
    expect(money(500, 'usd')).toBe('$5');
  });
});
