export enum Site {
  Landing = 'landing',
  App = 'app',
  Docs = 'docs',
  Blog = 'blog'
}

type SiteEntry = { id: Site; label: string; projectId: string };

export const VERCEL_TEAM_ID = 'team_wWk9EtwETritPiiIdh0CHqua';

export const TRAFFIC_TOKEN_ENV = 'VERCEL_ANALYTICS_TOKEN';

export const SITES: readonly SiteEntry[] = [
  { id: Site.Landing, label: 'Landing', projectId: 'prj_V7f935RhytdbTUSVjngGIDdVuSJ0' },
  { id: Site.App, label: 'App', projectId: 'prj_2XbPjehleZ9ulUYweIMKtmcjzOHC' },
  { id: Site.Docs, label: 'Docs', projectId: 'prj_spuvPDXx0Lfoxc7sEuWKCCm2AkPZ' },
  { id: Site.Blog, label: 'Blog', projectId: 'prj_BoTkXM9Cx4NCXcjVGfOJMIx5W8iz' }
];
