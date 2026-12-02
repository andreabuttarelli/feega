import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isProcessWorker, patchedName, withFilledReaddir, withRenamedWorker } from './vivari-wasi-patch.mjs';

const ASSETS = join(process.cwd(), 'node_modules/@vivari/core/dist/assets');
const WORKER = readdirSync(ASSETS).find(isProcessWorker) as string;
const WORKER_SOURCE = readFileSync(join(ASSETS, WORKER), 'utf8');

const FUNCTION_START = 'function fd_readdir(fd, bufPtr, bufLen, cookie, resultPtr) {';
const FUNCTION_END = 'const ok = () => ESUCCESS;';
const ENTRY_HEADER_BYTES = 24;
const RUST_STD_FIRST_BUFFER = 128;
const MEMORY_BYTES = 1 << 16;

function readdirOf(source: string, names: string[]) {
  const body = source.slice(source.indexOf(FUNCTION_START), source.indexOf(FUNCTION_END));
  const memory = new Uint8Array(MEMORY_BYTES);
  const dataView = new DataView(memory.buffer);
  const host = {
    readdirSync: () => names,
    lstatSync: () => ({})
  };
  const make = new Function('getFd', 'fs', 'view', 'bytes', 'encoder', 'filetypeOf', 'normalize', 'FILETYPE_UNKNOWN', 'ESUCCESS', 'EBADF', 'errnoFor', `${body}; return fd_readdir;`);
  const fdReaddir = make(() => ({ type: 'dir', hostPath: '/app' }), host, () => dataView, () => memory, new TextEncoder(), () => 4, (path: string) => path, 0, 0, 8, () => 1);

  const found: string[] = [];
  let cookie = 0;
  let bufLen = RUST_STD_FIRST_BUFFER;
  const resultPtr = MEMORY_BYTES - 8;
  for (let calls = 0; calls < 1000; calls++) {
    fdReaddir(3, 0, bufLen, cookie, resultPtr);
    const used = dataView.getUint32(resultPtr, true);
    let offset = 0;
    let parsed = 0;
    while (offset + ENTRY_HEADER_BYTES <= used) {
      const nameLength = dataView.getUint32(offset + 16, true);
      if (offset + ENTRY_HEADER_BYTES + nameLength > used) {
        break;
      }
      found.push(new TextDecoder().decode(memory.subarray(offset + ENTRY_HEADER_BYTES, offset + ENTRY_HEADER_BYTES + nameLength)));
      cookie = Number(dataView.getBigUint64(offset, true));
      offset += ENTRY_HEADER_BYTES + nameLength;
      parsed++;
    }

    if (used < bufLen) {
      return found;
    }
    if (parsed === 0) {
      bufLen *= 2;
    }
  }

  return found;
}

describe('Vivari WASI readdir, as Rust std reads it', () => {
  const names = Array.from({ length: 40 }, (_, i) => `entry-number-${i}.svelte`);

  it('the unpatched worker drops every entry after the first buffer', () => {
    expect(readdirOf(WORKER_SOURCE, names).length).toBeLessThan(names.length);
  });

  it('the patched worker returns every entry once', () => {
    expect(readdirOf(withFilledReaddir(WORKER_SOURCE), names)).toEqual(names);
  });

  it('refuses a worker whose readdir it does not recognise', () => {
    expect(() => withFilledReaddir('function other() {}')).toThrow(/Vivari changed/);
  });
});

describe('patched worker name', () => {
  it('changes, so a cached copy of the old worker is not reused', () => {
    expect(patchedName('process-worker-B7tcq_9m.js')).toBe('process-worker-B7tcq_9m-readdir.js');
  });

  it('is what every asset that loads the worker points to', () => {
    const loader = `import { n } from "./${WORKER}";\nconst url = "/assets/${WORKER}";`;
    expect(withRenamedWorker(loader, WORKER)).toBe(`import { n } from "./${patchedName(WORKER)}";\nconst url = "/assets/${patchedName(WORKER)}";`);
  });

  it('is recognised as a process worker only before patching', () => {
    expect(isProcessWorker(WORKER)).toBe(true);
    expect(isProcessWorker('kernel-worker-smbcLvrx.js')).toBe(false);
  });
});
