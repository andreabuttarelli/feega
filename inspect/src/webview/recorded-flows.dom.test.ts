import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentProblemKind, FlowAudience, StepKind, type AgentFinding, type LoadedFlow } from '../host/flow-record';
import RecordedFlows from './RecordedFlows.svelte';
import { layoutRecorded } from './recorded-layout';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const finding = (step: number, kind: AgentProblemKind, message: string): AgentFinding => ({ step, kind, message });

const makeFlow = (slug: string, name: string, audience: FlowAudience, findings: AgentFinding[]): LoadedFlow => ({
  flow: {
    name,
    slug,
    start: '/',
    viewport: { w: 1280, h: 800 },
    audience,
    findings,
    steps: [
      { url: '/', kind: StepKind.Click, label: "Click 'Start'", src: null, box: null, image: 'f/01.webp' },
      { url: '/next', kind: StepKind.Click, label: "Click 'Next'", src: null, box: null, image: 'f/02.webp' }
    ]
  },
  images: {}
});

function mountFlows(loaded: LoadedFlow[], onfix?: (flowName: string, item: AgentFinding) => void) {
  const { cards, rows, branches } = layoutRecorded(loaded, { x: 0, y: 0 }, {}, {});
  mounted = mount(RecordedFlows, {
    target: document.body,
    props: {
      cards,
      rows,
      branches,
      replaying: null,
      onopen: () => undefined,
      onreplay: () => undefined,
      onsignin: () => undefined,
      onfix
    }
  });
  flushSync();
}

describe('RecordedFlows agent audience and findings', () => {
  it('shows the Agent badge only on agent flows', () => {
    mountFlows([
      makeFlow('h1', 'Human Flow', FlowAudience.Human, []),
      makeFlow('a1', 'Agent Flow', FlowAudience.Agent, [])
    ]);

    const badges = [...document.querySelectorAll('[data-testid="flow-audience-badge"]')];
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent?.trim()).toBe('Agent');
    expect(badges[0].closest('[data-testid="flow-row"]')?.textContent).toContain('Agent Flow');
  });

  it('shows findings on matching step cards and calls onfix with flow name and finding', () => {
    const issue = finding(1, AgentProblemKind.UnlabelledControl, 'Missing aria-label');
    const onfix = vi.fn();
    mountFlows([makeFlow('a1', 'Checkout Agent', FlowAudience.Agent, [issue])], onfix);

    const fixButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-testid="agent-finding-fix"]')];
    expect(fixButtons).toHaveLength(1);
    expect(fixButtons[0].closest('[data-testid="flow-snap"]')?.textContent).toContain('Missing aria-label');

    fixButtons[0].click();

    expect(onfix).toHaveBeenCalledWith('Checkout Agent', issue);
  });

  it('hides findings controls when a flow has no findings', () => {
    mountFlows([makeFlow('h1', 'Human Flow', FlowAudience.Human, [])]);

    expect(document.querySelectorAll('[data-testid="agent-finding-fix"]')).toHaveLength(0);
  });
});
