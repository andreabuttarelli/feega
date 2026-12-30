import { describe, expect, it, vi } from 'vitest';
import { launchRail, type LaunchPorts } from './launch-shell';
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

describe('launchRail phone button', () => {
  it('places the phone button above account and calls its port', () => {
    const phone = vi.fn();
    const rail = launchRail(state, portsOf({ phone }));
    const button = rail.querySelector<HTMLButtonElement>('[data-testid=rail-phone]');
    const account = rail.querySelector<HTMLButtonElement>('[data-testid=rail-account]');

    expect(button).not.toBeNull();
    expect(button?.title).toBe('Feega on your iPhone');
    expect(button?.nextElementSibling).toBe(account);

    button?.click();
    expect(phone).toHaveBeenCalledTimes(1);
  });
});
