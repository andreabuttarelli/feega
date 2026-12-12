import { describe, expect, it } from 'vitest';
import { portedDev } from './variant-next';

describe('dev command of a variant server', () => {
  it('moves the port flag the run plan put on the command', () => {
    expect(portedDev(['npm', 'run', 'dev', '--', '-H', '127.0.0.1', '-p', '3000'], 4100)).toEqual(['npm', 'run', 'dev', '--', '-H', '127.0.0.1', '-p', '4100']);
  });

  it('adds the port after the script separator when the plan left it to the script', () => {
    expect(portedDev(['npm', 'run', 'dev'], 4100)).toEqual(['npm', 'run', 'dev', '--', '-p', '4100']);
  });

  it('adds the port flag straight to a bare next command', () => {
    expect(portedDev(['npx', 'next', 'dev'], 4100)).toEqual(['npx', 'next', 'dev', '-p', '4100']);
  });
});
