import { desktopShell, request } from './host';
import { ToHost, ToView } from '../messages';

export type ChatFile = { name: string; mimeType: string; data: string };

export type SaveOutcome = { ok: true; file: string } | { ok: false; cancelled?: boolean; reason?: string };

const MIME_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'text/html': 'html',
  'text/markdown': 'md',
  'text/plain': 'txt',
  'application/json': 'json',
  'application/pdf': 'pdf'
};

const CHUNK = 0x8000;
const UNSAFE_IN_NAME = /[\u0000-\u001f\u007f<>:"|?*\\/]+/g;

export const base64OfBytes = (bytes: Uint8Array): string => {
  let binary = '';
  for (let at = 0; at < bytes.length; at += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(at, at + CHUNK));
  }

  return btoa(binary);
};

export const textFile = (name: string, text: string, mimeType = 'text/plain'): ChatFile => ({ name, mimeType, data: base64OfBytes(new TextEncoder().encode(text)) });

export function fileNameOf(name: string, mimeType: string): string {
  const trimmed = name.replace(UNSAFE_IN_NAME, '-').trim();
  if (trimmed.includes('.') && !trimmed.endsWith('.') && !trimmed.startsWith('.')) {
    return trimmed;
  }
  const extension = MIME_EXTENSION[mimeType] ?? 'bin';

  return `${trimmed || 'file'}.${extension}`;
}

export async function saveChatFile(file: ChatFile): Promise<SaveOutcome> {
  const name = fileNameOf(file.name, file.mimeType);
  const native = desktopShell?.saveFile;
  if (native) {
    const reply = await native({ name, data: file.data, mimeType: file.mimeType }).catch(() => null);
    if (!reply) {
      return { ok: false, reason: `Could not save ${name}.` };
    }
    if (reply.ok) {
      return reply;
    }

    return { ok: false, ...(reply.cancelled && { cancelled: true }), ...(reply.reason ? { reason: reply.reason } : reply.cancelled ? {} : { reason: `Could not save ${name}.` }) };
  }
  const id = crypto.randomUUID();
  try {
    const reply = await request(
      { kind: ToHost.SaveFile, id, name, data: file.data, mimeType: file.mimeType },
      [ToView.FileSaved],
      {
        done: (answer) => answer.kind === ToView.FileSaved && answer.id === id,
        failure: (answer) => (answer.kind === ToView.FileSaved && !answer.ok && !answer.cancelled ? (answer.reason ?? `Could not save ${name}.`) : null)
      }
    );
    if (reply.kind !== ToView.FileSaved || !reply.ok) {
      return { ok: false, ...(reply.kind === ToView.FileSaved && reply.cancelled && { cancelled: true }), ...(reply.kind === ToView.FileSaved && reply.reason && { reason: reply.reason }) };
    }

    return { ok: true, file: reply.file ?? name };
  } catch (error) {
    return { ok: false, reason: error instanceof Error && error.message ? error.message : `Could not save ${name}.` };
  }
}
