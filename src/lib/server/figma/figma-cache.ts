import { FigmaPortError, type FigmaPort } from './port';

const WINDOW_MS = 10 * 60 * 1000;
const REFUSALS = new Set([400, 403]);

type Clock = { now?: () => number };

type Outcome = { value: unknown } | { refusal: FigmaPortError };

type Entry = { at: number; outcome: Outcome };

export function cachedFigma(port: FigmaPort, { now = Date.now }: Clock = {}): FigmaPort {
  const entries = new Map<string, Entry>();

  async function remembered(key: string, read: () => Promise<unknown>): Promise<unknown> {
    const entry = entries.get(key);
    if (entry && now() - entry.at < WINDOW_MS) {
      if ('refusal' in entry.outcome) {
        throw entry.outcome.refusal;
      }

      return entry.outcome.value;
    }
    try {
      const value = await read();
      entries.set(key, { at: now(), outcome: { value } });

      return value;
    } catch (error) {
      if (error instanceof FigmaPortError && REFUSALS.has(error.status)) {
        entries.set(key, { at: now(), outcome: { refusal: error } });
      }
      throw error;
    }
  }

  return {
    ...port,
    disconnect: async (orgId) => {
      entries.clear();
      await port.disconnect(orgId);
    },
    outline: (orgId, fileKey) => remembered(`outline|${orgId}|${fileKey}`, () => port.outline(orgId, fileKey)),
    nodes: (orgId, fileKey, ids) => remembered(`nodes|${orgId}|${fileKey}|${ids.join(',')}`, () => port.nodes(orgId, fileKey, ids)),
    localVariables: (orgId, fileKey) => remembered(`variables|${orgId}|${fileKey}`, () => port.localVariables(orgId, fileKey)),
    imageUrls: (orgId, fileKey) => remembered(`images|${orgId}|${fileKey}`, () => port.imageUrls(orgId, fileKey)),
    projectFiles: (orgId, projectId) => remembered(`project|${orgId}|${projectId}`, () => port.projectFiles(orgId, projectId)),
    framePictures: (orgId, fileKey, ids) => remembered(`pictures|${orgId}|${fileKey}|${ids.join(',')}`, () => port.framePictures(orgId, fileKey, ids))
  };
}
