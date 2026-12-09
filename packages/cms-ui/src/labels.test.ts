import { describe, expect, it } from 'vitest';
import type { Field } from '@feega/site-text/fields';
import { Verdict } from '@feega/site-text/match';
import { humanize, labelsOf, type TextRole } from './labels';

const field = (index: number, text: string, extra: Partial<Field> = {}): Field => ({ id: `f${index}`, text, verdict: Verdict.Editable, places: [], note: '', ...extra });

const role = (tag: string, section: string | null = null, extra: Partial<TextRole> = {}): TextRole => ({ tag, section, ...extra });

const labels = (fields: Field[], roles: TextRole[], names: Record<string, string> = {}) => Object.values(labelsOf(fields, roles, names));

describe('humanize', () => {
  it('splits camelCase, dots, dashes and underscores', () => {
    expect(humanize('heroTitle')).toBe('Hero title');
    expect(humanize('hero.cta-label')).toBe('Hero cta label');
    expect(humanize('pricing_note')).toBe('Pricing note');
  });
});

describe('labelsOf', () => {
  it('prefers the schema name of a field over everything else', () => {
    expect(labels([field(0, 'Hi', { key: 'hero.title' })], [role('h1')], { f0: 'heroTitle' })).toEqual(['Hero title']);
  });

  it('uses the translation key when there is no schema name', () => {
    expect(labels([field(0, 'Hi', { key: 'hero.subtitle' })], [role('p')])).toEqual(['Hero subtitle']);
  });

  it('names the role of the element', () => {
    const tags = ['h1', 'h3', 'p', 'a', 'button', 'li'];
    const fields = tags.map((_, at) => field(at, `text ${at}`));

    expect(labels(fields, tags.map((tag) => role(tag)))).toEqual(['Heading', 'Subheading', 'Paragraph', 'Link', 'Button', 'List item']);
  });

  it('calls a link that looks like a button a button', () => {
    expect(labels([field(0, 'Buy')], [role('a', null, { button: true })])).toEqual(['Button']);
  });

  it('recognises a price and a date from the value', () => {
    expect(labels([field(0, '€19 / month'), field(1, '12 March 2026')], [role('span'), role('span')])).toEqual(['Price', 'Date']);
  });

  it('prefixes the section of the page', () => {
    expect(labels([field(0, 'Ship')], [role('h1', 'Hero')])).toEqual(['Hero · Heading']);
  });

  it('numbers labels that repeat', () => {
    const fields = [field(0, 'Free'), field(1, 'Pro'), field(2, 'Why')];

    expect(labels(fields, [role('a', 'Pricing', { button: true }), role('a', 'Pricing', { button: true }), role('h2', 'Pricing')])).toEqual(['Pricing · Button 1', 'Pricing · Button 2', 'Pricing · Heading']);
  });

  it('never answers Text, even when nothing is known', () => {
    const [label] = labels([field(0, 'Whatever')], []);

    expect(label).not.toBe('Text');
    expect(label.length).toBeGreaterThan(0);
  });
});
