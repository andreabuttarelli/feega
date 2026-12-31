import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useApp } from '../src/app-state';
import { useApple } from '../src/auth/use-apple';
import { listProjects } from '../src/projects';
import { usePlanState } from '../src/start/use-plan-state';
import { Next, nextOf } from '../src/state/first-run';
import { Button, ButtonLook } from '../src/ui/Button';
import { FirstChange, useChange } from '../src/ui/FirstChange';
import { Shelf } from '../src/ui/NoveSite';
import { Lower, StartStage } from '../src/ui/StartStage';

const NEXT: Record<Next, { label: string; to: '/' | '/connect' | '/paywall' }> = {
  [Next.Waiting]: { label: 'One moment', to: '/' },
  [Next.Chats]: { label: 'See your chats', to: '/' },
  [Next.Connect]: { label: 'Connect your project', to: '/connect' },
  [Next.Plans]: { label: 'One moment', to: '/paywall' }
};

export default function Onboarding() {
  const { finishOnboarding, api, linked } = useApp();
  const router = useRouter();
  const rows = useApple() ? 3 : 2;
  const { version, mood } = useChange();
  const [projects, setProjects] = useState<number | null>();
  const next = nextOf({ projects, machines: linked.length, plan: usePlanState() });
  const { label, to } = NEXT[next];
  const go = () => void finishOnboarding().then(() => router.replace(to));

  useEffect(() => {
    listProjects(api()).then(
      (rows) => setProjects(rows.length),
      () => setProjects(null)
    );
  }, []);

  useEffect(() => {
    if (next === Next.Plans) {
      go();
    }
  }, [next]);

  return (
    <StartStage title={'ask, see,\napprove'} note="On your real site. You decide what stays." mood={mood} lower={Lower.Whole} rows={rows}>
      <FirstChange version={version} shelf={rows === 3 ? Shelf.Shown : Shelf.Hidden} />
      <Button label={label} look={ButtonLook.Light} disabled={next === Next.Waiting || next === Next.Plans} onPress={go} />
    </StartStage>
  );
}
