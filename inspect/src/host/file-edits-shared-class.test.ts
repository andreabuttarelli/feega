import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Scope } from '@feega/live-edit/scoped-rule';
import { fileEdits } from './file-edits';

const APP = `import './App.css';

export const App = () => (
  <div>
    <a className="App-link" href="a">Learn React</a>
    <a className="App-link" href="b">Other</a>
  </div>
);
`;
const SHEET = '.App-link {\n  color: blue;\n}\n';

describe('a style edit for one element whose class is shared', () => {
  it('writes a class of its own and leaves the other element alone', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-shared-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }));
    writeFileSync(join(root, 'src/App.jsx'), APP);
    writeFileSync(join(root, 'src/App.css'), SHEET);

    const out = await fileEdits(root).edit({ at: 'src/App.jsx:5:5', prop: LiveProp.Fill, value: '#00ff00', css: { 'background-color': '#00ff00' }, scope: Scope.Element });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/App.jsx'), 'utf8')).toContain('<a className="App-link appA" href="a">Learn React</a>');
    expect(readFileSync(join(root, 'src/App.jsx'), 'utf8')).toContain('<a className="App-link" href="b">Other</a>');
    expect(readFileSync(join(root, 'src/App.css'), 'utf8')).toBe(`${SHEET}\n.appA {\n  background-color: #00ff00;\n}\n`);
  });
});
