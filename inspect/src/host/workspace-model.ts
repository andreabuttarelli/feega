export enum Layout {
  Monorepo = 'monorepo',
  Siblings = 'siblings'
}

export type Project = { name: string; path: string; framework: string; icon: string | null };

export type Workspace = { layout: Layout; projects: Project[]; hosts: Record<string, string> };
