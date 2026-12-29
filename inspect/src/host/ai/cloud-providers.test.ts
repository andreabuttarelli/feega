import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { machineEnv } from '../agents';
import { AcpId, acpAgents } from './acp-agents';

const offered = () => acpAgents({ ...machineEnv(), exists: () => true, feega: true }).filter((agent) => agent.installed).map((agent) => agent.id);

describe('the providers a Cloud machine runs', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is Feega alone, whatever is signed in or keyed there', () => {
    vi.stubEnv(HOST_ENV, CLOUD_SANDBOX_HOST);
    vi.stubEnv('ANTHROPIC_API_KEY', 'x');

    expect(offered()).toEqual([AcpId.Feega]);
  });

  it('is unchanged on a computer', () => {
    expect(offered().length).toBeGreaterThan(1);
  });
});
