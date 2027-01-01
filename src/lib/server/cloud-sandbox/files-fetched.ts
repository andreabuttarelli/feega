import { NOT_FETCHED, filesProbe } from './bootstrap';
import { LEGACY_PLACE, type Place } from './places';
import type { SandboxProvider } from './provider';

export async function filesFetched(provider: Pick<SandboxProvider, 'run'>, name: string, place: Place = LEGACY_PLACE): Promise<boolean> {
  const { stdout } = await provider.run(name, { cmd: 'bash', args: ['-c', filesProbe(place)] });

  return stdout.trim() !== NOT_FETCHED;
}
