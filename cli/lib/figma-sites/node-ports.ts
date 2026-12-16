import { spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import type { Builder, Files, Served, Sink } from './ports';

const NPM_INSTALL = ['install', '--no-audit', '--no-fund', '--no-progress'];
const NPM_BUILD = ['run', 'build'];
const TAIL_LINES = 3;
const LOCALHOST = '127.0.0.1';
const NO_TRACKING = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', ASTRO_TELEMETRY_DISABLED: '1', ELECTRON_RUN_AS_NODE: '1' };

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};
const FALLBACK_TYPE = 'application/octet-stream';

export const fileSink: Sink = {
  occupied: async (dir) => (await readdir(dir).catch(() => [])).length > 0,
  write: async (dir, files: Files) => {
    for (const [name, content] of Object.entries(files)) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await writeFile(join(dir, name), content);
    }
  }
};

export function runCommand(command: string, args: string[], cwd: string, onLine: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...NO_TRACKING } });
    const tail: string[] = [];
    const take = (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split('\n').map((text) => text.trim()).filter(Boolean)) {
        tail.push(line);
        onLine(line);
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} failed: ${tail.slice(-TAIL_LINES).join(' | ')}`))));
  });
}

export const npmBuilder: Builder = {
  install: (dir, onLine) => runCommand('npm', NPM_INSTALL, dir, onLine),
  build: (dir, onLine) => runCommand('npm', NPM_BUILD, dir, onLine)
};

function fileFor(root: string, urlPath: string): string | null {
  const wanted = normalize(join(root, urlPath === '/' ? 'index.html' : urlPath));
  if (!wanted.startsWith(root + sep) && wanted !== root) {
    return null;
  }

  const candidates = [wanted, `${wanted.replace(/\/$/, '')}.html`, join(wanted, 'index.html')];

  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? null;
}

export function serveFolder(root: string): Promise<Served> {
  const server = createServer((request, response) => {
    const file = fileFor(root, decodeURIComponent((request.url ?? '/').split('?')[0]));
    if (!file) {
      response.writeHead(404).end('not found');
      return;
    }

    response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? FALLBACK_TYPE });
    createReadStream(file).pipe(response);
  });

  return new Promise((resolve) => {
    server.listen(0, LOCALHOST, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ baseUrl: `http://${LOCALHOST}:${port}`, close: () => new Promise((done) => (server.close(() => done()), server.closeAllConnections())) });
    });
  });
}
