import { test } from 'vitest';
import assert from 'node:assert/strict';
// @ts-expect-error plain module shared with the harness
import { MATRIX_REPOS, MatrixClass, publicRepos } from './cloud-matrix-repos.mjs';

type Row = { repo: string; classes: string[]; private?: boolean };

const rows = MATRIX_REPOS as Row[];

test('the matrix holds about thirty public repos for the net', () => {
  assert.ok(publicRepos().length >= 30);
});

test('a repo is listed once, as owner/name', () => {
  const names = rows.map((row) => row.repo);

  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every((name) => /^[\w.-]+\/[\w.-]+$/.test(name)));
});

test('every repo names the classes of failure it guards, and all are known', () => {
  const known = new Set(Object.values(MatrixClass));

  assert.ok(rows.every((row) => row.classes.length > 0 && row.classes.every((kind) => known.has(kind))));
});

test('every class of failure is guarded by at least one public repo', () => {
  const guarded = new Set(publicRepos().flatMap((row: Row) => row.classes));

  assert.deepEqual(
    Object.values(MatrixClass).filter((kind) => !guarded.has(kind)),
    []
  );
});

test('the private repos stay out of the unattended list', () => {
  assert.ok(publicRepos().every((row: Row) => !row.private));
});
