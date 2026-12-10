export type ScanRules = {
  folders: string[];
  skipped: string[];
  hiddenPrefix: string;
  depth: number;
  budgetMs: number;
  maxResults: number;
};

export const SCAN: ScanRules = {
  folders: ['code', 'Code', 'dev', 'Developer', 'Projects', 'projects', 'src', 'Documents/GitHub', 'GitHub', 'repos', 'Desktop', 'Documents'],
  skipped: ['node_modules', '.git', 'Library'],
  hiddenPrefix: '.',
  depth: 3,
  budgetMs: 1500,
  maxResults: 20
};
