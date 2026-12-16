import { describe, expect, it } from 'vitest';
import { SITE_PATHS } from '../paths';
import { COMPARE_CARDS } from './compare-cards';

describe('compare cards', () => {
  it('ogni card punta a una pagina che esiste', () => {
    expect(COMPARE_CARDS.filter((card) => !SITE_PATHS.includes(card.href))).toEqual([]);
  });

  it('nessuna card ripete la pagina di un\'altra', () => {
    const hrefs = COMPARE_CARDS.map((card) => card.href);

    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('le card sono Figma, Lovable, Framer, Onlook in quest\'ordine', () => {
    expect(COMPARE_CARDS.map((card) => card.name)).toEqual(['Figma', 'Lovable', 'Framer', 'Onlook']);
  });

  it('il titolo dice Feega contro il nome', () => {
    expect(COMPARE_CARDS[0].title).toBe(`Feega vs ${COMPARE_CARDS[0].name}`);
  });
});
