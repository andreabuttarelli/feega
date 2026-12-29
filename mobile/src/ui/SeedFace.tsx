import { AgentFace } from './AgentFace';
import { Avatar } from './Avatar';
import { usePhone } from './use-phone';
import { useTeam } from './use-team';

export function SeedFace({ seed, size }: { seed: string; size: number }) {
  const phone = usePhone();
  const { speak } = useTeam();

  return phone ? <AgentFace look={speak({ agent: seed, slug: seed }).look} size={size} /> : <Avatar name={seed} size={size} />;
}
