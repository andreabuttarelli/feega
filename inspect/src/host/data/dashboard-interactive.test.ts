import { describe, expect, it } from 'vitest';
import { ResultKind, runDashboard } from './dashboard-run';
import { BlockKind, BlockSourceKind, parseDashboard, type Dashboard } from './dashboard-spec';
import type { Row } from './data-model';

const card = (extra: Record<string, unknown> = {}) => ({ kind: 'interactive', title: 'Price', html: '<b id=t></b>', js: 'feega.ready(function(){})', ...extra });
const parse = (block: Record<string, unknown>) => parseDashboard(JSON.stringify({ title: 'T', blocks: [block] }));

describe('interactive card spec', () => {
  it('takes html, css, js and named sources', () => {
    const parsed = parse(card({ css: 'b{color:red}', sources: { plans: { kind: 'file', path: 'data/plans.json', format: 'json' } }, height: 260 }));

    expect(parsed.ok && parsed.dashboard.blocks[0]).toMatchObject({ kind: BlockKind.Interactive, html: '<b id=t></b>', height: 260, sources: { plans: { kind: BlockSourceKind.File } } });
  });

  it('needs html', () => {
    expect(parse(card({ html: '' }))).toEqual({ ok: false, problem: 'blocks[0].html must be the markup of the card' });
  });

  it('refuses a source name that is not a plain word', () => {
    expect(parse(card({ sources: { 'a b': { kind: 'flows' } } }))).toEqual({ ok: false, problem: 'blocks[0].sources names must be short words, for example plans' });
  });

  it('says which source is wrong', () => {
    const parsed = parse(card({ sources: { plans: { kind: 'file', path: '../secret.json', format: 'json' } } }));

    expect(parsed).toEqual({ ok: false, problem: 'blocks[0].sources.plans: blocks[0].source.path must be a file inside the repository' });
  });

  it('refuses a card that loads a script or a stylesheet from the network', () => {
    expect(parse(card({ html: '<script src="https://evil.test/x.js"></script>' }))).toMatchObject({ ok: false });
    expect(parse(card({ css: '@import url(https://evil.test/x.css);' }))).toMatchObject({ ok: false });
  });

  it('refuses a height outside what a card can be', () => {
    expect(parse(card({ height: 5 }))).toMatchObject({ ok: false });
    expect(parse(card({ height: 5000 }))).toMatchObject({ ok: false });
  });
});

describe('interactive card run', () => {
  const rows: Row[] = [{ name: 'Free', price: 0 }, { name: 'Pro', price: 20 }];
  const dashboard = (extra: Record<string, unknown> = {}): Dashboard => {
    const parsed = parse(card({ sources: { plans: { kind: 'file', path: 'data/plans.json', format: 'json' } }, ...extra }));

    return (parsed as { ok: true; dashboard: Dashboard }).dashboard;
  };

  it('hands the card the rows of each declared source and nothing else', async () => {
    const result = await runDashboard('t', dashboard(), { read: async () => rows, readText: async () => '', now: () => 0 });

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Interactive, data: { plans: rows }, errors: {} });
  });

  it('says which source failed and still draws the card', async () => {
    const result = await runDashboard('t', dashboard(), { read: async () => Promise.reject(new Error('No such file data/plans.json')), readText: async () => '', now: () => 0 });

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Interactive, data: { plans: [] }, errors: { plans: 'No such file data/plans.json' } });
  });

  it('cuts a long source to the rows a card can use', async () => {
    const many = Array.from({ length: 900 }, (_, n) => ({ n }));
    const result = await runDashboard('t', dashboard(), { read: async () => many, readText: async () => '', now: () => 0 });
    const block = result.blocks[0];

    expect(block.kind === ResultKind.Interactive && block.data.plans).toHaveLength(500);
  });
});
