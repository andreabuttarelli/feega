import { closeSync, constants, openSync, readSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

const READ_EVERY_MS = 50;
const CHUNK_BYTES = 64 * 1024;
const NOTHING_YET = 'EAGAIN';

function readNow(fd: number, chunk: Buffer): number {
  try {
    return readSync(fd, chunk);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === NOTHING_YET) {
      return 0;
    }
    throw error;
  }
}

export function pipeLines(path: string, on: (line: string) => void): () => void {
  const fd = openSync(path, constants.O_RDWR | constants.O_NONBLOCK);
  const chunk = Buffer.alloc(CHUNK_BYTES);
  const text = new StringDecoder('utf8');
  let rest = '';
  let open = true;

  const read = () => {
    for (let size = readNow(fd, chunk); size > 0; size = open ? readNow(fd, chunk) : 0) {
      const lines = (rest + text.write(chunk.subarray(0, size))).split('\n');
      rest = lines.pop() ?? '';
      lines.forEach(on);
    }
  };
  const timer = setInterval(read, READ_EVERY_MS);

  return () => {
    open = false;
    clearInterval(timer);
    closeSync(fd);
  };
}
