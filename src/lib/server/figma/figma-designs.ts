import { outlineOf } from './figma-outline';
import type { FigmaPort } from './port';

type Json = Record<string, unknown>;

export type DesignFile = { key: string; name: string; thumbnail: string | null; modified: string | null };

export type DesignFrame = { id: string; name: string };

export type DesignPage = { id: string; name: string; frames: DesignFrame[] };

export type DesignDetail = { key: string; name: string; version: string | null; pages: DesignPage[]; components: DesignFrame[] };

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

const asJson = (data: unknown): Json => {
  if (typeof data === 'string') {
    try {
      return asJson(JSON.parse(data));
    } catch {
      return {};
    }
  }

  return isObject(data) ? data : {};
};

const listOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);

export async function projectFiles(port: FigmaPort, orgId: string, projectId: string): Promise<DesignFile[]> {
  const body = asJson(await port.projectFiles(orgId, projectId));

  return listOf(body.files).map((file) => ({ key: String(file.key), name: String(file.name ?? ''), thumbnail: typeof file.thumbnail_url === 'string' ? file.thumbnail_url : null, modified: typeof file.last_modified === 'string' ? file.last_modified : null }));
}

export async function fileDetail(port: FigmaPort, orgId: string, fileKey: string): Promise<DesignDetail> {
  const raw = await port.outline(orgId, fileKey);
  const file = asJson(raw);
  const names = new Map<string, string>();
  listOf(asJson(file.document).children).forEach((page) => listOf(page.children).forEach((node) => names.set(String(node.id), String(node.name ?? ''))));
  const outline = outlineOf(raw);
  const components = Object.entries(asJson(file.components)).map(([id, one]) => ({ id, name: String(asJson(one).name ?? '') }));

  return {
    key: fileKey,
    name: String(file.name ?? ''),
    version: typeof file.version === 'string' ? file.version : null,
    pages: outline.pages.map((page) => ({ id: page.id, name: page.name, frames: page.children.map((id) => ({ id, name: names.get(id) ?? '' })) })),
    components
  };
}

export async function framePictures(port: FigmaPort, orgId: string, fileKey: string, ids: string[]): Promise<Record<string, string | null>> {
  const images = asJson(asJson(await port.framePictures(orgId, fileKey, ids)).images);

  return Object.fromEntries(ids.map((id) => [id, typeof images[id] === 'string' ? (images[id] as string) : null]));
}
