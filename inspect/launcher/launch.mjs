import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { feegaSource, feegaRouterBase } from './vite.js';
import { dieWithParent } from './die-with-parent.mjs';
import { dropProjectPlugin, freshBridge } from './own-plugin.mjs';
import { rendererConfigOf } from './renderer-config.mjs';

dieWithParent();

const [port, host] = process.argv.slice(2);
const FEEGA_SERVER_HEADERS = { 'x-feega-server': 'launcher' };
const BASE = process.env.FEEGA_VITE_BASE;

const CONFIG_FAILED = 1;

const failed = (error) => {
  console.error(error);
  process.exit(CONFIG_FAILED);
};

const renderer = await rendererConfigOf(process.cwd(), () => import('electron-vite')).catch(failed);

const source = feegaSource(renderer ? { root: process.cwd() } : {});
const ownPlugins = [source, dropProjectPlugin(source), freshBridge(fileURLToPath(new URL('.', import.meta.url))), ...(BASE ? [feegaRouterBase({ base: BASE, root: process.cwd() })] : [])];
const serverOptions = { headers: FEEGA_SERVER_HEADERS, port: Number(port), host, strictPort: true };

const server = await createServer({ ...renderer, ...(BASE ? { base: BASE } : {}), plugins: [...(renderer?.plugins ?? []), ...ownPlugins], server: { ...renderer?.server, ...serverOptions } }).catch(failed);

await server.listen();
server.printUrls();
