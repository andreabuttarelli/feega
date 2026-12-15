export enum AppCategory {
  All = 'all',
  Productivity = 'productivity',
  Communication = 'communication',
  Design = 'design',
  Analytics = 'analytics',
  More = 'more'
}

export enum AppsStep {
  SignedOut = 'signed-out',
  Ready = 'ready'
}

export type AppToolkit = { slug: string; name: string; description: string; logo: string | null; category: AppCategory; recommended: boolean; connected: boolean };

export type AppFilter = { search: string; category: AppCategory };

export type AppsView = {
  step: AppsStep;
  team: string | null;
  canManage: boolean;
  toolkits: AppToolkit[];
  error?: string;
};
