import { adapterInstall, opencodeInstall, hostEnv, hostScript, hostUpgradeScript, wakeProbe, Stage, APP_DIR } from '../../src/lib/server/cloud-sandbox/bootstrap';

const HOST_MARK = '/vercel/feegahost/.package';
const HOST_LOG = '/vercel/feega.log';
const STUB_PORT = 9911;
const APP_PORT = 3000;
const QUIET = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
const HOUR_MS = 3_600_000;
const STUB_SID = 'abcdefghij';

const EDITOR_LINE = 'feega: editor ready';

export const STUB_FILE = '/vercel/stub-relay.js';

export const ROOT_SETUP = 'mkdir -p /vercel && chown -R node:node /vercel && corepack enable';

export const tarballOf = (version: string): string => `/vercel/feega-host-${version}.tgz`;

export const installScript = (tarball: string): string =>
  [`export ${Object.entries(QUIET).map(([name, value]) => `${name}=${value}`).join(' ')}`, hostUpgradeScript(tarball), opencodeInstall(), adapterInstall()].join('\n');

export const hashScript = (tarball: string): string => `sha256sum ${tarball}`;

export const markScript = (tarball: string): string => `[ "$(cat ${HOST_MARK})" = "${tarball}" ]`;

export const STUB_RELAY = [
  "const http = require('http'), crypto = require('crypto');",
  "const server = http.createServer((request, response) => response.end('ok'));",
  "server.on('upgrade', (request, socket) => {",
  "  const accept = crypto.createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');",
  "  socket.write('HTTP/1.1 101 Switching Protocols\\r\\nUpgrade: websocket\\r\\nConnection: Upgrade\\r\\nSec-WebSocket-Accept: ' + accept + '\\r\\n\\r\\n');",
  "  socket.on('data', () => {});",
  "  socket.on('error', () => {});",
  '});',
  `server.listen(${STUB_PORT}, '127.0.0.1');`
].join('\n');

export const APP_SCRIPT = [
  `mkdir -p ${APP_DIR} && cd ${APP_DIR}`,
  `printf '{"name":"check","scripts":{"dev":"node server.js"}}' > package.json`,
  `printf 'require("http").createServer((q,r)=>r.end("ok")).listen(process.env.PORT||${APP_PORT})' > server.js`,
  'git init -q .',
  `nohup node ${STUB_FILE} > /vercel/stub-relay.log 2>&1 &`
].join('\n');

export const hostLaunch = (nowMs: number) => ({
  script: hostScript(),
  env: {
    ...hostEnv({ sid: STUB_SID, hostToken: 'x.y.z', url: `https://${STUB_SID}.relay.invalid/`, expiresAt: new Date(nowMs + HOUR_MS).toISOString(), project: 'check' }),
    FEEGA_RELAY_URL: `ws://127.0.0.1:${STUB_PORT}/host`,
    FEEGA_SHARE_P2P: '0',
    ...QUIET
  }
});

export const READY_PROBE = wakeProbe();

export const EDITOR_PROBE = `grep -q '${EDITOR_LINE}' ${HOST_LOG}`;

export const LOG_TAIL = `tail -n 20 ${HOST_LOG}`;

export const isReady = (output: string): boolean => [Stage.Ready, Stage.ReadyNoApp].includes(output.trim() as Stage);
