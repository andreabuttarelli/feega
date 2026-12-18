import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SkillDecision } from '../messages';
import SkillProposals from './SkillProposals.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (ondecide = vi.fn()) => {
  mounted = mount(SkillProposals, { target: document.body, props: { skills: [{ name: 'lint', description: 'Fix lint' }], ondecide } });
  flushSync();

  return ondecide;
};

describe('the proposed skill card', () => {
  it('names the skill and says an agent proposes it', () => {
    show();

    expect(document.body.textContent).toContain('Agent proposes a skill');
    expect(document.body.textContent).toContain('lint');
  });

  it('accepts or dismisses the skill by name', () => {
    const ondecide = show();

    (document.querySelector('[data-testid="skill-accept"]') as HTMLElement).click();
    (document.querySelector('[data-testid="skill-dismiss"]') as HTMLElement).click();

    expect(ondecide.mock.calls).toEqual([['lint', SkillDecision.Accept], ['lint', SkillDecision.Dismiss]]);
  });
});
