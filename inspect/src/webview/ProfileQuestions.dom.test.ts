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

const text = () => document.body.textContent ?? '';

describe('the profile questions', () => {
  it('asks one question at a time, starting with the role', () => {
    questions();

    expect(text()).toContain('1/4');
    expect(id('profile-role-developer')).not.toBeNull();
    expect(id('profile-setting-agency')).toBeNull();
    expect(id('profile-found-ai')).toBeNull();
    expect(id('profile-done')).toBeNull();
  });

  it('has no free text field', () => {
    questions();

    expect(document.querySelector('input, textarea')).toBeNull();
  });

  it('advances as soon as an option is tapped', () => {
    questions();

    tap('profile-role-designer');

    expect(text()).toContain('Where do you work?');
    expect(text()).toContain('2/4');
    expect(id('profile-role-designer')).toBeNull();
  });

  it('skips the team step for a personal setting and counts three steps', () => {
    questions();

    tap('profile-role-designer');
    tap('profile-setting-personal');

    expect(text()).toContain('How did you find Feega?');
    expect(text()).toContain('3/3');
    expect(id('profile-team-1-10')).toBeNull();
  });

  it('asks the team size for an agency and a company', () => {
    questions();
    tap('profile-role-designer');
    tap('profile-setting-agency');
    expect(id('profile-team-200+')).not.toBeNull();
    expect(text()).toContain('3/4');

    document.body.innerHTML = '';
    unmount(mounted!);
    questions();
    tap('profile-role-designer');
    tap('profile-setting-company');
    expect(id('profile-team-51-200')).not.toBeNull();
  });

  it('shows Done only on the last step and sends every answer', () => {
    const { onanswer } = questions();

    tap('profile-role-product');
    tap('profile-setting-company');
    tap('profile-team-11-50');
    expect(id('profile-done')).not.toBeNull();
    tap('profile-found-ai');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'product', setting: 'company', teamSize: '11-50', foundVia: 'ai' });
  });

  it('lets the last question go unanswered', () => {
    const { onanswer } = questions();

    tap('profile-role-designer');
    tap('profile-setting-personal');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'designer', setting: 'personal', teamSize: undefined, foundVia: undefined });
  });

  it('goes back and keeps the previous answer', () => {
    const { onanswer } = questions();

    expect(id('profile-back')).toBeNull();
    tap('profile-role-founder');
    tap('profile-back');
    expect(text()).toContain('1/4');
    tap('profile-role-designer');
    tap('profile-setting-personal');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'designer', setting: 'personal', teamSize: undefined, foundVia: undefined });
  });

  it('drops a team size when the setting changes to one without it', () => {
    const { onanswer } = questions();

    tap('profile-role-founder');
    tap('profile-setting-agency');
    tap('profile-team-1-10');
    tap('profile-back');
    tap('profile-back');
    tap('profile-setting-startup');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'founder', setting: 'startup', teamSize: undefined, foundVia: undefined });
  });

  it('skips the whole card from any step', () => {
    const { onskip, onanswer } = questions();

    tap('profile-role-founder');
    tap('profile-skip');

    expect(onskip).toHaveBeenCalledOnce();
    expect(onanswer).not.toHaveBeenCalled();
  });
});
