import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Point = { x: number; y: number };
export type Wheel = { dx: number; dy: number; zoom: boolean };
type Launch = { desktop: string; project: string; port: number; window: { x: number; y: number; width: number; height: number }; runsDir: string };

const EVENT_MS = 1000 / 120;
const READY_TRIES = 600;
const TRY_MS = 200;
const QUIT_MS = 4000;

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function inspector(port: number): Promise<WebSocket> {
  for (let i = 0; i < READY_TRIES; i++) {
    try {
      const [target] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { webSocketDebuggerUrl: string }[];
      const socket = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));

      return socket;
    } catch {
      await sleep(TRY_MS);
    }
  }
  throw new Error('the app never answered its inspector');
}

function homeOf(work: string, project: string) {
  mkdirSync(join(work, 'user'), { recursive: true });
  writeFileSync(join(work, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
  mkdirSync(join(work, 'home/.config/feega'), { recursive: true });
  writeFileSync(join(work, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
}

export async function openApp({ desktop, project, port, window, runsDir }: Launch) {
  const work = mkdtempSync(join(tmpdir(), 'c120-'));
  homeOf(work, project);
  const binary = createRequire(import.meta.url)('electron') as unknown as string;
  const args = [`--inspect=${port}`, desktop, `--user-data-dir=${join(work, 'user')}`, '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', project];
  const child = spawn(binary, args, { env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: runsDir, FEEGA_HOME: join(work, 'home') }, stdio: 'ignore' });
  const socket = await inspector(port);
  const waiting = new Map<number, (message: any) => void>();
  let asked = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };

  const evaluate = (expression: string) =>
    new Promise<any>((resolve, reject) => {
      const id = ++asked;
      waiting.set(id, ({ result, error }) => {
        const failure = error?.message ?? result?.exceptionDetails?.exception?.description;
        failure ? reject(new Error(failure)) : resolve(result.result.value);
      });
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
    });

  const inMain = <A, R>(work: (electron: any, input: A) => R, input: A): Promise<Awaited<R>> => evaluate(`(${work})(process.getBuiltinModule('module').createRequire('/x/y.js')('electron'), ${JSON.stringify(input)})`);
  const EDITOR = `electron.webContents.getAllWebContents().find((one) => one.getURL().startsWith('http://127.0.0.1'))`;
  const inEditor = <A, R>(work: (input: A) => R, input: A): Promise<Awaited<R>> => evaluate(`(() => { const electron = process.getBuiltinModule('module').createRequire('/x/y.js')('electron'); const editor = ${EDITOR}; return editor ? editor.executeJavaScript(${JSON.stringify(`(${work})(${JSON.stringify(input)})`)}) : null; })()`);

  async function until<A>(what: string, check: (input: A) => unknown, input: A) {
    for (let i = 0; i < READY_TRIES; i++) {
      if (await inEditor(check, input).catch(() => null)) {
        return;
      }
      await sleep(TRY_MS);
    }
    throw new Error(`never happened: ${what}`);
  }

  await until('the editor opened', () => document.querySelector('[data-testid=design-mode]') !== null, null);
  await inMain((electron, bounds) => electron.BrowserWindow.getAllWindows().forEach((one: any) => one.setBounds(bounds)), window);

  return {
    until,
    inEditor,

    async click(selector: string) {
      await until(`a click on ${selector}`, (wanted) => document.querySelector<HTMLElement>(wanted)?.click() === undefined && document.querySelector(wanted) !== null, selector);
    },

    play: (at: Point, moves: Wheel[]) =>
      inMain(
        async (electron, { at, moves, every }) => {
          const editor = electron.webContents.getAllWebContents().find((one: any) => one.getURL().startsWith('http://127.0.0.1'));
          const start = performance.now();
          for (let i = 0; i < moves.length; i++) {
            const wait = start + i * every - performance.now();
            wait > 0 && (await new Promise((done) => setTimeout(done, wait)));
            const { dx, dy, zoom } = moves[i];
            editor.sendInputEvent({ type: 'mouseWheel', x: at.x, y: at.y, deltaX: -dx, deltaY: -dy, hasPreciseScrollingDeltas: true, canScroll: true, modifiers: zoom ? ['control'] : [] });
          }
        },
        { at, moves, every: EVENT_MS }
      ),

    async trace(categories: string[], work: () => Promise<void>): Promise<Buffer> {
      const file = join(tmpdir(), `c120-${process.pid}.json`);
      await inMain((electron, included) => electron.contentTracing.startRecording({ included_categories: included, excluded_categories: ['*'] }), categories);
      await work();
      await sleep(100);
      await inMain((electron, path) => electron.contentTracing.stopRecording(path), file);
      const recorded = readFileSync(file);
      rmSync(file);

      return recorded;
    },

    slow: (rate: number) =>
      inMain(async (electron, rate) => {
        const { debugger: cdp } = electron.webContents.getAllWebContents().find((one: any) => one.getURL().startsWith('http://127.0.0.1'));
        cdp.isAttached() || cdp.attach('1.3');
        await cdp.sendCommand('Emulation.setCPUThrottlingRate', { rate });
        rate === 1 && cdp.detach();
      }, rate),

    async picture(file: string) {
      const png = await inMain((electron) => electron.webContents.getAllWebContents().find((one: any) => one.getURL().startsWith('http://127.0.0.1')).capturePage().then((image: any) => image.toPNG().toString('base64')), null);
      writeFileSync(file, Buffer.from(String(png), 'base64'));
    },

    async close() {
      const gone = new Promise((done) => child.once('exit', done));
      void inMain((electron) => electron.app.quit(), null).catch(() => undefined);
      await Promise.race([gone, sleep(QUIT_MS)]);
      child.exitCode === null && child.kill('SIGKILL');
      rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    }
  };
}

export type App = Awaited<ReturnType<typeof openApp>>;
