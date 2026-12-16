import { describe, expect, it } from 'vitest';
import { Fidelity, PageStatus, migrateModel } from './migrate-progress';

const FIRST = 'reading https://simon.figma.site/';
const CRAWL = [FIRST, 'captured https://simon.figma.site/ (3 left)', 'captured https://simon.figma.site/about (2 left)'];

describe('migrateModel', () => {
  it('shows the first read as one working row at zero', () => {
    const model = migrateModel([FIRST]);

    expect(model.pages).toEqual([{ path: 'reading the site', status: PageStatus.Working }]);
    expect(model.percent).toBe(0);
  });

  it('lists each captured page as done and the rest as one working row', () => {
    const model = migrateModel(CRAWL);

    expect(model.pages).toEqual([
      { path: '/', status: PageStatus.Done },
      { path: '/about', status: PageStatus.Done },
      { path: '2 more pages', status: PageStatus.Working }
    ]);
    expect(model.percent).toBeGreaterThan(0);
    expect(model.percent).toBeLessThan(100);
  });

  it('keeps a route path as it is', () => {
    expect(migrateModel([FIRST, 'captured /work/thrive-global (1 left)']).pages[0].path).toBe('/work/thrive-global');
  });

  it('moves past the pages once the assets download', () => {
    const crawl = migrateModel(CRAWL).percent;
    const assets = migrateModel([...CRAWL, 'downloading assets']);

    expect(assets.percent).toBeGreaterThan(crawl);
    expect(assets.pages.at(-1)).toEqual({ path: 'assets', status: PageStatus.Working });
  });

  it('reads the similarity of the finished import', () => {
    const model = migrateModel([...CRAWL, 'similarity to the original (SSIM, at least 0.95):', '  / at 1440: 0.99 compare/a.png', '  /about at 390: 0.97 compare/b.png', 'OK: /work/simon']);

    expect(model.fidelity).toEqual({ kind: Fidelity.NearIdentical, lowest: 0.97 });
  });

  it('flags a similarity below the bar', () => {
    const model = migrateModel(['  / at 1440: 0.8 compare/a.png', 'FAILED: the site is in /x']);

    expect(model.fidelity).toEqual({ kind: Fidelity.Differs, lowest: 0.8 });
  });

  it('has no similarity while running', () => {
    expect(migrateModel(CRAWL).fidelity).toBeNull();
  });
});
