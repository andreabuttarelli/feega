const { app, BrowserWindow, session } = require('electron');
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { join } = require('node:path');

const READY = /editor ready on (\S+)/;
const LOOPBACK = { urls: ['http://127.0.0.1:*/*'] };
const { PROTO_CLI, PROTO_PROJECT, PROTO_DATA } = process.env;

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

app.whenReady().then(async () => {
  session.defaultSession.webRequest.onHeadersReceived(LOOPBACK, (details, done) => done({ responseHeaders: { ...details.responseHeaders, 'Origin-Agent-Cluster': ['?1'] } }));
  const window = new BrowserWindow({ width: 1440, height: 900, title: 'Feega Electron Minimum', webPreferences: { sandbox: true, backgroundThrottling: false } });
  const host = spawn(process.execPath, [PROTO_CLI, PROTO_PROJECT, '--no-open', '--port', String(await freePort())], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', FEEGA_STOP_ON_STDIN_END: '1', FORCE_COLOR: '0', XDG_CACHE_HOME: join(PROTO_DATA, 'editor-data') },
    stdio: ['pipe', 'pipe', 'inherit']
  });
  host.stdout.on('data', (chunk) => {
    const url = READY.exec(String(chunk))?.[1];
    if (url) {
      window.loadURL(url);
    }
  });
  app.on('before-quit', () => host.stdin.end());
});

app.on('window-all-closed', () => app.quit());
