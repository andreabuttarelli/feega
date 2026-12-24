import { readImportNodes, type Read } from './figma-read';
import { FigmaPortError, type FigmaPort } from './port';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_GATEWAY = 502;

export type ImportedComponents = { file: unknown; variables: Record<string, string>; images: Record<string, string>; imagesUnreadable?: boolean };

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function parsed(data: unknown): unknown {
  if (typeof data !== 'string') {
    return data;
  }
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function stringsOf(value: unknown, pick: (entry: Json) => unknown): Record<string, string> {
  if (!isObject(value)) {
    return {};
  }

  return Object.fromEntries(Object.entries(value).flatMap(([key, entry]) => (isObject(entry) && typeof pick(entry) === 'string' ? [[key, pick(entry) as string]] : [])));
}

const metaOf = (data: unknown): Json => {
  const root = parsed(data);

  return isObject(root) && isObject(root.meta) ? root.meta : {};
};

const variableNamesOf = (data: unknown) => stringsOf(metaOf(data).variables, (variable) => variable.name);

function imageUrlsOf(data: unknown): Record<string, string> {
  const images = metaOf(data).images ?? (isObject(parsed(data)) ? (parsed(data) as Json).images : undefined);

  return isObject(images) ? Object.fromEntries(Object.entries(images).filter(([, url]) => typeof url === 'string') as [string, string][]) : {};
}

const hasDocument = (file: unknown) => isObject(file) && isObject(file.document);

async function optionally<T>(read: () => Promise<T>, absent: T, failures: Set<number>): Promise<{ value: T; failed: boolean }> {
  try {
    return { value: await read(), failed: false };
  } catch (error) {
    if (error instanceof FigmaPortError && failures.has(error.status)) {
      return { value: absent, failed: true };
    }
    throw error;
  }
}

const VARIABLE_FAILURES = new Set([HTTP_BAD_REQUEST, HTTP_FORBIDDEN]);

const IMAGE_FAILURES = new Set([HTTP_BAD_REQUEST, HTTP_FORBIDDEN, HTTP_NOT_FOUND, HTTP_BAD_GATEWAY]);

type Layer = { fills?: { type?: string }[]; children?: Layer[] };

const hasImage = (layer: Layer): boolean => (layer.fills ?? []).some((paint) => paint.type === 'IMAGE') || (layer.children ?? []).some(hasImage);

function documentOf(read: Read, name: string): Json {
  const pages = read.outline.pages.map((page) => ({ id: page.id, name: page.name, type: 'CANVAS', children: page.children.flatMap((id) => (read.nodes[id]?.document ? [read.nodes[id]!.document] : [])) }));

  return { name, document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: pages }, ...read.outline.maps };
}

export async function importComponents(port: FigmaPort, orgId: string, fileKey: string, picks?: string[]): Promise<ImportedComponents> {
  const read = await readImportNodes(port, orgId, fileKey, picks);
  const file = documentOf(read, fileKey);
  if (!hasDocument(file)) {
    throw new FigmaPortError('Figma answered without a document', HTTP_BAD_GATEWAY);
  }
  const variables = await optionally(async () => variableNamesOf(await port.localVariables(orgId, fileKey)), {}, VARIABLE_FAILURES);
  const needsImages = hasImage(file.document as Layer);
  const images = needsImages ? await optionally(async () => imageUrlsOf(await port.imageUrls(orgId, fileKey)), {}, IMAGE_FAILURES) : { value: {}, failed: false };

  return { file, variables: variables.value, images: images.value, ...(images.failed && { imagesUnreadable: true }) };
}
