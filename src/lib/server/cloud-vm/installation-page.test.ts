import { describe, expect, it } from 'vitest';
import { installationPageFor } from './installation-page';

const PAGES = [
  { id: 7, url: 'https://github.com/settings/installations/7', owner: 'ada' },
  { id: 9, url: 'https://github.com/organizations/acme/settings/installations/9', owner: 'Acme' }
];
const INSTALL = 'https://github.com/apps/feega/installations/new';

describe('which installation page to open', () => {
  it('opens the installation of the account that owns the repository, not the first', async () => {
    expect(await installationPageFor({ pages: PAGES, repo: 'acme/site', installUrl: INSTALL, ownerId: async () => 5 })).toBe('https://github.com/organizations/acme/settings/installations/9');
  });

  it('matches the owner whatever its case', async () => {
    expect(await installationPageFor({ pages: PAGES, repo: 'ACME/site', installUrl: INSTALL, ownerId: async () => 5 })).toContain('/installations/9');
  });

  it('sends the person to install the App on the owner when none owns the repository', async () => {
    expect(await installationPageFor({ pages: PAGES, repo: 'other/site', installUrl: INSTALL, ownerId: async () => 55 })).toBe(`${INSTALL}?suggested_target_id=55`);
  });

  it('falls back to the plain install page when the owner id is unknown', async () => {
    expect(await installationPageFor({ pages: [], repo: 'other/site', installUrl: INSTALL, ownerId: async () => null })).toBe(INSTALL);
  });
});
