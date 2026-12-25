const { app, webContents } = require('electron');
const { appendFileSync, existsSync, readFileSync } = require('node:fs');

const { PROTO_SCENE, PROTO_LOG, PROTO_PROBE, PROTO_USER } = process.env;
const SCENE_POLL_MS = 200;
const EDITOR = /^http:\/\/127\.0\.0\.1/;
const PREFIX = 'probe:';
const say = (event, detail = '') => appendFileSync(PROTO_LOG, `${Date.now()} ${event} ${detail}\n`);

app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,MacWebContentsOcclusion');
app.setAsDefaultProtocolClient = () => false;
app.setPath('userData', PROTO_USER);
say('main');
app.whenReady().then(() => say('profile', app.getPath('userData')));

const probe = PROTO_PROBE ? readFileSync(PROTO_PROBE, 'utf8') : '';
app.on('web-contents-created', (_event, contents) => {
  contents.on('dom-ready', () => probe && contents.executeJavaScript(probe).catch(() => undefined));
  contents.on('page-title-updated', (_updated, title) => {
    if (!title.startsWith(PREFIX)) {
      return;
    }
    say('probe', title.slice(PREFIX.length));
    title.includes('"frames"') && say('pids', JSON.stringify(contents.mainFrame.framesInSubtree.map((frame) => [frame.osProcessId, frame.url.slice(0, 60)])));
  });
});

let seen = '';
setInterval(() => {
  const scene = PROTO_SCENE && existsSync(PROTO_SCENE) ? readFileSync(PROTO_SCENE, 'utf8') : '';
  if (scene === seen) {
    return;
  }
  seen = scene;
  for (const contents of webContents.getAllWebContents().filter((one) => EDITOR.test(one.getURL()))) {
    contents.executeJavaScript(scene).catch(() => undefined);
  }
}, SCENE_POLL_MS);
