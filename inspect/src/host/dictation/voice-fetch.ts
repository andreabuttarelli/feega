import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { access, chmod, mkdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { ArchiveKind, BLOOD_LICENSES, type BloodBuild } from './blood-stt';
import type { Fetched, VoiceModel } from './voice-setup';

const run = promisify(execFile);
const UNPACK_ID_LENGTH = 8;
const EXECUTABLE_MODE = 0o755;
const ARCHIVE_ENV = 'FEEGA_BLOOD_ARCHIVE';
const DEST_ENV = 'FEEGA_BLOOD_DEST';
const EXPAND_ZIP_SCRIPT = `Expand-Archive -LiteralPath $env:${ARCHIVE_ENV} -DestinationPath $env:${DEST_ENV} -Force`;

const WHISPER_CPP_REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1';

export const VOICE_MODEL: VoiceModel = {
  url: `https://huggingface.co/ggerganov/whisper.cpp/resolve/${WHISPER_CPP_REVISION}/ggml-small.bin`,
  file: 'ggml-small.bin',
  bytes: 487601967,
  sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b'
};

export async function fetchTo(url: string, to: string, onBytes: (received: number) => void): Promise<Fetched> {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`download answered ${response.status}`);
  }
  await mkdir(dirname(to), { recursive: true });
  const hash = createHash('sha256');
  let bytes = 0;
  const counted = Readable.fromWeb(response.body as never).on('data', (chunk: Buffer) => {
    hash.update(chunk);
    bytes += chunk.length;
    onBytes(bytes);
  });
  await pipeline(counted, createWriteStream(to));

  return { bytes, sha256: hash.digest('hex') };
}

export const place = (from: string, to: string) => rename(from, to);

async function extractArchive(archive: string, kind: ArchiveKind, dest: string) {
  if (kind === ArchiveKind.TarGz) {
    await run('tar', ['-xzf', archive, '-C', dest]);
    return;
  }
  if (process.platform === 'win32') {
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', EXPAND_ZIP_SCRIPT], { env: { ...process.env, [ARCHIVE_ENV]: archive, [DEST_ENV]: dest } });
    return;
  }
  await run('unzip', ['-qo', archive, '-d', dest]);
}

export async function unpackBlood(archive: string, build: BloodBuild, binDir: string): Promise<boolean> {
  const staging = join(dirname(binDir), `.unpack-${randomUUID().slice(0, UNPACK_ID_LENGTH)}`);
  await mkdir(staging, { recursive: true });
  try {
    await extractArchive(archive, build.archiveKind, staging);
    const from = join(staging, build.dir);
    const required = [build.binary, ...BLOOD_LICENSES];
    const present = await Promise.all(required.map((name) => access(join(from, name)).then(() => true, () => false)));
    if (!present.every(Boolean)) {
      return false;
    }
    if (process.platform !== 'win32') {
      await chmod(join(from, build.binary), EXECUTABLE_MODE);
    }
    await mkdir(binDir, { recursive: true });
    for (const name of required) {
      const dest = join(binDir, name);
      if (process.platform === 'win32') {
        await rm(dest, { force: true });
      }
      await rename(join(from, name), dest);
    }

    return true;
  } catch {
    return false;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
