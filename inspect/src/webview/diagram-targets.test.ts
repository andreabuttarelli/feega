import { describe, expect, it } from 'vitest';
import { TargetKind, targetOf, type Known } from './diagram-targets';

const known: Known = { file: (path) => (path === 'src/login.ts' ? '/p/src/login.ts' : path === 'src/gone.ts' ? null : undefined), board: (id) => id === 'plan' };

describe('what a node names', () => {
  it('opens a file only when the engine says it exists', () => {
    expect(targetOf('Login src/login.ts', known)).toEqual({ kind: TargetKind.File, path: '/p/src/login.ts' });
    expect(targetOf('Gone src/gone.ts', known)).toBeNull();
    expect(targetOf('Unasked src/other.ts', known)).toBeNull();
  });

  it('keeps the line of a file', () => {
    expect(targetOf('src/login.ts:12', known)).toEqual({ kind: TargetKind.File, path: '/p/src/login.ts', line: 12 });
  });

  it('opens a board only when it exists', () => {
    expect(targetOf('Plan board:plan', known)).toEqual({ kind: TargetKind.Board, id: 'plan' });
    expect(targetOf('Plan board:nope', known)).toBeNull();
  });

  it('ignores a label with no name in it', () => {
    expect(targetOf('Pay with card', known)).toBeNull();
  });
});
