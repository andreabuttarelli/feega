import { useEffect, useState } from 'react';
import { shotOf } from '../state/page-shot';
import { useTransport } from '../transport/context';

const shots = new Map<string, { proposal: string; uri: string }>();

export function usePageShot(project: string): string | null {
  const transport = useTransport();
  const [uri, setUri] = useState(shots.get(project)?.uri ?? null);

  useEffect(() => {
    setUri(shots.get(project)?.uri ?? null);
    if (!project) {
      return;
    }

    let live = true;
    const read = async () => {
      const proposal = shotOf(await transport.proposals(), project);
      if (!proposal || shots.get(project)?.proposal === proposal) {
        return;
      }

      const { after } = await transport.pictures(proposal);
      if (!('uri' in after)) {
        return;
      }

      shots.set(project, { proposal, uri: after.uri });
      live && setUri(after.uri);
    };
    read().catch(() => undefined);

    return () => void (live = false);
  }, [transport, project]);

  return uri;
}
