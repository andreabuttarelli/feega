type Json = Record<string, unknown>;

export type OutlinePage = { id: string; name: string; children: string[] };

export type Outline = { pages: OutlinePage[]; maps: { components: Json; componentSets: Json; styles: Json } };

const READABLE_KINDS = new Set(['COMPONENT', 'COMPONENT_SET', 'SECTION']);
const MIN_SCREEN_WIDTH = 320;
const MIN_SCREEN_HEIGHT = 480;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

const listOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);

const mapOf = (value: unknown): Json => (isObject(value) ? value : {});

function parsed(data: unknown): Json {
  if (typeof data !== 'string') {
    return isObject(data) ? data : {};
  }
  try {
    return mapOf(JSON.parse(data));
  } catch {
    return {};
  }
}

function worthReading(node: Json): boolean {
  if (READABLE_KINDS.has(String(node.type))) {
    return true;
  }
  const box = mapOf(node.absoluteBoundingBox);

  return node.type === 'FRAME' && Number(box.width) >= MIN_SCREEN_WIDTH && Number(box.height) >= MIN_SCREEN_HEIGHT;
}

export function outlineOf(data: unknown): Outline {
  const file = parsed(data);
  const pages = listOf(mapOf(file.document).children).map((page) => ({ id: String(page.id), name: String(page.name ?? ''), children: listOf(page.children).filter(worthReading).map((node) => String(node.id)) }));

  return { pages, maps: { components: mapOf(file.components), componentSets: mapOf(file.componentSets), styles: mapOf(file.styles) } };
}

export function importIds(outline: Outline, picks?: string[]): string[] {
  const chosen = picks ?? outline.pages.flatMap((page) => page.children);

  return [...new Set([...Object.keys(outline.maps.styles), ...chosen])];
}
