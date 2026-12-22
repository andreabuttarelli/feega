import { describe, expect, it } from 'vitest';
import { Policy, PRESETS, answerOf } from '../ai/permission-policy';
import { Mode } from './policy-table';

const OPTIONS = [
  { id: 'yes', name: 'Allow', allows: true },
  { id: 'no', name: 'Reject', allows: false }
];

type Tool = { kind: string; title: string; command?: string; paths?: string[] };

const setup = (tool: Tool) => answerOf({ table: PRESETS[Policy.Auto], confined: true }, tool, OPTIONS).optionId;

const REFUSED: [string, Tool][] = [
  ['an app file', { kind: 'edit', title: 'Edit App.tsx', paths: ['/app/src/App.tsx'] }],
  ['a file edit with no path', { kind: 'edit', title: 'Edit' }],
  ['a path that climbs out', { kind: 'edit', title: 'Edit', paths: ['/app/.feega/boards/../../src/App.tsx'] }],
  ['a Feega file it did not name', { kind: 'edit', title: 'Edit', paths: ['/app/.feega/governance.json'] }],
  ['one named file next to an app file', { kind: 'move', title: 'Move', paths: ['/app/.feega/boards/a/x.md', '/app/src/x.md'] }],
  ['a shell command that writes', { kind: 'execute', title: 'sed', command: 'sed -i s/a/b/ src/App.tsx' }],
  ['an install', { kind: 'execute', title: 'npm', command: 'npm install left-pad' }],
  ['a redirect into the app', { kind: 'execute', title: 'echo', command: 'echo hi > src/App.tsx' }],
  ['a variant applied to the app', { kind: 'other', title: 'mcp__feega__feega_variant' }],
  ['props written in the app', { kind: 'other', title: 'mcp__feega__feega_props' }],
  ['a commit', { kind: 'other', title: 'mcp__feega__feega_git' }],
  ['a delegated agent', { kind: 'other', title: 'mcp__feega__feega_delegate' }],
  ['a tool of another server', { kind: 'other', title: 'mcp__fs__write_file' }],
  ['a page from the web', { kind: 'fetch', title: 'Fetch' }]
];

const ALLOWED: [string, Tool][] = [
  ['reading the app', { kind: 'read', title: 'Read App.tsx', paths: ['/app/src/App.tsx'] }],
  ['a command that only reads', { kind: 'execute', title: 'ls', command: 'ls src' }],
  ['saving a flow', { kind: 'other', title: 'mcp__feega__feega_flow_save' }],
  ['a board', { kind: 'other', title: 'mcp__feega__feega_boards' }],
  ['a view', { kind: 'other', title: 'mcp__feega__feega_view' }],
  ['its cursor', { kind: 'other', title: 'mcp__feega__feega_point' }],
  ['a board file', { kind: 'edit', title: 'Write', paths: ['/app/.feega/boards/start/hero.tsx'] }]
];

describe('the setup changes only the files Feega named', () => {
  it.each(REFUSED)('refuses %s', (_, tool) => {
    expect(setup(tool)).toBe('no');
  });

  it.each(ALLOWED)('lets through %s', (_, tool) => {
    expect(setup(tool)).toBe('yes');
  });

  it('changes nothing once the setup is over', () => {
    expect(answerOf({ table: PRESETS[Policy.Auto] }, { kind: 'edit', title: 'Edit', paths: ['/app/src/App.tsx'] }, OPTIONS).mode).toBe(Mode.Allow);
  });
});
