import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { Phase } from '../welcome/welcome';

type Spot = { slug: string | null; chatLayout: boolean; atHome: boolean; pagesShown: boolean };

export const welcomeUp = ({ slug, chatLayout, atHome, pagesShown }: Spot): boolean => !atHome && slug === QUICK_ASK_SLUG && (chatLayout || pagesShown);

type Held = { chatLayout: boolean; phase: Phase; prefsHeard: boolean; defs: { slug: string }[]; windows: { slug: string }[] };

export const welcomeDismissed = ({ chatLayout, phase, prefsHeard, defs, windows }: Held): boolean => !chatLayout && prefsHeard && phase === Phase.New && defs.length > 0 && !windows.some((one) => one.slug === QUICK_ASK_SLUG);
