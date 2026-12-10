export type ProjectEventRow = {
  install_id: string;
  device_id: string | null;
  event: string;
  created_at: string;
  editor: string | null;
  os: string | null;
  framework: string | null;
  framework_version: string | null;
  package_manager: string | null;
  monorepo: boolean | null;
  typescript: boolean | null;
  size_bucket: string | null;
  repo_name: string | null;
  repo_hash: string | null;
  repo_visibility: string | null;
  repo_host: string | null;
  browser: string | null;
  browser_major: number | null;
  form_factor: string | null;
  viewport_bucket: string | null;
  node_major: number | null;
  cpu_bucket: string | null;
  ram_bucket: string | null;
  host_version: string | null;
};

export type Count = { value: string; installs: number };
export type PublicRepo = { name: string; first: string; last: string; installs: number };

export type ProjectsData = {
  empty: boolean;
  distinct: { installs: number; devices: number };
  frameworks: Count[];
  frameworkVersions: Count[];
  packageManagers: Count[];
  visibility: Count[];
  hosts: Count[];
  sizes: Count[];
  monorepo: Count[];
  typescript: Count[];
  projectsPerInstall: Count[];
  publicRepos: PublicRepo[];
  devices: { os: Count[]; editors: Count[]; browsers: Count[]; formFactors: Count[]; viewports: Count[]; nodeMajors: Count[]; cpus: Count[]; rams: Count[]; hostVersions: Count[] };
};

export type ProjectsSource = { summary: () => Promise<ProjectsData> };

const PROJECT_EVENT ='project_detected';
const DAY_LENGTH = 10;
const MAX_PUBLIC_REPOS = 100;
const MANY_PROJECTS = 3;

const yesNo = (value: boolean | null) => (value === null ? null : value ? 'yes' : 'no');

const byInstalls = (a: Count, b: Count) => b.installs - a.installs || a.value.localeCompare(b.value);

function countLatest(rows: ProjectEventRow[], valueOf: (row: ProjectEventRow) => string | null): Count[] {
  const latest = new Map<string, string>();

  for (const row of rows) {
    const value = valueOf(row);
    if (value !== null) {
      latest.set(row.install_id, value);
    }
  }

  const counts = new Map<string, number>();
  for (const value of latest.values()) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts].map(([value, installs]) => ({ value, installs })).sort(byInstalls);
}

const projectKey = (row: ProjectEventRow) => row.repo_hash ?? row.repo_name;

function perInstall(rows: ProjectEventRow[]): Count[] {
  const projects = new Map<string, Set<string>>();

  for (const row of rows) {
    const key = projectKey(row);
    if (key) {
      projects.set(row.install_id, (projects.get(row.install_id) ?? new Set()).add(key));
    }
  }

  const counts = new Map<string, number>();
  for (const set of projects.values()) {
    const value = set.size >= MANY_PROJECTS ? `${MANY_PROJECTS}+` : String(set.size);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts].map(([value, installs]) => ({ value, installs })).sort((a, b) => a.value.localeCompare(b.value));
}

function publicRepos(rows: ProjectEventRow[]): PublicRepo[] {
  const repos = new Map<string, { first: string; last: string; installs: Set<string> }>();

  for (const row of rows) {
    if (row.repo_visibility !== 'public' || !row.repo_name) {
      continue;
    }

    const day = row.created_at.slice(0, DAY_LENGTH);
    const own = repos.get(row.repo_name) ?? { first: day, last: day, installs: new Set<string>() };
    own.first = day < own.first ? day : own.first;
    own.last = day > own.last ? day : own.last;
    own.installs.add(row.install_id);
    repos.set(row.repo_name, own);
  }

  return [...repos]
    .map(([name, { first, last, installs }]) => ({ name, first, last, installs: installs.size }))
    .sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name))
    .slice(0, MAX_PUBLIC_REPOS);
}

const text = (value: string | number | null) => (value === null ? null : String(value));

function aggregate(unsorted: ProjectEventRow[]): ProjectsData {
  const rows = unsorted.toSorted((a, b) => a.created_at.localeCompare(b.created_at));
  const latest = (valueOf: (row: ProjectEventRow) => string | null) => countLatest(rows, valueOf);

  return {
    empty: !rows.some((row) => row.event === PROJECT_EVENT),
    distinct: { installs: new Set(rows.map((row) => row.install_id)).size, devices: new Set(rows.flatMap((row) => (row.device_id ? [row.device_id] : []))).size },
    frameworks: latest((row) => row.framework),
    frameworkVersions: latest((row) => (row.framework && row.framework_version ? `${row.framework} ${row.framework_version}` : null)),
    packageManagers: latest((row) => row.package_manager),
    visibility: latest((row) => row.repo_visibility),
    hosts: latest((row) => row.repo_host),
    sizes: latest((row) => row.size_bucket),
    monorepo: latest((row) => yesNo(row.monorepo)),
    typescript: latest((row) => yesNo(row.typescript)),
    projectsPerInstall: perInstall(rows),
    publicRepos: publicRepos(rows),
    devices: {
      os: latest((row) => row.os),
      editors: latest((row) => row.editor),
      browsers: latest((row) => row.browser),
      formFactors: latest((row) => row.form_factor),
      viewports: latest((row) => row.viewport_bucket),
      nodeMajors: latest((row) => text(row.node_major)),
      cpus: latest((row) => row.cpu_bucket),
      rams: latest((row) => row.ram_bucket),
      hostVersions: latest((row) => row.host_version)
    }
  };
}

export type ProjectsSummary = {
  empty: boolean;
  installs: number;
  devices: number;
  counts: { dim: string; value: string; installs: number }[];
  perInstall: { projects: number; installs: number }[];
  publicRepos: PublicRepo[];
};

export function projectsFromSummary(summary: ProjectsSummary): ProjectsData {
  const dim = (name: string): Count[] =>
    summary.counts
      .filter((row) => row.dim === name)
      .map(({ value, installs }) => ({ value, installs }))
      .sort(byInstalls);

  const buckets = new Map<string, number>();
  for (const { projects, installs } of summary.perInstall) {
    const value = projects >= MANY_PROJECTS ? `${MANY_PROJECTS}+` : String(projects);
    buckets.set(value, (buckets.get(value) ?? 0) + installs);
  }

  return {
    empty: summary.empty,
    distinct: { installs: summary.installs, devices: summary.devices },
    frameworks: dim('frameworks'),
    frameworkVersions: dim('frameworkVersions'),
    packageManagers: dim('packageManagers'),
    visibility: dim('visibility'),
    hosts: dim('hosts'),
    sizes: dim('sizes'),
    monorepo: dim('monorepo'),
    typescript: dim('typescript'),
    projectsPerInstall: [...buckets].map(([value, installs]) => ({ value, installs })).sort((a, b) => a.value.localeCompare(b.value)),
    publicRepos: summary.publicRepos,
    devices: {
      os: dim('os'),
      editors: dim('editors'),
      browsers: dim('browsers'),
      formFactors: dim('formFactors'),
      viewports: dim('viewports'),
      nodeMajors: dim('nodeMajors'),
      cpus: dim('cpus'),
      rams: dim('rams'),
      hostVersions: dim('hostVersions')
    }
  };
}

export const pagedProjects = (events: () => Promise<ProjectEventRow[]>): ProjectsSource => ({ summary: async () => aggregate(await events()) });

export async function loadProjects(source: ProjectsSource): Promise<ProjectsData | null> {
  try {
    return await source.summary();
  } catch (error) {
    console.error('admin stats: projects failed', error);
    return null;
  }
}
