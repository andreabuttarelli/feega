import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { PageTarget } from '@feega/live-edit/page-rule';
import { UNTRACKED_ELEMENT } from '@feega/live-edit/refusal';
import { Scope } from '@feega/live-edit/scoped-rule';
import { UNKNOWN_CAUSES, classOpen, impactOf, ImpactKind, nameOf, type ImpactAsk } from './impact';
import { classIndex, knownNames } from './classes';
import { fileEdits } from './file-edits';
import { usageIndex } from './usages';

const FIXTURES = join(__dirname, 'impact-fixtures');

function at(app: string, file: string, needle: string): string {
  const lines = readFileSync(join(FIXTURES, app, file), 'utf8').split('\n');
  const line = lines.findIndex((l) => l.includes(needle));
  return `${file}:${line + 1}:${lines[line].indexOf(needle) + 1}`;
}

const classify = (app: string, ask: ImpactAsk) => {
  const root = join(FIXTURES, app);
  return impactOf(root, ask, fileEdits(root).targets, usageIndex(root));
};

describe('impactOf in React', () => {
  it('un elemento in un file che nessuno importa e locale', async () => {
    expect(await classify('react', { at: at('react', 'src/components/Card.tsx', '<div') })).toEqual({ kind: ImpactKind.Local });
  });

  it('un elemento in un componente usato altrove e del componente', async () => {
    const impact = await classify('react', { at: at('react', 'src/components/Button.tsx', '<button') });

    expect(impact).toMatchObject({ kind: ImpactKind.Component, name: 'Button' });
    expect(impact.kind === ImpactKind.Component && impact.files.map((f) => f.file).sort()).toEqual(['src/pages/Checkout.tsx', 'src/pages/Home.tsx', 'src/pages/Pricing.tsx']);
  });

  it('la sezione della pagina di checkout e locale anche se contiene un componente', async () => {
    expect(await classify('react', { at: at('react', 'src/pages/Checkout.tsx', '<section') })).toEqual({ kind: ImpactKind.Local });
  });

  it('una classe passata da cn() e ignota, anche in un componente condiviso', async () => {
    expect(await classify('react', { at: at('react', 'src/components/Tag.tsx', '<span') })).toEqual({ kind: ImpactKind.Unknown, reason: 'the class comes from props or a function' });
  });

  it('una regola che finisce in un CSS globale e ignota', async () => {
    expect(await classify('react', { at: at('react', 'src/components/Hero.tsx', '<section') })).toEqual({ kind: ImpactKind.Unknown, reason: 'the rule lands in a global stylesheet' });
  });

  it('una pagina intera scrive nel CSS globale', async () => {
    expect(await classify('react', { at: at('react', 'src/components/Card.tsx', '<div'), page: PageTarget.Body })).toEqual({ kind: ImpactKind.Unknown, reason: 'the rule lands in a global stylesheet' });
  });

  it('un valore che e una variabile CSS e ignoto', async () => {
    expect(await classify('react', { at: at('react', 'src/components/Card.tsx', '<div'), value: 'var(--brand)' })).toEqual({ kind: ImpactKind.Unknown, reason: 'a CSS variable can reach other elements' });
  });

  it('un elemento che il file non contiene e ignoto', async () => {
    expect(await classify('react', { at: 'src/components/Card.tsx:99:1' })).toEqual({ kind: ImpactKind.Unknown, reason: UNTRACKED_ELEMENT });
  });

  it('lo scope classe non cambia la risposta di un file locale', async () => {
    expect(await classify('react', { at: at('react', 'src/components/Card.tsx', '<div'), scope: Scope.Class })).toEqual({ kind: ImpactKind.Local });
  });
});

describe('impactOf in Svelte', () => {
  it('il componente in $lib e condiviso da due pagine', async () => {
    expect(await classify('svelte', { at: 'src/lib/Button.svelte:1:1' })).toMatchObject({ kind: ImpactKind.Component, name: 'Button' });
  });

  it('un elemento della pagina e locale', async () => {
    expect(await classify('svelte', { at: at('svelte', 'src/routes/+page.svelte', '<h1') })).toEqual({ kind: ImpactKind.Local });
  });
});

describe('impactOf in Vue', () => {
  it('il componente base e condiviso da due viste', async () => {
    const impact = await classify('vue', { at: at('vue', 'src/components/BaseButton.vue', '<button') });

    expect(impact).toMatchObject({ kind: ImpactKind.Component, name: 'BaseButton' });
    expect(impact.kind === ImpactKind.Component && impact.files).toHaveLength(2);
  });

  it('il componente radice e locale', async () => {
    expect(await classify('vue', { at: at('vue', 'src/App.vue', '<main') })).toEqual({ kind: ImpactKind.Local });
  });
});

