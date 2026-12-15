import { describe, expect, it } from 'vitest';
import { errorItemsOf, PageEvent } from './errors';

describe('page events as report errors', () => {
  it('maps an uncaught error and a console error, counting repeats', () => {
    const items = errorItemsOf([
      { type: PageEvent.PageError, text: 'boom' },
      { type: PageEvent.Console, text: 'bad' },
      { type: PageEvent.Console, text: 'bad' }
    ]);

    expect(items).toEqual([
      { kind: 'exception', message: 'boom', count: 1, src: null },
      { kind: 'console', message: 'bad', count: 2, src: null }
    ]);
  });

  it('maps a failed request with its status', () => {
    expect(errorItemsOf([{ type: PageEvent.Request, text: 'GET /api', status: 500 }])).toEqual([{ kind: 'request', message: 'GET /api', count: 1, src: null, status: 500 }]);
  });
});
