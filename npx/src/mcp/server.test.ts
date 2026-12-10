import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { toolServer } from './server';

async function connectAs(clientName: string) {
  const sessions: (string | undefined)[] = [];
  const server = toolServer('0.0.0', {}, () => undefined, (name) => sessions.push(name));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), new Client({ name: clientName, version: '1.2.3' }).connect(clientSide)]);

  return sessions;
}

describe('toolServer sessions', () => {
  it('reports the client name once the client initialised', async () => {
    expect(await connectAs('claude-code')).toEqual(['claude-code']);
  });
});
