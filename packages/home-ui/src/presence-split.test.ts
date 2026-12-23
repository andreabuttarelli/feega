import { describe, expect, it } from 'vitest';
import { splitPresence } from './presence-split';

describe('splitPresence', () => {
  it('separates the person from the machine', () => {
    expect(splitPresence('Andrea Buttarelli · running on macbook')).toEqual({ lead: 'Andrea Buttarelli', tail: ' · running on macbook' });
  });

  it('keeps a line without separator whole', () => {
    expect(splitPresence('Last edited 2d ago by Giulia')).toEqual({ lead: 'Last edited 2d ago by Giulia', tail: '' });
  });
});
