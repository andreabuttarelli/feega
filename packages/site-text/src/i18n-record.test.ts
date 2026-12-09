import { describe, expect, it } from 'vitest';
import type { ProjectFiles } from './i18n-files';
import { ExpressionKind, childrenOf, resolveText, valueAround } from './i18n-record';
import { Outcome } from './i18n-resolve';

const filesOf = (tree: Record<string, string>): ProjectFiles => ({ read: (path) => tree[path] ?? null, paths: Object.keys(tree) });

const SOURCE = `<script lang="ts">
  import { m } from './paraglide/messages.js';

  const typeLabels: Record<ServiceType, () => string> = {
    clinic: m.services_type_clinic,
    legal: () => m.services_type_legal(),
    'support-group': m.services_type_support_group
  };
  const titles = { IT: m.services_title_it, UK: m.services_title_uk, ES: m.services_title_es, PT: m.services_title_pt };
  let shownTotal = $state(data.services.length);
</script>`;

const H1 = '\n\t\t<span class="tabular-nums">{shownTotal}</span>\n\t\t{titles[data.country]()}\n\t';

const IT = JSON.stringify({
  services_title_it: 'servizi per persone trans in Italia',
  services_title_uk: 'servizi per persone trans nel Regno Unito',
  services_title_es: 'servizi per persone trans in Spagna',
  services_title_pt: 'servizi per persone trans in Portogallo',
  services_type_clinic: 'Cliniche',
  services_type_legal: 'Supporto legale',
  services_type_support_group: 'Gruppi di supporto'
});
const EN = JSON.stringify({ services_title_it: 'trans services in Italy', services_title_uk: 'trans services in the UK', services_type_clinic: 'Clinics' });

const where = (lang: string) => ({ files: filesOf({ 'messages/it.json': IT, 'messages/en.json': EN }), context: { lang }, dependencies: ['@inlang/paraglide-js'] });

describe('children of a mixed element', () => {
  it('marks the number as computed and the record lookup as a message', () => {
    const children = childrenOf(H1, SOURCE);

    expect(children.map((child) => [child.raw, child.kind])).toEqual([
      ['shownTotal', ExpressionKind.Computed],
      ['titles[data.country]()', ExpressionKind.Message]
    ]);
    expect(children[1].references.map((reference) => reference.key)).toEqual(['services_title_it', 'services_title_uk', 'services_title_es', 'services_title_pt']);
  });

  it('reads message functions written as plain references and as arrow functions', () => {
    const [lookup] = childrenOf('{typeLabels[t]()}', SOURCE);

    expect(lookup.references.map((reference) => reference.key)).toEqual(['services_type_clinic', 'services_type_legal', 'services_type_support_group']);
  });

  it('keeps a direct message call as one reference', () => {
    expect(childrenOf('{m.hero_title()}', SOURCE)[0]).toMatchObject({ kind: ExpressionKind.Message, references: [{ key: 'hero_title' }] });
  });

  it('treats a lookup in a record of plain strings as computed', () => {
    expect(childrenOf('{labels[x]()}', 'const labels = { a: () => 1 };')[0].kind).toBe(ExpressionKind.Computed);
  });
});

describe('resolving the text of a mixed element', () => {
  it('picks the key whose value in the page language is in the rendered text', () => {
    const out = resolveText(H1, SOURCE, '58 servizi per persone trans in Italia', where('it'));

    expect(out).toMatchObject({ outcome: Outcome.Found, key: 'services_title_it', file: 'messages/it.json', value: 'servizi per persone trans in Italia' });
  });

  it('follows the page language', () => {
    const out = resolveText(H1, SOURCE, '58 trans services in the UK', where('en'));

    expect(out).toMatchObject({ outcome: Outcome.Found, key: 'services_title_uk', file: 'messages/en.json' });
  });

  it('resolves a lone lookup call against the whole rendered text', () => {
    const out = resolveText('\n{typeLabels[t]()}\n', SOURCE, 'Supporto legale', where('it'));

    expect(out).toMatchObject({ outcome: Outcome.Found, key: 'services_type_legal' });
  });

  it('lists every key that matches', () => {
    const files = filesOf({ 'messages/it.json': JSON.stringify({ services_title_it: 'servizi', services_title_uk: 'servizi', services_title_es: 'x', services_title_pt: 'y' }), 'messages/en.json': EN });
    const out = resolveText(H1, SOURCE, '3 servizi', { files, context: { lang: 'it' }, dependencies: [] });

    expect(out).toMatchObject({ outcome: Outcome.Ambiguous, keys: ['services_title_it', 'services_title_uk'] });
  });

  it('says nothing matched', () => {
    expect(resolveText(H1, SOURCE, '58 altro', where('it'))).toMatchObject({ outcome: Outcome.Missing });
  });

  it('leaves an element without a message to the code', () => {
    expect(resolveText('{shownTotal}', SOURCE, '58', where('it')).outcome).toBe(Outcome.NotTranslated);
  });
});

describe('the text around the translated part', () => {
  it('keeps the computed number and returns the new message text', () => {
    expect(valueAround('58 servizi per persone trans in Italia', 'servizi per persone trans in Italia', '58 servizi trans in Italia')).toBe('servizi trans in Italia');
  });

  it('passes the value through when nothing surrounds the message', () => {
    expect(valueAround('Cliniche', 'Cliniche', 'Cliniche  e studi')).toBe('Cliniche  e studi');
  });

  it('refuses a change to the computed part', () => {
    expect(valueAround('58 servizi per persone trans in Italia', 'servizi per persone trans in Italia', '60 servizi per persone trans in Italia')).toBeNull();
  });
});
