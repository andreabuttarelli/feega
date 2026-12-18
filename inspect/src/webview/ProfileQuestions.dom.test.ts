import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProfileQuestions from './ProfileQuestions.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const questions = () => {
  const calls = { onanswer: vi.fn(), onskip: vi.fn() };
  mounted = mount(ProfileQuestions, { target: document.body, props: calls });
  flushSync();

  return calls;
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLButtonElement | null;
const tap = (name: string) => (id(name)!.click(), flushSync());

describe('the profile questions', () => {
  it('asks the role, where you work and how you found Feega', () => {
    questions();

    for (const name of ['role-developer', 'role-designer', 'role-marketing', 'role-product', 'role-founder', 'role-other', 'setting-freelance', 'setting-agency', 'setting-startup', 'setting-company', 'setting-personal', 'found-search', 'found-ai', 'found-social', 'found-friend', 'found-newsletter', 'found-other']) {
      expect(id(`profile-${name}`), name).not.toBeNull();
    }
    expect(document.body.textContent).toContain('Where do you work?');
    expect(document.body.textContent).toContain('How did you find Feega?');
  });

  it('has no free text field', () => {
    questions();

    expect(document.querySelector('input, textarea')).toBeNull();
  });

  it('answers with two taps and Done, without team size or how they found Feega', () => {
    const { onanswer } = questions();

    expect(id('profile-done')!.disabled).toBe(true);
    tap('profile-role-designer');
    tap('profile-setting-personal');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'designer', setting: 'personal', teamSize: undefined, foundVia: undefined });
  });

  it('asks the team size for an agency and a company only', () => {
    questions();

    expect(id('profile-team-1-10')).toBeNull();
    tap('profile-setting-agency');
    expect(id('profile-team-1-10')).not.toBeNull();
    expect(id('profile-team-200+')).not.toBeNull();
    tap('profile-setting-startup');
    expect(id('profile-team-1-10')).toBeNull();
    tap('profile-setting-company');
    expect(id('profile-team-51-200')).not.toBeNull();
  });

  it('sends the team size and how they found Feega when picked', () => {
    const { onanswer } = questions();

    tap('profile-role-product');
    tap('profile-setting-company');
    tap('profile-team-11-50');
    tap('profile-found-ai');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'product', setting: 'company', teamSize: '11-50', foundVia: 'ai' });
  });

  it('drops a team size picked for an agency when the setting changes', () => {
    const { onanswer } = questions();

    tap('profile-role-founder');
    tap('profile-setting-agency');
    tap('profile-team-1-10');
    tap('profile-setting-startup');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'founder', setting: 'startup', teamSize: undefined, foundVia: undefined });
  });

  it('skips', () => {
    const { onskip, onanswer } = questions();

    tap('profile-skip');

    expect(onskip).toHaveBeenCalledOnce();
    expect(onanswer).not.toHaveBeenCalled();
  });
});
