import { importIds, outlineOf, type Outline } from './figma-outline';
import type { FigmaPort } from './port';

const NODES_PER_READ = 50;

type Json = Record<string, unknown>;

export type Read = { outline: Outline; nodes: Record<string, Json | null> };

function chunked(ids: string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / NODES_PER_READ) }, (_, at) => ids.slice(at * NODES_PER_READ, (at + 1) * NODES_PER_READ));
}

export async function readImportNodes(port: FigmaPort, orgId: string, fileKey: string, picks?: string[]): Promise<Read> {
  const outline = outlineOf(await port.outline(orgId, fileKey));
  const nodes: Read['nodes'] = {};
  for (const group of chunked(importIds(outline, picks))) {
    const answer = await port.nodes(orgId, fileKey, group);
    const body = (typeof answer === 'string' ? JSON.parse(answer) : answer) as { nodes?: Read['nodes'] };
    Object.assign(nodes, body.nodes);
  }

  return { outline, nodes };
}
