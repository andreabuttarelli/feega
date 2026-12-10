import { describe, expect, it } from 'vitest';
import { loadProjects, pagedProjects, projectsFromSummary, type ProjectEventRow } from './stats-projects';

const row = (over: Partial<ProjectEventRow> = {}): ProjectEventRow => ({
  install_id: 'a',
  device_id: null,
  event: 'project_detected',
  created_at: '2026-12-03T10:00:00+00:00',
  editor: 'vscode',
  os: 'darwin',
  framework: null,
  framework_version: null,
  package_manager: null,
  monorepo: null,
  typescript: null,
  size_bucket: null,
  repo_name: null,
  repo_hash: null,
  repo_visibility: null,
  repo_host: null,
  browser: null,
  browser_major: null,
  form_factor: null,
  viewport_bucket: null,
  node_major: null,
  cpu_bucket: null,
  ram_bucket: null,
  host_version: null,
  ...over
});

const load = (rows: ProjectEventRow[]) => loadProjects(pagedProjects(async () => rows));

describe('loadProjects', () => {
  it('is empty, not failed, while no project data exists', async () => {
    const data = await load([]);

    expect(data).toMatchObject({ empty: true, frameworks: [], publicRepos: [] });
  });

  it('counts each install once, by its latest value', async () => {
    const data = await load([
      row({ install_id: 'a', framework: 'next', package_manager: 'npm', created_at: '2026-12-01T10:00:00+00:00' }),
      row({ install_id: 'a', framework: 'sveltekit', package_manager: 'pnpm', created_at: '2026-12-02T10:00:00+00:00' }),
      row({ install_id: 'b', framework: 'sveltekit', package_manager: 'pnpm' })
    ]);

    expect(data?.frameworks).toEqual([{ value: 'sveltekit', installs: 2 }]);
    expect(data?.packageManagers).toEqual([{ value: 'pnpm', installs: 2 }]);
  });

  it('splits public and private, hosts, sizes, monorepo and typescript', async () => {
    const data = await load([
      row({ install_id: 'a', repo_visibility: 'public', repo_host: 'github', repo_name: 'ada/site', size_bucket: '<50', monorepo: false, typescript: true }),
      row({ install_id: 'b', repo_visibility: 'private', repo_host: 'github', repo_hash: 'h1', size_bucket: '<200', monorepo: true, typescript: true }),
      row({ install_id: 'c', repo_host: 'none', size_bucket: '<50', monorepo: false, typescript: false })
    ]);

    expect(data?.visibility).toEqual(expect.arrayContaining([{ value: 'public', installs: 1 }, { value: 'private', installs: 1 }]));
    expect(data?.hosts).toEqual(expect.arrayContaining([{ value: 'github', installs: 2 }, { value: 'none', installs: 1 }]));
    expect(data?.sizes).toEqual(expect.arrayContaining([{ value: '<50', installs: 2 }, { value: '<200', installs: 1 }]));
    expect(data?.monorepo).toEqual(expect.arrayContaining([{ value: 'yes', installs: 1 }, { value: 'no', installs: 2 }]));
    expect(data?.typescript).toEqual(expect.arrayContaining([{ value: 'yes', installs: 2 }, { value: 'no', installs: 1 }]));
  });

  it('counts distinct projects per install, by hash or public name', async () => {
    const data = await load([
      row({ install_id: 'a', repo_hash: 'h1', repo_visibility: 'private' }),
      row({ install_id: 'a', repo_hash: 'h1', repo_visibility: 'private' }),
      row({ install_id: 'a', repo_name: 'ada/site', repo_visibility: 'public' }),
      row({ install_id: 'b', repo_hash: 'h2', repo_visibility: 'private' }),
      row({ install_id: 'c', repo_host: 'none' })
    ]);

    expect(data?.projectsPerInstall).toEqual([
      { value: '1', installs: 1 },
      { value: '2', installs: 1 }
    ]);
  });

  it('lists public repos with first and last seen, never a private one', async () => {
    const data = await load([
      row({ install_id: 'a', repo_name: 'ada/site', repo_visibility: 'public', created_at: '2026-12-01T10:00:00+00:00' }),
      row({ install_id: 'b', repo_name: 'ada/site', repo_visibility: 'public', created_at: '2026-12-04T10:00:00+00:00' }),
      row({ install_id: 'a', repo_name: 'ada/secret', repo_hash: 'h1', repo_visibility: 'private' })
    ]);

    expect(data?.publicRepos).toEqual([{ name: 'ada/site', first: '2026-12-01', last: '2026-12-04', installs: 2 }]);
  });

  it('reports devices, operating systems, editors, browsers and buckets', async () => {
    const data = await load([
      row({ install_id: 'a', device_id: 'd1', event: 'opened', os: 'darwin', editor: 'vscode', node_major: 22, cpu_bucket: '5-8', ram_bucket: '<=16', host_version: '1.92.0' }),
      row({ install_id: 'b', device_id: 'd1', event: 'opened', os: 'darwin', editor: 'npx', node_major: 22, cpu_bucket: '5-8', ram_bucket: '<=16' }),
      row({ install_id: 'c', device_id: 'd2', event: 'opened', os: 'web', editor: 'other', browser: 'chrome', form_factor: 'mobile', viewport_bucket: '<640' })
    ]);

    expect(data?.distinct).toEqual({ installs: 3, devices: 2 });
    expect(data?.devices.os).toEqual([{ value: 'darwin', installs: 2 }, { value: 'web', installs: 1 }]);
    expect(data?.devices.editors).toHaveLength(3);
    expect(data?.devices.browsers).toEqual([{ value: 'chrome', installs: 1 }]);
    expect(data?.devices.formFactors).toEqual([{ value: 'mobile', installs: 1 }]);
    expect(data?.devices.viewports).toEqual([{ value: '<640', installs: 1 }]);
    expect(data?.devices.nodeMajors).toEqual([{ value: '22', installs: 2 }]);
    expect(data?.devices.cpus).toEqual([{ value: '5-8', installs: 2 }]);
    expect(data?.devices.rams).toEqual([{ value: '<=16', installs: 2 }]);
    expect(data?.devices.hostVersions).toEqual([{ value: '1.92.0', installs: 1 }]);
  });

  it('is null when the read fails', async () => {
    const data = await loadProjects({
      summary: async () => {
        throw new Error('down');
      }
    });

    expect(data).toBeNull();
  });
});

