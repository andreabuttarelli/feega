import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useApp } from '../src/app-state';
import { listProjects } from '../src/projects';
import { Next, nextOf } from '../src/state/first-run';
import { Button } from '../src/ui/Button';
import { FirstChat } from '../src/ui/FirstChat';
import { ArtFit, Stage } from '../src/ui/Stage';

const NEXT: Record<Next, { label: string; to: '/' | '/connect' }> = {
  [Next.Waiting]: { label: 'One moment', to: '/' },
  [Next.Chats]: { label: 'See your chats', to: '/' },
  [Next.Connect]: { label: 'Connect your project', to: '/connect' }
};

export default function Onboarding() {
  const { finishOnboarding, api, linked } = useApp();
  const router = useRouter();
  const [projects, setProjects] = useState<number | null>();
  const next = nextOf({ projects, machines: linked.length });
  const { label, to } = NEXT[next];
  const go = () => void finishOnboarding().then(() => router.replace(to));

  useEffect(() => {
    listProjects(api()).then(
      (rows) => setProjects(rows.length),
      () => setProjects(null)
    );
  }, []);

  return (
    <Stage title="ask, see, approve" note="On your real site. You decide what stays." art={<FirstChat />} fit={ArtFit.Fill}>
      <Button label={label} disabled={next === Next.Waiting} onPress={go} />
    </Stage>
  );
}