describe('impactOf for pages and entries', () => {
  it.each([
    ['src/App.tsx', '<main', 'solo importato da main.tsx'],
    ['app/dashboard/page.tsx', '<section', 'pagina Next'],
    ['app/dashboard/layout.tsx', '<div', 'layout Next'],
    ['app/routes/home.tsx', '<article', 'rotta React Router'],
    ['app/root.tsx', '<body', 'root React Router'],
    ['pages/index.vue', '<div', 'pagina Nuxt'],
    ['src/pages/index.astro', '<header', 'pagina Astro'],
    ['src/routes/+layout.svelte', '<aside', 'layout SvelteKit']
  ])('%s e locale: %s', async (file, needle) => {
    expect(await classify('entries', { at: at('entries', file, needle) })).toEqual({ kind: ImpactKind.Local });
  });

  it('un componente usato da due file resta del componente', async () => {
    expect(await classify('entries', { at: at('entries', 'src/Widget.tsx', '<aside') })).toMatchObject({ kind: ImpactKind.Component, name: 'Widget' });
  });
});

describe('impactOf with the element scope', () => {
  const root = join(FIXTURES, 'entries');
  const ownFile = async () => ['src/Panel.tsx'];
  const ask = (scope: Scope) => ({ at: at('entries', 'src/Panel.tsx', '<Widget'), scope });

  it('il tag di un componente scritto nel proprio file e locale anche se il file e condiviso', async () => {
    expect(await impactOf(root, ask(Scope.Element), ownFile, usageIndex(root))).toEqual({ kind: ImpactKind.Local });
  });

  it('con lo scope classe lo stesso tag e del componente', async () => {
    expect(await impactOf(root, ask(Scope.Class), ownFile, usageIndex(root))).toMatchObject({ kind: ImpactKind.Component, name: 'Panel' });
  });

  it('con lo scope elemento un file di stile condiviso non e locale', async () => {
    expect(await impactOf(root, ask(Scope.Element), async () => ['src/Panel.module.css'], usageIndex(root))).toMatchObject({ kind: ImpactKind.Component });
  });
});

describe('UNKNOWN_CAUSES', () => {
  it.each([
    ['<span className={cn("a", className)}>', true],
    ['<span className={`a ${b}`}>', true],
    ['<div :class="{ on: active }">', true],
    ['<div class:active={on}>', true],
    ['<div class="a {b}">', true],
    ['<button {...props}>', true],
    ['<span className={"a b"}>', false],
    ['<div className={styles.card}>', false],
    ['<div className={styles.a + " b"}>', true],
    ['<span className="a b">', false],
    ['<div class="a b">', false],
    ['<h1 class="site-display" class:compact={size === Compact}>', false],
    ['<div>', false]
  ])('classOpen(%s) -> computed %s', (open, computed) => {
    expect(classOpen(open)).toBe(computed);
  });

  it('ogni causa ha una frase diversa', () => {
    expect(new Set(UNKNOWN_CAUSES.map((c) => c.reason)).size).toBe(UNKNOWN_CAUSES.length);
  });
});

describe('nameOf', () => {
  it.each([
    ['src/components/Button.tsx', 'Button'],
    ['src/lib/base-button.svelte', 'BaseButton'],
    ['src/components/Card/index.tsx', 'Card'],
    ['src/routes/+page.svelte', 'Page']
  ])('%s -> %s', (file, name) => {
    expect(nameOf(file)).toBe(name);
  });
});

describe('impactOf for an element without a class', () => {
  const APP = `import './App.css';\nexport const App = () => <h1>Hi</h1>;\n`;
  const ASK: ImpactAsk = { at: 'src/App.jsx:2:26', prop: LiveProp.Color, value: '#ff0000', css: { color: '#ff0000' }, scope: Scope.Element };
  const GLOBAL = { kind: ImpactKind.Unknown, reason: 'the rule lands in a global stylesheet' };

  function project(extra: Record<string, string> = {}) {
    const root = mkdtempSync(join(tmpdir(), 'feega-fresh-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }));
    writeFileSync(join(root, 'src/App.jsx'), APP);
    writeFileSync(join(root, 'src/App.css'), 'body {\n  margin: 0;\n}\n');
    Object.entries(extra).forEach(([name, text]) => writeFileSync(join(root, name), text));
    return root;
  }

  const classify = (root: string, ready = true) => {
    const store = classIndex(root);
    return impactOf(root, ASK, fileEdits(root).targets, usageIndex(root), async () => (ready ? knownNames(store) : null));
  };

  it('a class name nobody has makes it certain to be local', async () => {
    expect(await classify(project())).toEqual({ kind: ImpactKind.Local });
  });

  it('the class name already a selector keeps the question', async () => {
    expect(await classify(project({ 'src/other.css': '.appH1 {\n  color: blue;\n}\n' }))).toEqual(GLOBAL);
  });

  it('the class name already in use keeps the question', async () => {
    const root = project({ 'src/Other.jsx': 'export const O = () => <h2 className="appH1">x</h2>;\n' });

    expect(await classify(root)).toEqual(GLOBAL);
  });

  it('an index that is not ready keeps the question', async () => {
    expect(await classify(project(), false)).toEqual(GLOBAL);
  });

  it('an element with a class keeps the question', async () => {
    const root = project();
    writeFileSync(join(root, 'src/App.jsx'), `import './App.css';\nexport const App = () => <h1 className="big">Hi</h1>;\n`);

    expect(await classify(root)).toEqual(GLOBAL);
  });
});
