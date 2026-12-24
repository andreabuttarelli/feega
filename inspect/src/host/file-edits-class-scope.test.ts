import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Scope } from '@feega/live-edit/scoped-rule';
import { fileEdits } from './file-edits';

const CSS = '.appH1 {\n  color: red;\n}\n\n.App-link {\n  color: blue;\n}\n';
const JSX = "import './App.css';\nexport const App = () => (\n  <div>\n    <h1 className=\"appH1\">Hi</h1>\n    <a className=\"App-link\" href=\"/\">go</a>\n  </div>\n);\n";

function project() {
  const root = mkdtempSync(join(tmpdir(), 'feega-class-scope-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }));
  writeFileSync(join(root, 'src/App.css'), CSS);
  writeFileSync(join(root, 'src/App.jsx'), JSX);

  return root;
}

describe('Change all on an element that has a class', () => {
  it.each([
    [LiveProp.FontSize, 'font-size', '44px'],
    [LiveProp.Padding, 'padding', '20px'],
    [LiveProp.Color, 'color', '#00ff00']
  ])('writes %s into the class rule', async (prop, name, value) => {
    const root = project();
    const out = await fileEdits(root).edit({ at: 'src/App.jsx:4:5', prop, value, css: { [name]: value }, scope: Scope.Class });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/App.css'), 'utf8')).toContain(`${name}: ${value};`);
  });
});

describe('an edit that changes nothing', () => {
  it('is refused instead of reported as saved', async () => {
    const root = project();
    const out = await fileEdits(root).edit({ at: 'src/App.jsx:4:5', prop: LiveProp.Color, value: 'red', css: { color: 'red' }, scope: Scope.Class });

    expect(out.ok).toBe(false);
    expect(!out.ok && out.reason).toBe('Nothing was written to the source');
    expect(readFileSync(join(root, 'src/App.css'), 'utf8')).toBe(CSS);
  });
});
