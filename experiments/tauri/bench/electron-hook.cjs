const { app } = require('electron');
const { appendFileSync, readFileSync } = require('node:fs');

const { PROTO_LOG, PROTO_PROBE, PROTO_USER } = process.env;
const PREFIX = 'probe:';
const say = (event, detail = '') => appendFileSync(PROTO_LOG, `${Date.now()} ${event} ${detail}\n`);

app.setAsDefaultProtocolClient = () => false;
app.setPath('userData', PROTO_USER);
say('main');
app.whenReady().then(() => say('profile', app.getPath('userData')));

const probe = PROTO_PROBE ? readFileSync(PROTO_PROBE, 'utf8') : '';
app.on('web-contents-created', (_event, contents) => {
  contents.on('dom-ready', () => probe && contents.executeJavaScript(probe).catch(() => undefined));
  contents.on('page-title-updated', (_updated, title) => title.startsWith(PREFIX) && say('probe', title.slice(PREFIX.length)));
});
