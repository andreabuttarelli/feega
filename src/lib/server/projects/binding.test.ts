import { describe, expect, it } from 'vitest';
import { Binding, bindingOf, type BoundProject } from './binding';

const WITH_REPO: BoundProject = { id: 'p1', repo: 'acme/shop', createdBy: 'ada' };
const WITHOUT_REPO: BoundProject = { id: 'p2', repo: null, createdBy: 'ada' };

describe('bindingOf', () => {
  it('binds the same repo, whatever the case, from anyone in the team', () => {
    expect(bindingOf(WITH_REPO, { userId: 'bob', repo: 'Acme/Shop' })).toBe(Binding.Bound);
  });

  it.each(['evil/shop', 'acme/other'])('refuses a repo project when the host reports %s', (repo) => {
    expect(bindingOf(WITH_REPO, { userId: 'ada', repo })).toBe(Binding.Mismatch);
  });

  it('leaves a session unbound when an older host reports no repo', () => {
    expect(bindingOf(WITH_REPO, { userId: 'ada', repo: null })).toBe(Binding.Unbound);
  });

  it('binds a project without a repo only for the member who created it', () => {
    expect(bindingOf(WITHOUT_REPO, { userId: 'ada', repo: null })).toBe(Binding.Bound);
    expect(bindingOf(WITHOUT_REPO, { userId: 'bob', repo: null })).toBe(Binding.Unbound);
    expect(bindingOf(WITHOUT_REPO, { userId: 'bob', repo: 'evil/fork' })).toBe(Binding.Mismatch);
  });
});
