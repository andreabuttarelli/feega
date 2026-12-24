const TOOL_PATH = /^\/tools\/execute\/([A-Z_]+)$/;
const BASE_PATH = '/api/v3.1';

type World = {
  files: Record<string, unknown>;
  images?: Record<string, string> | 'unreadable';
  variables?: 'enterprise-only';
  connected?: boolean;
  connectedOrgs?: string[];
  projects?: Record<string, { files: { key: string; name: string; thumbnail_url?: string; last_modified?: string }[] }>;
  frames?: Record<string, string>;
  limited?: { tool: string; after: number };
};

type Node = { id: string; children?: Node[] } & Record<string, unknown>;

function pruned(node: Node, depth: number): Node {
  return depth <= 0 ? { ...node, children: undefined } : { ...node, children: node.children?.map((child) => pruned(child, depth - 1)) };
}

function found(node: Node, id: string): Node | null {
  return node.id === id ? node : ((node.children ?? []).map((child) => found(child, id)).find(Boolean) ?? null);
}

export type FakeCall = { tool: string; arguments: Record<string, unknown> };

const VARIABLES = {
  meta: {
    variableCollections: { c1: { name: 'Theme', defaultModeId: 'm1', modes: [{ modeId: 'm1', name: 'Light' }] } },
    variables: { v1: { id: 'v1', name: 'color/surface', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { m1: { r: 1, g: 1, b: 1, a: 1 } } } }
  }
};

const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

const failed = (error: string) => answer({ successful: false, error });

export function fakeComposio(world: World) {
  const calls: FakeCall[] = [];

  function run(tool: string, args: Record<string, unknown>): Response {
    calls.push({ tool, arguments: args });
    if (world.limited?.tool === tool) {
      return failed(`429 rate limit exceeded, retry-after: ${world.limited.after}`);
    }
    if (tool === 'FIGMA_GET_FILE_JSON') {
      const file = world.files[String(args.file_key)] as { document: Node } | undefined;
      const depth = typeof args.depth === 'number' ? args.depth : null;

      return file ? answer({ successful: true, data: depth === null ? file : { ...file, document: pruned(file.document, depth) } }) : failed('404 not found');
    }
    if (tool === 'FIGMA_GET_FILE_NODES') {
      const file = world.files[String(args.file_key)] as ({ document: Node } & Record<string, unknown>) | undefined;
      if (!file) {
        return failed('404 not found');
      }
      const maps = { components: file.components ?? {}, componentSets: file.componentSets ?? {}, styles: file.styles ?? {} };
      const nodes = Object.fromEntries(String(args.ids).split(',').map((id) => [id, found(file.document, id) ? { document: found(file.document, id), ...maps } : null]));

      return answer({ successful: true, data: { nodes } });
    }
    if (tool === 'FIGMA_GET_IMAGE_FILLS') {
      return world.images === 'unreadable' ? failed('image links are unavailable') : answer({ successful: true, data: { meta: { images: world.images ?? {} } } });
    }
    if (tool === 'FIGMA_GET_LOCAL_VARIABLES') {
      return world.variables === 'enterprise-only' ? failed('403 Forbidden: Enterprise only') : answer({ successful: true, data: VARIABLES });
    }

    if (tool === 'FIGMA_GET_PROJECT_FILES') {
      const project = world.projects?.[String(args.project_id)];

      return project ? answer({ successful: true, data: project }) : failed('404 not found');
    }
    if (tool === 'FIGMA_RENDER_IMAGES_OF_FILE_NODES') {
      return answer({ successful: true, data: { images: Object.fromEntries(String(args.ids).split(',').map((id) => [id, world.frames?.[id] ?? null])) } });
    }

    return failed(`${tool} is not served by the fake`);
  }

  const fetcher: typeof fetch = async (input, init) => {
    const { pathname } = new URL(String(input));
    const path = pathname.replace(BASE_PATH, '');
    if (path === '/connected_accounts') {
      const asked = new URL(String(input)).searchParams.get('user_ids') ?? '';
      const allowed = world.connected !== false && (world.connectedOrgs === undefined || world.connectedOrgs.includes(asked));

      return answer({ items: allowed ? [{ id: 'acc-1', alias: 'Ada' }] : [] });
    }
    const tool = TOOL_PATH.exec(path)?.[1];
    if (tool) {
      return run(tool, (JSON.parse(String(init?.body)) as { arguments: Record<string, unknown> }).arguments);
    }

    return new Response('{}', { status: 404 });
  };

  return { fetcher, calls };
}
