import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const [project, port = '5391'] = process.argv.slice(2);
const LOAD_WAIT_MS = 12000;
const LOOP_ERROR = 'effect_update_depth_exceeded';

if (!project) {
  console.error('usage: node inspect/check-effect-loops.mjs <project dir> [port]');
  process.exit(2);
}

const server = spawn('node', ['npx/dist/cli.cjs', project, '--layout=chat', '--no-open', '--port', port], {
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_NO_UPDATE: '1' },
  stdio: 'ignore'
});

const browser = await chromium.launch();
const page = await browser.newPage();
let loops = 0;
page.on('pageerror', (error) => {
  error.message.includes(LOOP_ERROR) && (loops += 1);
});

await new Promise((done) => setTimeout(done, 6000));
await page.goto(`http://localhost:${port}/`);
await page.waitForTimeout(LOAD_WAIT_MS);
await browser.close();
server.kill();

console.log(`effect loops at load: ${loops}`);
process.exit(loops === 0 ? 0 : 1);
