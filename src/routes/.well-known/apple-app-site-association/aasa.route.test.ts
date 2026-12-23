import { describe, expect, it } from 'vitest';
import { GET } from './+server';

const call = () => (GET as unknown as () => Response)();

describe('apple-app-site-association', () => {
  it('hands only the pair link to the iPhone app', async () => {
    const response = call();
    const body = await response.json();

    expect(response.headers.get('content-type')).toBe('application/json');
    expect(body.applinks.details).toEqual([{ appIDs: ['MYXSR852F6.app.feega.mobile'], components: [{ '/': '/pair' }] }]);
  });
});