describe('sql summary', () => {
  const summary = {
    empty: false,
    installs: 3,
    devices: 2,
    counts: [
      { dim: 'frameworks', value: 'astro', installs: 1 },
      { dim: 'frameworks', value: 'next', installs: 2 },
      { dim: 'os', value: 'darwin', installs: 3 },
      { dim: 'nodeMajors', value: '22', installs: 2 }
    ],
    perInstall: [
      { projects: 1, installs: 2 },
      { projects: 5, installs: 1 },
      { projects: 3, installs: 1 }
    ],
    publicRepos: [{ name: 'a/b', first: '2026-12-01', last: '2026-12-03', installs: 2 }]
  };

  it('shapes the raw counts like the in-memory path', () => {
    const data = projectsFromSummary(summary);

    expect(data.frameworks).toEqual([
      { value: 'next', installs: 2 },
      { value: 'astro', installs: 1 }
    ]);
    expect(data.devices.os).toEqual([{ value: 'darwin', installs: 3 }]);
    expect(data.devices.nodeMajors).toEqual([{ value: '22', installs: 2 }]);
    expect(data.devices.browsers).toEqual([]);
    expect(data.distinct).toEqual({ installs: 3, devices: 2 });
    expect(data.publicRepos).toEqual(summary.publicRepos);
  });

  it('buckets installs with many projects under 3+', () => {
    expect(projectsFromSummary(summary).projectsPerInstall).toEqual([
      { value: '1', installs: 2 },
      { value: '3+', installs: 2 }
    ]);
  });

  it('answers the same as the paged source for the same rows', async () => {
    const rows = [row({ install_id: 'a', framework: 'next' }), row({ install_id: 'b', framework: 'next' }), row({ install_id: 'c', framework: 'astro' })];
    const paged = await loadProjects(pagedProjects(async () => rows));
    const sql = projectsFromSummary({
      empty: false,
      installs: 3,
      devices: 0,
      counts: [
        { dim: 'frameworks', value: 'next', installs: 2 },
        { dim: 'frameworks', value: 'astro', installs: 1 },
        { dim: 'os', value: 'darwin', installs: 3 },
        { dim: 'editors', value: 'vscode', installs: 3 }
      ],
      perInstall: [],
      publicRepos: []
    });

    expect(sql).toEqual(paged);
  });
});
