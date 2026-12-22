import { describe, expect, it } from 'vitest';
import { LOOPBACK_URLS, withAgentCluster } from './agent-cluster';

describe('withAgentCluster', () => {
  it('asks for an origin keyed agent cluster and keeps the other headers', () => {
    expect(withAgentCluster({ 'Content-Type': ['text/html'] })).toEqual({ 'Content-Type': ['text/html'], 'Origin-Agent-Cluster': ['?1'] });
  });

  it('replaces a value the page already sent in any letter case', () => {
    expect(withAgentCluster({ 'origin-agent-cluster': ['?0'] })).toEqual({ 'Origin-Agent-Cluster': ['?1'] });
  });

  it('only covers loopback pages', () => {
    expect(LOOPBACK_URLS).toEqual(['http://127.0.0.1:*/*']);
  });
});
