const TOOL_PATH = /^\/tools\/execute\/([A-Z_]+)$/;
const BASE_PATH = '/api/v3.1';

type World = {
  files: Record<string, unknown>;
  images?: Record<string, string> | 'unreadable';
  variables?: 'enterprise-only';
  connected?: boolean;
};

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
    if (tool === 'FIGMA_GET_FILE_JSON') {
      const file = world.files[String(args.file_key)];

      return file ? answer({ successful: true, data: file }) : failed('404 not found');
    }
    if (tool === 'FIGMA_GET_IMAGE_FILLS') {
      return world.images === 'unreadable' ? failed('image links are unavailable') : answer({ successful: true, data: { meta: { images: world.images ?? {} } } });
    }
    if (tool === 'FIGMA_GET_LOCAL_VARIABLES') {
      return world.variables === 'enterprise-only' ? failed('403 Forbidden: Enterprise only') : answer({ successful: true, data: VARIABLES });
    }

    return failed(`${tool} is not served by the fake`);
  }

  const fetcher: typeof fetch = async (input, init) => {
    const { pathname } = new URL(String(input));
    const path = pathname.replace(BASE_PATH, '');
    if (path === '/connected_accounts') {
      return answer({ items: world.connected === false ? [] : [{ id: 'acc-1', alias: 'Ada' }] });
    }
    const tool = TOOL_PATH.exec(path)?.[1];
    if (tool) {
      return run(tool, (JSON.parse(String(init?.body)) as { arguments: Record<string, unknown> }).arguments);
    }

    return new Response('{}', { status: 404 });
  };

  return { fetcher, calls };
}
