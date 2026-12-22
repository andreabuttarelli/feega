import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataFacts } from './data-agent-host';
import { STALE_MS } from './data-agent';

function project() {
  const root = mkdtempSync(join(tmpdir(), 'data-facts-'));
  mkdirSync(join(root, '.feega/views'), { recursive: true });
  mkdirSync(join(root, 'content'), { recursive: true });

  return root;
}

const view = (path: string) => JSON.stringify({ title: 'Team', blocks: [{ kind: 'table', source: { kind: 'file', path, format: 'json' } }] });

describe('what the data agent reads from the project', () => {
  it('lists data files in content and data, and the ones a view already shows', async () => {
    const root = project();
    writeFileSync(join(root, 'content/team.json'), '[]');
    writeFileSync(join(root, 'content/prices.csv'), 'a,b');
    writeFileSync(join(root, 'content/readme.md'), '#');
    writeFileSync(join(root, '.feega/views/team.json'), view('content/team.json'));

    const facts = dataFacts(root);

    expect((await facts.candidates()).map((c) => c.path).sort()).toEqual(['content/prices.csv', 'content/team.json']);
    expect([...(await facts.shown())]).toEqual(['content/team.json']);
  });

  it('reports a view that does not parse, and a file view that stopped changing', async () => {
    const root = project();
    writeFileSync(join(root, 'content/team.json'), '[]');
    const old = new Date(Date.now() - STALE_MS - 1000);
    utimesSync(join(root, 'content/team.json'), old, old);
    writeFileSync(join(root, '.feega/views/team.json'), view('content/team.json'));
    writeFileSync(join(root, '.feega/views/bad.json'), JSON.stringify({ title: 'Bad', blocks: [{ kind: 'funnel' }] }));

    const health = await dataFacts(root).health();

    expect(health.find((h) => h.id === 'bad')?.problem).toBeTruthy();
    expect(health.find((h) => h.id === 'team')?.ageMs).toBeGreaterThanOrEqual(STALE_MS);
  });

  it('offers a folder of markdown with frontmatter, never one without, and not one a view already shows', async () => {
    const root = project();
    mkdirSync(join(root, 'content/posts'), { recursive: true });
    mkdirSync(join(root, 'content/notes'), { recursive: true });
    mkdirSync(join(root, 'content/docs'), { recursive: true });
    writeFileSync(join(root, 'content/posts/a.md'), '---\ntitle: A\n---\nBody');
    writeFileSync(join(root, 'content/notes/n.mdx'), '---\ntitle: N\n---\nBody');
    writeFileSync(join(root, 'content/docs/plain.md'), '# No frontmatter');
    writeFileSync(join(root, '.feega/views/docs.json'), JSON.stringify({ title: 'Docs', blocks: [{ kind: 'table', source: { kind: 'markdown', glob: 'content/notes/*.mdx' } }] }));

    const facts = dataFacts(root);

    expect((await facts.candidates()).map((c) => c.path).sort()).toEqual(['content/notes/*.mdx', 'content/posts/*.md']);
    expect([...(await facts.shown())]).toEqual(['content/notes/*.mdx']);
  });
});
