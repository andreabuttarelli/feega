import { describe, expect, it } from 'vitest';
import { probeOrder } from './site-probe';

const pages = [{ route: '/', target: '/' }, { route: '/pricing', target: '/pricing' }, { route: '/blog/[slug]', target: null }, { route: '/about', target: '/about' }];

describe('probeOrder', () => {
  it('takes the pages that can be opened and have no phone report, in canvas order', () => {
    expect(probeOrder(pages, [], [])).toEqual(['/', '/pricing', '/about']);
  });

  it('leaves out the pages a phone card already checked', () => {
    expect(probeOrder(pages, ['/pricing'], [])).toEqual(['/', '/about']);
  });

  it('puts the pages an edit touched first', () => {
    expect(probeOrder(pages, [], ['/about'])).toEqual(['/about', '/', '/pricing']);
  });

  it('puts the page already open in the preview before the others, after an edited one', () => {
    expect(probeOrder(pages, [], [], '/about')).toEqual(['/about', '/', '/pricing']);
    expect(probeOrder(pages, [], ['/pricing'], '/about')).toEqual(['/pricing', '/about', '/']);
  });

  it('has nothing to do when every page was checked', () => {
    expect(probeOrder(pages, ['/', '/pricing', '/about'], [])).toEqual([]);
  });
});
