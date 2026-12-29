import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PACKAGE = 'feega';

export type Npm = (args: string[], cwd: string) => Promise<string>;

export type Release = { bytes: Buffer; sha256: string };

export async function releaseOf(version: string, npm: Npm): Promise<Release> {
  const spec = `${PACKAGE}@${version}`;
  const dir = await mkdtemp(join(tmpdir(), 'feega-release-'));

  try {
    const [packed] = JSON.parse(await npm(['pack', spec, '--json'], dir)) as { filename: string }[];
    const bytes = await readFile(join(dir, packed.filename));
    const published = JSON.parse(await npm(['view', spec, 'dist.integrity', '--json'], dir)) as string;
    if (published !== `sha512-${createHash('sha512').update(bytes).digest('base64')}`) {
      throw new Error(`${spec}: the tarball does not match the integrity in the registry`);
    }

    return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
