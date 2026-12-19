import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import Page from './+page.svelte';

const MAC = {
  id: 'abcdefghij',
  name: 'Studio Mac',
  kind: 'own',
  owner: { userId: 'owner', name: 'Ada Lovelace', avatar: null },
  online: true,
  lastSeenAt: '2026-12-19T11:59:30Z',
  platform: 'darwin',
  version: '1.4.0',
  people: [{ userId: 'bo', name: 'Bo', avatar: null, role: 'editor' }],
  canManage: true
};

const CLOUD = { ...MAC, id: 'bcdefghijk', name: 'Cloud box', kind: 'cloud', online: false, platform: 'linux', version: '1.3.2', people: [], canManage: false };

function page(machines: object[]) {
  return render(Page, { props: { data: { org: { id: 'org-1', name: 'Acme' }, machines }, form: null } as never }).body;
}

describe('the /app/machines page', () => {
  it('has one lowercase title', () => {
    expect(page([])).toMatch(/<h1[^>]*>machines<\/h1>/);
  });

  it('explains a team machine and says adding one is coming soon when there are none', () => {
    const body = page([]);

    expect(body).toContain('A team machine is a computer');
    expect(body).toContain('Add this machine');
    expect(body).toContain('Coming soon.');
  });

  it('shows name, owner, kind, state, platform, version and people of each machine', () => {
    const body = page([MAC]);

    for (const text of ['Studio Mac', 'Ada Lovelace', 'Own', 'Online', 'macOS', '1.4.0', 'Bo', 'Editor']) {
      expect(body).toContain(text);
    }
  });

  it('marks a machine that is not heard from as offline and cloud', () => {
    const body = page([CLOUD]);

    expect(body).toContain('Offline');
    expect(body).toContain('Cloud');
    expect(body).toContain('Nobody is on this machine.');
  });

  it('offers rename, remove and revoke only where the viewer may manage the machine', () => {
    const managed = page([MAC]);
    const readOnly = page([{ ...MAC, canManage: false }]);

    expect(managed).toContain('Rename');
    expect(managed).toContain('Revoke');
    expect(managed).toContain('Remove');
    expect(readOnly).not.toContain('Rename');
    expect(readOnly).not.toContain('Revoke');
    expect(readOnly).not.toContain('Remove');
  });
});
