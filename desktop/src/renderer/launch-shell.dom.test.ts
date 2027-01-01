import { describe, expect, it, vi } from 'vitest';
import { launchView, projectRail, Situation, type LaunchPorts } from './launch-shell';
import { NodeStatus, type ShellState } from '../main/types';

const state: ShellState = {
  node: { status: NodeStatus.Ready, message: '' },
  tabs: [],
  active: null,
  email: 'ada@x.test',
  usage: null
} as ShellState;

const portsOf = (overrides: Partial<LaunchPorts> = {}): LaunchPorts => ({
  pickFolder: vi.fn(),
  retry: vi.fn(),
  close: vi.fn(),
  installNode: vi.fn(),
  checkNode: vi.fn(),
  switchTab: vi.fn(),
  home: vi.fn(),
  account: vi.fn(),
  phone: vi.fn(),
  logo: vi.fn(),
  ...overrides
});

describe('launch rail ownership', () => {
  it('lets the home page draw the rail while it covers the window', () => {
    const root = projectRail(state, portsOf()).build();

    expect(root.querySelector('.launch-rail')).toBeNull();
  });

  it('draws no logo or phone button in the launch view', () => {
    const node = { status: NodeStatus.Problem, message: 'no node' };
    const root = launchView({ ...state, node }, portsOf(), Situation.NoNode).build();

    expect(root.querySelector('.launch-rail')).not.toBeNull();
    expect(root.querySelector('[data-testid=rail-logo]')).toBeNull();
    expect(root.querySelector('[data-testid=rail-phone]')).toBeNull();
  });

  it('keeps the launch view account button wired', () => {
    const account = vi.fn();
    const node = { status: NodeStatus.Problem, message: 'no node' };
    const root = launchView({ ...state, node }, portsOf({ account }), Situation.NoNode).build();
    const button = root.querySelector<HTMLButtonElement>('[data-testid=rail-account]');

    button?.click();
    expect(account).toHaveBeenCalledTimes(1);
  });
});
