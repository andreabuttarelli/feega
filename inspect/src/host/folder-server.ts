import { createServer } from 'node:http';
import { Framework, Manager, NodeLine, type RunPlan } from '@feega/dev-run/run-plan';
import { devProxy } from './dev-proxy';
import type { Running } from './dev-server';
import { Launch } from './launch';

const HOST = '127.0.0.1';
const NOT_FOUND = 404;

export async function folderServer(root: string, bridgeDir: string): Promise<Running> {
  const empty = createServer((_request, reply) => void reply.writeHead(NOT_FOUND).end());
  await new Promise<void>((done, failed) => empty.once('error', failed).listen(0, HOST, done));
  const { port } = empty.address() as { port: number };
  const upstream = `http://${HOST}:${port}/`;
  const proxy = await devProxy(upstream, bridgeDir, undefined, { folder: root });
  const plan: RunPlan = { ok: true, framework: Framework.Generic, manager: Manager.Npm, why: '', notice: null, appDir: '', installDir: '', install: [], exec: [], dev: [], env: {}, node: NodeLine.Node24, port, defaultPort: port };

  return { url: proxy.url, upstream, jar: proxy.jar, onLogin: proxy.onLogin, plan, launch: Launch.Script, attached: false, pid: null, command: '', stop: () => (proxy.close(), empty.closeAllConnections(), empty.close()), exited: () => undefined };
}
