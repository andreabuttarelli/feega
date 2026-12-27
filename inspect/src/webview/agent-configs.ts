import type { ConfigView } from '../host/ai/agent-session';

type Switch = { was: string | null; now: string | null; held: ConfigView[] };
type Heard = { shown: string | null; from: string | undefined; held: ConfigView[]; options: ConfigView[] };

export const configsAfterSwitch = ({ was, now, held }: Switch): ConfigView[] => (was === now ? held : []);

export const configsAfterEvent = ({ shown, from, held, options }: Heard): ConfigView[] => (from === undefined || from === shown ? options : held);
