import { describe, expect, it } from 'vitest';
import { FLOW_INSTRUCTIONS, flowTools } from './flow-tools';

const flow = { name: 'Sign up', start: '/', steps: [{ url: '/', kind: 'click', label: "Click 'Go'" }] };

function rig(reply: Record<string, unknown>) {
  const asked: { path: string; project?: string; body?: unknown }[] = [];
  const tools = flowTools(async (path, project, body) => (asked.push({ path, project, body }), reply));

  return { asked, tools };
}

describe('feega_flow_save', () => {
  it('sends the flow to the editor and returns the pictured flow', async () => {
    const { asked, tools } = rig({ ok: true, slug: 'sign-up', pictures: 1 });

    const result = await tools.feega_flow_save.run({ flow, project: '/p' });

    expect(asked).toEqual([{ path: '/flow/save', project: '/p', body: flow }]);
    expect(result).toEqual({ ok: true, slug: 'sign-up', pictures: 1 });
  });

  it('fails with the step to fix when a picture could not be captured', async () => {
    const { tools } = rig({ ok: false, error: 'Step 1 (Click Go) failed: Element not found.' });

    await expect(tools.feega_flow_save.run({ flow })).rejects.toThrow('Step 1 (Click Go) failed: Element not found.');
  });

  it('tells the agent every step must be capturable and that flows go through this tool', () => {
    const { tools } = rig({});

    expect(FLOW_INSTRUCTIONS).toMatch(/feega_flow_save/);
    expect(FLOW_INSTRUCTIONS).toMatch(/every step/i);
    expect(tools.feega_flow_save.description).toContain(FLOW_INSTRUCTIONS);
  });

  it('asks the agent to save each flow as soon as it is ready and to add steps as it finds them', () => {
    expect(FLOW_INSTRUCTIONS).toMatch(/as soon as/i);
    expect(FLOW_INSTRUCTIONS).toMatch(/each step/i);
  });

  it('accepts optional audience and findings in the flow schema', () => {
    const { tools } = rig({});
    const flowSchema = tools.feega_flow_save.input.flow;
    const withFindings = {
      ...flow,
      audience: 'agent',
      findings: [{ step: 0, kind: 'unlabelled-control', message: 'No label', suggestion: 'Add aria-label', selector: 'button', route: '/' }]
    };

    expect(flowSchema.safeParse(flow).success).toBe(true);
    expect(flowSchema.safeParse(withFindings).success).toBe(true);
    expect(flowSchema.safeParse({ ...flow, audience: 'robot' }).success).toBe(false);
    expect(flowSchema.safeParse({ ...flow, findings: [{ step: -1, kind: 'silent-error', message: 'x' }] }).success).toBe(false);
  });

  it('accepts headless tool and api steps without url in the flow schema', () => {
    const { tools } = rig({});
    const flowSchema = tools.feega_flow_save.input.flow;
    const headless = {
      name: 'Agent API',
      start: '',
      audience: 'agent',
      steps: [
        { kind: 'tool', label: 'Call tool', endpoint: 'feega_flow_save', detail: 'Saves the flow' },
        { kind: 'api', label: 'Get profile', endpoint: 'GET /api/v1/me', detail: 'Reads current account' }
      ]
    };

    expect(flowSchema.safeParse(headless).success).toBe(true);
  });
});
