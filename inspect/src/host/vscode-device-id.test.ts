import { describe, expect, it, vi } from 'vitest';
import { nodeDeviceId } from './device-id';

vi.mock('vscode', () => ({
  env: { machineId: 'vscode-own-machine-id', appName: 'Visual Studio Code', uriScheme: 'vscode', appHost: 'desktop', uiKind: 1, isTelemetryEnabled: true },
  UIKind: { Desktop: 1, Web: 2 },
  ViewColumn: { One: 1, Beside: -2 },
  ConfigurationTarget: { Global: 1 },
  commands: {},
  Uri: {},
  ExtensionMode: { Test: 3 },
  workspace: { getConfiguration: () => ({ get: (_key: string, fallback: unknown) => fallback }) }
}));

const { vsCodeUsage } = await import('./vscode-platform');

const context = () => ({
  globalState: { get: () => undefined, update: async () => undefined },
  extension: { packageJSON: { version: '1.2.3' } },
  extensionMode: 1
});

describe('extension device id', () => {
  it('equals the CLI device id on the same machine', () => {
    const { deviceId } = vsCodeUsage(context() as never).identity();

    expect(deviceId).toBe(nodeDeviceId());
  });
});
