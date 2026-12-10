import { createServer, loadConfigFromFile } from 'vite';
import { feegaSource, feegaRouterBase } from './vite.js';
import { dieWithParent } from './die-with-parent.mjs';

dieWithParent();

const [port, host] = process.argv.slice(2);
const FEEGA_SERVER_HEADERS = { 'x-feega-server': 'launcher' };
const BASE = process.env.FEEGA_VITE_BASE;
const SERVE = { command: 'serve', mode: 'development' };

const CONFIG_FAILED = 1;

const loaded = await loadConfigFromFile(SERVE, undefined, process.cwd()).catch((error) => {
  console.error(error);
  process.exit(CONFIG_FAILED);
});

const server = await createServer({
  configFile: loaded?.path ?? false,
  ...(BASE ? { base: BASE } : {}),
  plugins: [feegaSource(), ...(BASE ? [feegaRouterBase({ base: BASE, root: process.cwd() })] : [])],
  server: { headers: FEEGA_SERVER_HEADERS, port: Number(port), host, strictPort: true }
});

await server.listen();
server.printUrls();
