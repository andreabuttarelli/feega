import { describe, expect, it } from 'vitest';
import { PARAM_COLUMNS, eventParams } from './event-params';

describe('eventParams', () => {
  it('shows labelled chips and hides null, empty and unlisted columns', () => {
    const chips = eventParams({ editor: 'npx', os: 'darwin', framework: null, step: '', typescript: false, duration_ms: 2500, lines_added: 0, unknown_column: 'x' });

    expect(chips).toEqual([
      { label: 'editor', value: 'npx' },
      { label: 'os', value: 'darwin' },
      { label: 'typescript', value: 'no' },
      { label: 'duration', value: '2.5 s' },
      { label: 'lines added', value: '0' }
    ]);
  });

  it('shortens ids and formats durations and booleans', () => {
    const chips = eventParams({ install_id: 'a1b2c3d4-0000-4000-8000-000000000000', session_id: 'ffffffff-1111', device_id: '0123456789abcdef0123456789abcdef', ci: true, duration_ms: 420 });

    expect(chips).toEqual(expect.arrayContaining([
      { label: 'install', value: 'a1b2c3d4' },
      { label: 'session', value: 'ffffffff' },
      { label: 'device', value: '01234567' },
      { label: 'ci', value: 'yes' },
      { label: 'duration', value: '420 ms' }
    ]));
  });

  it('never shows or selects the repository name or hash', () => {
    const chips = eventParams({ repo_name: 'secret/repo', repo_hash: 'abc', repo_visibility: 'private', repo_host: 'github.com' });

    expect(JSON.stringify(chips)).not.toContain('secret');
    expect(chips.map((chip) => chip.label)).toEqual(['repo visibility', 'repo host']);
    expect(PARAM_COLUMNS).not.toContain('repo_name');
    expect(PARAM_COLUMNS).not.toContain('repo_hash');
  });
});
