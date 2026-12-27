import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classesAt, classIndex, plainUses } from './classes';

function project() {
  const root = mkdtempSync(join(tmpdir(), 'feega-uses-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }));
  writeFileSync(join(root, 'src/App.css'), '.App-link {\n  color: blue;\n}\n.lonely {\n  color: red;\n}\n');
  writeFileSync(join(root, 'src/App.jsx'), `import './App.css';\nexport const App = () => <a className="App-link">a</a>;\n`);
  writeFileSync(join(root, 'src/Other.jsx'), `import './App.css';\nexport const Other = () => <a className="App-link lonely">b</a>;\n`);
  return root;
}

describe('plainUses', () => {
  it('counts the elements that use a class across every file', async () => {
    const store = classIndex(project());

    expect(await plainUses(store, 'App-link')).toBe(2);
    expect(await plainUses(store, 'lonely')).toBe(1);
  });

  it('a class the index has never seen is unknown, so shared', async () => {
    expect(await plainUses(classIndex(project()), 'ghost')).toBeNull();
  });

  it('an index that is not ready in time is unknown', async () => {
    const slow = { snapshot: () => new Promise<never>(() => undefined) } as unknown as ReturnType<typeof classIndex>;

    expect(await plainUses(slow, 'App-link', 20)).toBeNull();
  });
});

describe('classesAt and debounced facts', () => {
  it('returns classes for the element and file from the indexed reverse map', async () => {
    const root = project();
    const store = classIndex(root);
    const index = await store.snapshot();

    const view = await classesAt(root, index, 'src/App.jsx:2:26');

    expect(view.element.map((c) => c.name)).toEqual(['App-link']);
    expect(view.inFile.map((c) => c.name)).toEqual(['App-link']);

    const otherView = await classesAt(root, index, 'src/Other.jsx:2:28');

    expect(otherView.inFile.map((c) => c.name).sort()).toEqual(['App-link', 'lonely']);
  });

  it('debounces factsFile writes instead of writing synchronously on snapshot', async () => {
    const root = project();
    const factsFile = join(root, 'facts.json');
    const store = classIndex(root, { factsFile });

    await store.snapshot();
    expect(existsSync(factsFile)).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 650));
    expect(existsSync(factsFile)).toBe(true);
    store.dispose();
  });
});
