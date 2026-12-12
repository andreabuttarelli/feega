import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CloudSteps from './CloudSteps.svelte';
import { NOT_CONNECTED, StepKind, StepStatus, type CloudAgent } from './cloud-agent';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const step = (id: string, kind: StepKind, status: StepStatus) => ({ id, kind, status, label: `file-${id}`, at: 1_700_000_000_000, flash: false });

const show = (steps: CloudAgent['steps']) => {
  const onundo = vi.fn();
  mounted = mount(CloudSteps, { target: document.body, props: { agent: { ...NOT_CONNECTED, steps } as CloudAgent, onundo } });
  flushSync();

  return { onundo };
};

describe('Claude steps in the chat panel', () => {
  it('shows nothing without steps', () => {
    show([]);

    expect(document.querySelector('[data-testid="cloud-steps"]')).toBeNull();
  });

  it('lists the steps, open while one is running', () => {
    show([step('1', StepKind.Read, StepStatus.Done), step('2', StepKind.Edit, StepStatus.Running)]);

    expect(document.querySelectorAll('[data-testid="cloud-step"]')).toHaveLength(2);
    expect((document.querySelector('[data-testid="cloud-steps"]') as HTMLDetailsElement).open).toBe(true);
  });

  it('undoes a finished edit', () => {
    const { onundo } = show([step('1', StepKind.Edit, StepStatus.Done)]);

    (document.querySelector('[data-testid="cloud-step-undo"]') as HTMLElement).click();

    expect(onundo).toHaveBeenCalledWith('1');
  });
});
