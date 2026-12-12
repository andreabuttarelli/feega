import { describe, expect, it } from 'vitest';
import { AcpId } from '../host/ai/acp-agents';
import { markOf } from './ai-view';

describe('provider logos', () => {
  it.each(Object.values(AcpId))('has a logo for %s', (id) => {
    expect(markOf(id, id).logo).not.toBeNull();
  });
});
