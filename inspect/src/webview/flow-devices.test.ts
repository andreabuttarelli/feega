import { describe, expect, it } from 'vitest';
import { FlowAudience, StepKind, type LoadedFlow } from '../host/flow-record';
import { DeviceMode, deviceModeOf, deviceOfFlow, flowShown } from './flow-devices.svelte';

const makeFlow = (slug: string, w: number, audience?: FlowAudience, kind: StepKind = StepKind.Click): LoadedFlow => ({
  flow: {
    name: slug,
    slug,
    start: '/',
    viewport: { w, h: w <= 600 ? 844 : 800 },
    ...(audience === undefined ? {} : { audience }),
    steps: [{ url: '', kind, label: 'Step', src: null, box: null, image: '' }]
  },
  images: {}
});

describe('flowShown', () => {
  it('shows human flows only in their matching device mode', () => {
    const desktop = makeFlow('desk', 1280, FlowAudience.Human);
    const phone = makeFlow('mob', 390, FlowAudience.Human);

    expect(flowShown(desktop, DeviceMode.Desktop)).toBe(true);
    expect(flowShown(desktop, DeviceMode.Phone)).toBe(false);
    expect(flowShown(phone, DeviceMode.Phone)).toBe(true);
    expect(flowShown(phone, DeviceMode.Desktop)).toBe(false);
  });

  it('always shows agent flows in both desktop and phone modes', () => {
    const desktopAgent = makeFlow('agent-desk', 1280, FlowAudience.Agent);
    const phoneAgent = makeFlow('agent-mob', 390, FlowAudience.Agent);
    const headlessAgent = makeFlow('agent-mcp', 0, FlowAudience.Agent, StepKind.Tool);

    expect(flowShown(desktopAgent, DeviceMode.Desktop)).toBe(true);
    expect(flowShown(desktopAgent, DeviceMode.Phone)).toBe(true);
    expect(flowShown(phoneAgent, DeviceMode.Desktop)).toBe(true);
    expect(flowShown(phoneAgent, DeviceMode.Phone)).toBe(true);
    expect(flowShown(headlessAgent, DeviceMode.Desktop)).toBe(true);
    expect(flowShown(headlessAgent, DeviceMode.Phone)).toBe(true);
  });
});

describe('deviceModeOf', () => {
  it('defaults to desktop when only headless zero-width agent flows exist', () => {
    expect(deviceModeOf(null, [makeFlow('agent-api', 0, FlowAudience.Agent, StepKind.Api)])).toBe(DeviceMode.Desktop);
  });

  it('honors an explicit device choice', () => {
    expect(deviceModeOf(DeviceMode.Phone, [makeFlow('desk', 1280, FlowAudience.Human)])).toBe(DeviceMode.Phone);
  });

  it('picks phone when only human phone flows exist alongside desktop agent flows', () => {
    const flows = [makeFlow('mob', 390, FlowAudience.Human), makeFlow('agent-desk', 1280, FlowAudience.Agent)];

    expect(deviceModeOf(null, flows)).toBe(DeviceMode.Phone);
  });

  it('classifies zero-width viewport flows as desktop only via flowShown', () => {
    expect(deviceOfFlow(makeFlow('mob', 390, FlowAudience.Human))).toBe(DeviceMode.Phone);
    expect(deviceOfFlow(makeFlow('desk', 1280, FlowAudience.Human))).toBe(DeviceMode.Desktop);
  });
});
