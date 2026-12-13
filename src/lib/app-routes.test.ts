import { describe, expect, it } from 'vitest';
import { isReachable } from './app-routes';

describe('app routes', () => {
  it.each(['/app', '/app/', '/app/links', '/app/team', '/app/settings/profile', '/app/settings/billing', '/app/settings/github', '/app/admin/stats', '/app/admin/stats/billing', '/app/admin/stats/realtime', '/app/admin/crm', '/app/admin/crm/contacts', '/app/admin/crm/contacts/3d0c99ab', '/app/admin/crm/pipeline', '/app/admin/crm/influencers', '/app/admin/crm/influencers/3d0c99ab', '/app/admin/crm/templates', '/app/admin/crm/import', '/app/p/new', '/app/p/ada--site', '/app/p/ada--site/', '/app/sandbox/3d0c99ab-fb98-44ea-88ec-2173ecef5c3b', '/app/env/3d0c99ab-fb98-44ea-88ec-2173ecef5c3b', '/app/env/ada--site'])('%s stays reachable', (path) => {
    expect(isReachable(path)).toBe(true);
  });

  it.each(['/app/canvases', '/app/motion/x', '/app/settings', '/app/settings/team', '/app/tools', '/app/profile', '/app/p', '/app/p/a/b', '/app/pricing', '/app/sandbox', '/app/sandbox/a/b', '/app/env', '/app/env/a/b', '/app/admin/crm/contacts/a/b', '/app/admin/crm/influencers/a/b', '/app/admin/crm/nope'])('%s is not reachable', (path) => {
    expect(isReachable(path)).toBe(false);
  });
});
