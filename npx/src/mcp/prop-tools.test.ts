import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FAMILIES } from './families';
import { propTools } from './prop-tools';

type Call = { path: string; project?: string; body?: unknown };

function rig(answer: Record<string, unknown>) {
  const calls: Call[] = [];
  const tools = propTools(async (path, project, body) => (calls.push({ path, project, body }), answer));

  return { tools, calls };
}

describe('the prop tools', () => {
  it('declares two tools', () => {
    expect(Object.keys(propTools(async () => ({}))).sort()).toEqual(['feega_prop_controls', 'feega_set_props']);
  });

  it('asks the editor for the controls of a component', async () => {
    const { tools, calls } = rig({ ok: true, controls: [] });

    await tools.feega_prop_controls.run({ component: 'src/Card.tsx', project: '/work/app' });

    expect(calls).toEqual([{ path: '/props/controls?component=src%2FCard.tsx', project: '/work/app', body: undefined }]);
  });

  it('sends the values to set and the props to reset', async () => {
    const { tools, calls } = rig({ ok: true, set: ['size'], removed: ['tone'] });

    await tools.feega_set_props.run({ component: 'src/Card.tsx', usage: 'src/Home.tsx:4:3', set: { size: 'lg' }, remove: ['tone'] });

    expect(calls[0]).toEqual({ path: '/props/set', project: undefined, body: { component: 'src/Card.tsx', usage: 'src/Home.tsx:4:3', set: { size: 'lg' }, remove: ['tone'] } });
  });

  it('turns the refusal of the editor into an error the agent can read', async () => {
    const { tools } = rig({ ok: false, errors: ['size: use one of sm, lg'] });

    await expect(tools.feega_set_props.run({ component: 'a', usage: 'b:1:1', set: { size: 'xl' } })).rejects.toThrow('size: use one of sm, lg');
  });

  it('needs a component and a usage', () => {
    const schema = z.object(propTools(async () => ({})).feega_set_props.input);

    expect(schema.safeParse({ component: 'a' }).success).toBe(false);
    expect(schema.safeParse({ component: 'a', usage: 'b:1:1' }).success).toBe(true);
  });

  it('is listed in a family of the agent surface', () => {
    const tools = FAMILIES.flatMap((family) => Object.values(family.actions).map((action) => action.tool));

    expect(tools).toContain('feega_set_props');
    expect(tools).toContain('feega_prop_controls');
  });
});
