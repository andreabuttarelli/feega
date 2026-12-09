import type { Field } from '@feega/site-text/fields';
import type { TextRole } from '@feega/site-overlay/page-texts';

export type { TextRole };

type Known = { field: Field; role: TextRole | undefined; name: string | undefined };

type Rule = (known: Known) => string | undefined;

export const FALLBACK_LABEL = 'Copy';
const SEPARATOR = ' · ';
const PRICE = /^[€$£]\s?\d|\d\s?[€$£]|\d+([.,]\d+)?\s?(€|eur|usd|\/\s?(mo|month|yr|year))/i;
const DATE = /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$|^\d{4}-\d{2}-\d{2}$|^\d{1,2}\s+[A-Za-z]{3,9}\.?\s+\d{4}$|^[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}$/;

const ROLE_OF_TAG: Record<string, string> = {
  h1: 'Heading',
  h2: 'Heading',
  h3: 'Subheading',
  h4: 'Subheading',
  h5: 'Subheading',
  h6: 'Subheading',
  p: 'Paragraph',
  blockquote: 'Quote',
  a: 'Link',
  button: 'Button',
  li: 'List item',
  img: 'Image alt',
  time: 'Date',
  label: 'Label',
  figcaption: 'Caption',
  th: 'Table heading',
  td: 'Table cell'
};

export function humanize(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s._\-/]+/)
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return words.charAt(0).toUpperCase() + words.slice(1);
}

const bySchemaName: Rule = ({ name }) => (name ? humanize(name) : undefined);

const byTranslationKey: Rule = ({ field }) => (field.key ? humanize(field.key) : undefined);

const byValue: Rule = ({ field }) => {
  const text = field.template ?? field.text;
  if (PRICE.test(text) && text.length < 24) {
    return 'Price';
  }

  return DATE.test(text) ? 'Date' : undefined;
};

const byButton: Rule = ({ role }) => (role?.button ? 'Button' : undefined);

const byElement: Rule = ({ role }) => (role ? ROLE_OF_TAG[role.tag] : undefined);

const RULES: Rule[] = [bySchemaName, byTranslationKey, byButton, byValue, byElement];

const baseOf = (known: Known): string => {
  for (const rule of RULES) {
    const label = rule(known);
    if (label) {
      return label;
    }
  }

  return FALLBACK_LABEL;
};

const indexOf = (id: string): number => Number(id.replace(/^\D+/, ''));

const withSection = (label: string, section: string | null | undefined, named: boolean): string => (section && !named ? `${section}${SEPARATOR}${label}` : label);

export function labelsOf(fields: Field[], roles: TextRole[] = [], names: Record<string, string> = {}): Record<string, string> {
  const bases = fields.map((field) => {
    const known: Known = { field, role: roles[indexOf(field.id)], name: names[field.id] };
    const named = Boolean(known.name || field.key);

    return withSection(baseOf(known), known.role?.section ? humanize(known.role.section) : null, named);
  });
  const total = new Map<string, number>();
  bases.forEach((label) => total.set(label, (total.get(label) ?? 0) + 1));
  const seen = new Map<string, number>();

  return Object.fromEntries(
    fields.map((field, at) => {
      const label = bases[at];
      const count = (seen.get(label) ?? 0) + 1;
      seen.set(label, count);

      return [field.id, total.get(label)! > 1 ? `${label} ${count}` : label];
    })
  );
}
