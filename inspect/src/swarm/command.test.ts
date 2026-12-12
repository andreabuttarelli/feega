import { describe, expect, it } from 'vitest';
import { CmdKind, parseStart } from './command';
import { PilotKind } from '../webview/swarm-setup';
import { Screen } from '../webview/swarm-scenario';

describe('parseStart', () => {
  it('reads personas and the pilot', () => {
    expect(parseStart([{ name: 'Mia', goal: 'Find the price', device: 'phone', start: '/pricing' }], 'demo')).toEqual({ kind: CmdKind.Start, pilot: PilotKind.Demo, personas: [{ name: 'Mia', goal: 'Find the price', device: Screen.Phone, start: '/pricing' }] });
  });

  it('defaults the pilot to the agent', () => {
    expect(parseStart([{ goal: 'Sign up' }], null)).toMatchObject({ pilot: PilotKind.Agent });
  });

  it('refuses anything that is not a list of personas with a goal', () => {
    expect(parseStart('x', null)).toBeNull();
    expect(parseStart([{ name: 'Mia' }], null)).toBeNull();
    expect(parseStart([{ goal: 'a', device: 'tablet' }], null)).toBeNull();
    expect(parseStart([{ goal: 'a' }], 'robot')).toBeNull();
  });
});
