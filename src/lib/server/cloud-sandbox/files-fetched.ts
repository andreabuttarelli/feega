import { NOT_FETCHED, filesProbe } from './bootstrap';
import type { SandboxProvider } from './provider';

export async function filesFetched(provider: Pick<SandboxProvider, 'run'>, name: string): Promise<boolean> {
  const { stdout } = await provider.run(name, { cmd: 'bash', args: ['-c', filesProbe()] });

  return stdout.trim() !== NOT_FETCHED;
}
