import { describe, expect, it } from 'vitest';
import { serverStates } from './states';

describe('server states', () => {
  it('leaves out a form reply, which is not what the page shows', () => {
    const source = `export const actions = { analyze: async () => fail(400, { error: 'That does not look like a public web address.' }) };`;

    expect(serverStates('+page.server.ts', source)).toEqual([]);
  });
});
