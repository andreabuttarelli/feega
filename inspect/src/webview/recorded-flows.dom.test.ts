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

  it('renders headless tool and api steps as text cards without retake placeholder', () => {
    const issue = finding(0, AgentProblemKind.SilentError, 'No error body');
    const onfix = vi.fn();
    const headlessFlow: LoadedFlow = {
      flow: {
        name: 'API Agent',
        slug: 'api-agent',
        start: '',
        viewport: { w: 1280, h: 800 },
        audience: FlowAudience.Agent,
        findings: [issue],
        steps: [
          { url: '', kind: StepKind.Tool, label: 'Run search', endpoint: 'feega_search', detail: 'Queries the index', src: null, box: null, image: '' },
          { url: '', kind: StepKind.Api, label: 'Load user', endpoint: 'GET /api/v1/me', detail: 'Fetches profile', src: null, box: null, image: '' }
        ]
      },
      images: {}
    };

    mountFlows([headlessFlow], onfix);

    const cards = [...document.querySelectorAll('[data-testid="headless-step"]')];
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('MCP');
    expect(cards[0].textContent).toContain('feega_search');
    expect(cards[0].textContent).toContain('Run search');
    expect(cards[0].textContent).toContain('Queries the index');
    expect(cards[1].textContent).toContain('API');
    expect(cards[1].textContent).toContain('GET /api/v1/me');
    expect(document.querySelectorAll('[data-testid="flow-retake"]')).toHaveLength(0);

    const fixButton = document.querySelector<HTMLButtonElement>('[data-testid="agent-finding-fix"]');
    fixButton?.click();
    expect(onfix).toHaveBeenCalledWith('API Agent', issue);
  });
});
