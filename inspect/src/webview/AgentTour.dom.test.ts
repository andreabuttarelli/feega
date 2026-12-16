import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AgentTour from './AgentTour.svelte';
import { TASKS } from './onboarding-tasks';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const rail = (slugs: string[]) => {
  document.body.innerHTML = slugs.map((slug) => `<button data-testid="rail-agent" data-slug="${slug}">${slug}</button>`).join('');
};

const tour = () => {
  const ondismiss = vi.fn();
  mounted = mount(AgentTour, { target: document.body, props: { ondismiss } });
  flushSync();

  return ondismiss;
};

const tips = () => [...document.querySelectorAll<HTMLElement>('[data-testid="tour-tip"]')];

describe('the tour of the agents rail', () => {
  it('points at the chat of every agent that is in the rail', () => {
    rail(TASKS.map((task) => task.slug));
    tour();

    expect(tips().map((tip) => tip.dataset.slug)).toEqual(TASKS.map((task) => task.slug));
    expect(tips()[1].textContent).toContain('Developer fixes errors');
  });

  it('skips an agent the rail does not show', () => {
    rail(['designer', 'growth']);
    tour();

    expect(tips().map((tip) => tip.dataset.slug)).toEqual(['designer', 'growth']);
  });

  it('goes away on a click or Escape', () => {
    rail(['designer']);
    const ondismiss = tour();
    document.querySelector<HTMLElement>('[data-testid="tour"]')!.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(ondismiss).toHaveBeenCalledTimes(2);
  });
});
