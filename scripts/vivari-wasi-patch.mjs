const WORKER_FILE = /^process-worker-[\w-]+\.js$/;
const PATCH_SUFFIX = '-readdir';
const BLOCK_START = 'if (offset + entrySize > bufLen) break;';
const BLOCK_END = 'offset += entrySize;';

const FILLING_BLOCK = `if (offset >= bufLen) break;
					let ft = FILETYPE_UNKNOWN;
					try {
						ft = filetypeOf(fs.lstatSync(normalize(rec.hostPath + "/" + names[idx])));
					} catch {}
					const entry = new Uint8Array(entrySize);
					const entryView = new DataView(entry.buffer);
					entryView.setBigUint64(0, BigInt(idx + 1), true);
					entryView.setUint32(16, nameBytes.length, true);
					entryView.setUint8(20, ft);
					entry.set(nameBytes, 24);
					const fitting = entry.subarray(0, Math.min(entrySize, bufLen - offset));
					mem.set(fitting, bufPtr + offset);
					offset += fitting.length;`;

const count = (text, part) => text.split(part).length - 1;

export const isProcessWorker = (name) => WORKER_FILE.test(name);

export const patchedName = (name) => name.replace(/\.js$/, `${PATCH_SUFFIX}.js`);

export function withFilledReaddir(source) {
  if (count(source, BLOCK_START) !== 1) {
    throw new Error('vivari-wasi-patch: fd_readdir not found exactly once in the process worker, Vivari changed: drop or update the patch');
  }

  const from = source.indexOf(BLOCK_START);
  const to = source.indexOf(BLOCK_END, from);
  if (to < 0) {
    throw new Error('vivari-wasi-patch: fd_readdir loop end not found, Vivari changed: drop or update the patch');
  }

  return source.slice(0, from) + FILLING_BLOCK + source.slice(to + BLOCK_END.length);
}

export function withRenamedWorker(source, name) {
  return source.split(name).join(patchedName(name));
}
