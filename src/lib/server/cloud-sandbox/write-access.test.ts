import { describe, expect, it } from 'vitest';
import { Access, accessOf, type AccessPort, type Installation } from './write-access';

const own: Installation = { id: 1, owner: 'andreabuttarelli', url: 'https://github.com/settings/installations/1', contentsWrite: true, selection: 'all', suspended: false };

const port = (installations: Installation[], repos: Record<number, string[]> = {}): AccessPort => ({ installations: async () => installations, repos: async (id) => repos[id] ?? [] });

describe('can Feega write to this repository', () => {
  it('says yes when the installation of the owner covers all repositories with contents write', async () => {
    expect(await accessOf(port([own]), 'andreabuttarelli/feega')).toBe(Access.Allowed);
  });

  it('says not installed for an organisation that has no installation, although the repository is public and readable', async () => {
    expect(await accessOf(port([own]), 'anomaliaso/anomalia-leads')).toBe(Access.NotInstalled);
  });

  it('matches the owner in any letter case', async () => {
    expect(await accessOf(port([own]), 'AndreaButtarelli/feega')).toBe(Access.Allowed);
  });

  it('says no contents write when the installation lacks that permission', async () => {
    expect(await accessOf(port([{ ...own, contentsWrite: false }]), 'andreabuttarelli/feega')).toBe(Access.NoContentsWrite);
  });

  it('says suspended when the installation is suspended', async () => {
    expect(await accessOf(port([{ ...own, suspended: true }]), 'andreabuttarelli/feega')).toBe(Access.Suspended);
  });

  it('looks at the selected repositories, and says not covered when this one is not among them', async () => {
    const selected: Installation = { ...own, selection: 'selected' };

    expect(await accessOf(port([selected], { 1: ['andreabuttarelli/other'] }), 'andreabuttarelli/feega')).toBe(Access.RepoNotCovered);
    expect(await accessOf(port([selected], { 1: ['andreabuttarelli/Feega'] }), 'andreabuttarelli/feega')).toBe(Access.Allowed);
  });

  it('is allowed when any installation of the owner covers it', async () => {
    expect(await accessOf(port([{ ...own, id: 2, contentsWrite: false }, own]), 'andreabuttarelli/feega')).toBe(Access.Allowed);
  });

  it('does not block anybody when GitHub cannot be asked', async () => {
    const broken: AccessPort = { installations: async () => { throw new Error('down'); }, repos: async () => [] };

    expect(await accessOf(broken, 'andreabuttarelli/feega')).toBe(Access.Unknown);
  });
});
