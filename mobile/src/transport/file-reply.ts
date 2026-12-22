import { FileShape, type FileView } from './types';

type Wire = { [key: string]: any };

const SHAPES = new Set<string>(Object.values(FileShape));
const NOTHING_CAME = 'The computer sent nothing for that file.';
const UNKNOWN_SHAPE = 'The phone cannot show that kind of file.';

export function fileViewOf(message: Wire): FileView {
  const path = String(message.path ?? '');
  if (!message.ok) {
    return { ok: false, path, reason: String(message.reason ?? NOTHING_CAME), ...(message.private === true ? { private: true as const } : {}) };
  }

  if (!SHAPES.has(message.shape)) {
    return { ok: false, path, reason: UNKNOWN_SHAPE };
  }

  const data = message.shape === FileShape.Picture ? message.data : message.text;

  return typeof data === 'string' ? { ok: true, path, shape: message.shape, mime: String(message.mime ?? ''), data, line: Number(message.line ?? 1) } : { ok: false, path, reason: NOTHING_CAME };
}
