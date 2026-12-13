import { describe, expect, it } from 'vitest';
import { ADMIN_PAGES, AdminExtra, AdminPage, CRM_PAGES, CrmPage, activeAdminPage, activeCrmPage, adminHref, isAdminPath } from './pages';

describe('admin pages', () => {
  it('lists the sixteen pages in order', () => {
    expect(ADMIN_PAGES.map((page) => page.id)).toEqual([AdminPage.Overview, AdminPage.Growth, AdminPage.Adoption, AdminPage.Collaboration, AdminPage.Geography, AdminPage.Realtime, AdminPage.Retention, AdminPage.Usage, AdminPage.Projects, AdminPage.Billing, AdminPage.Sandboxes, AdminPage.Traffic, AdminPage.Funnel, AdminPage.Errors, AdminPage.Sources, AdminPage.Devices]);
    expect(ADMIN_PAGES.map((page) => page.href)).toEqual([
      '/app/admin/stats',
      '/app/admin/stats/growth',
      '/app/admin/stats/adoption',
      '/app/admin/stats/collaboration',
      '/app/admin/stats/geography',
      '/app/admin/stats/realtime',
      '/app/admin/stats/retention',
      '/app/admin/stats/usage',
      '/app/admin/stats/projects',
      '/app/admin/stats/billing',
      '/app/admin/stats/sandboxes',
      '/app/admin/stats/traffic',
      '/app/admin/stats/funnel',
      '/app/admin/stats/errors',
      '/app/admin/stats/sources',
      '/app/admin/stats/devices'
    ]);
  });

  it('recognizes admin paths only', () => {
    expect(isAdminPath('/app/admin/stats')).toBe(true);
    expect(isAdminPath('/app/admin/stats/retention')).toBe(true);
    expect(isAdminPath('/app/admin/crm/contacts/abc')).toBe(true);
    expect(isAdminPath('/app')).toBe(false);
    expect(isAdminPath('/app/links')).toBe(false);
  });

  it('finds the current page, ignoring a trailing slash', () => {
    expect(activeAdminPage('/app/admin/stats')).toBe(AdminPage.Overview);
    expect(activeAdminPage('/app/admin/stats/')).toBe(AdminPage.Overview);
    expect(activeAdminPage('/app/admin/stats/geography')).toBe(AdminPage.Geography);
    expect(activeAdminPage('/app/links')).toBeNull();
  });

  it('keeps only the range and internal params when switching page', () => {
    const search = '?range=custom&from=2026-10-01&to=2026-10-31&junk=1&internal=include';

    expect(adminHref('/app/admin/stats/usage', search)).toBe('/app/admin/stats/usage?range=custom&from=2026-10-01&to=2026-10-31&internal=include');
    expect(adminHref('/app/admin/stats/usage', '')).toBe('/app/admin/stats/usage');
  });

  it('declares what each page loads', () => {
    const by = Object.fromEntries(ADMIN_PAGES.map((page) => [page.id, page]));

    expect(by[AdminPage.Geography]).toMatchObject({ stats: [], extras: [AdminExtra.InsightsCountries] });
    expect(by[AdminPage.Growth]).toMatchObject({ stats: ['signups'], extras: [AdminExtra.Growth] });
    expect(by[AdminPage.Adoption].extras).toEqual([AdminExtra.Adoption]);
    expect(by[AdminPage.Billing].extras).toEqual([AdminExtra.Billing]);
    expect(by[AdminPage.Traffic]).toMatchObject({ stats: [], extras: [AdminExtra.Traffic], ranged: true });
    expect(by[AdminPage.Overview].stats).toEqual(['active', 'signups', 'engagement']);
    expect(by[AdminPage.Projects].extras).toEqual([AdminExtra.Projects]);
    expect(by[AdminPage.Overview].extras).toEqual([AdminExtra.InsightsActive, AdminExtra.Reach]);
    expect(by[AdminPage.Usage].extras).toEqual([]);
    expect(ADMIN_PAGES.filter((page) => !page.ranged).map((page) => page.id)).toEqual([AdminPage.Realtime, AdminPage.Usage, AdminPage.Projects, AdminPage.Sandboxes, AdminPage.Devices]);
  });

  it('says which pages leave internal devices out', () => {
    expect(ADMIN_PAGES.filter((page) => page.internal).map((page) => page.id)).toEqual([AdminPage.Overview, AdminPage.Growth, AdminPage.Adoption, AdminPage.Geography, AdminPage.Retention, AdminPage.Usage, AdminPage.Funnel, AdminPage.Errors, AdminPage.Sources]);
  });

  it('lists the crm pages in order and finds the current one, contact pages counting as contacts', () => {
    expect(CRM_PAGES.map((page) => page.href)).toEqual(['/app/admin/crm', '/app/admin/crm/contacts', '/app/admin/crm/pipeline', '/app/admin/crm/influencers', '/app/admin/crm/templates', '/app/admin/crm/import']);
    expect(activeCrmPage('/app/admin/crm')).toBe(CrmPage.Today);
    expect(activeCrmPage('/app/admin/crm/contacts/abc')).toBe(CrmPage.Contacts);
    expect(activeCrmPage('/app/admin/crm/pipeline/')).toBe(CrmPage.Pipeline);
    expect(activeCrmPage('/app/admin/crm/influencers/abc')).toBe(CrmPage.Influencers);
    expect(activeCrmPage('/app/admin/stats')).toBeNull();
  });
});
