import { Brief, LOOKS, STAGES, briefOf } from './fixtures';
import { Source, type Agents, type Builder, type DesignImporter, type Imported, type Look, type LookMaker } from './model';

export type Pace = { stepMs: number };

export const REAL_PACE: Pace = { stepMs: 650 };

export const INSTANT: Pace = { stepMs: 0 };

const AGENT_NAMES = ['Mira', 'Tomas', 'Ines'];
const SPREAD_MS = 0.45;
const NOCTURNE = /nocturne/i;
const SUBJECT_PREFIX = /^(a|an)\s+(site|website|portfolio|landing page|page)\s+(for|to)\s+/i;
const RADIUS_STEP = 8;
const RADIUS_MAX = 28;
const WEIGHT_STEP = 200;
const WEIGHT_MAX = 800;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const headlineOf = (look: Look, request: string, brief: Brief) => {
  if (brief === Brief.Dashboard || NOCTURNE.test(request)) {
    return look.headline;
  }

  return `${sentence(request.replace(SUBJECT_PREFIX, '').trim())}.`;
};

const brandOf = (look: Look, request: string) => (NOCTURNE.test(request) || briefOf(request) === Brief.Dashboard ? look.brand : sentence(request.trim().split(/\s+/).at(-1) ?? look.brand));

const fitted = (look: Look, request: string): Look => ({ ...look, brand: brandOf(look, request), headline: headlineOf(look, request, briefOf(request)) });

type Tweak = (look: Look) => Look;

const TWEAKS: [RegExp, Tweak][] = [
  [/round|soft|friendly/i, (look) => ({ ...look, radius: Math.min(RADIUS_MAX, look.radius + RADIUS_STEP) })],
  [/sharp|square|strict/i, (look) => ({ ...look, radius: 0 })],
  [/bold|strong|heavy/i, (look) => ({ ...look, displayWeight: Math.min(WEIGHT_MAX, look.displayWeight + WEIGHT_STEP) })],
  [/warm|orange|red/i, (look) => ({ ...look, palette: { ...look.palette, accent: '#e2552b', onAccent: '#ffffff' } })],
  [/cool|blue|calm/i, (look) => ({ ...look, palette: { ...look.palette, accent: '#2f5bff', onAccent: '#ffffff' } })],
  [/dark|night/i, (look) => ({ ...look, palette: { ...look.palette, page: '#0c0d12', surface: '#16181f', ink: '#f1efe9', muted: '#8d909b', line: '#2a2d37' } })]
];

const reworked = (look: Look, words: string): Look => {
  const tweaked = TWEAKS.reduce((current, [pattern, tweak]) => (pattern.test(words) ? tweak(current) : current), look);

  return { ...tweaked, id: `${look.id}-v2`, name: `${look.name}, changed`, mood: words.trim() };
};

export const scriptedMaker = (pace: Pace): LookMaker => ({
  make: async (request, round, onEvent) => {
    const brief = briefOf(request);
    const looks = LOOKS[brief].map((look) => fitted(look, request));
    const stages = STAGES[brief];
    const offset = round % looks.length;

    await Promise.all(
      looks.map(async (_, slot) => {
        const look = looks[(slot + offset) % looks.length];
        const agent = { name: AGENT_NAMES[slot], initial: AGENT_NAMES[slot].charAt(0) };
        for (const [at, doing] of stages.entries()) {
          onEvent({ kind: 'working', slot, agent: { ...agent, doing, step: at + 1, steps: stages.length } });
          await sleep(pace.stepMs * (1 + slot * SPREAD_MS));
        }
        onEvent({ kind: 'ready', slot, look });
      })
    );
  },
  change: async (look, words, slot, onEvent) => {
    const agent = { name: AGENT_NAMES[slot], initial: AGENT_NAMES[slot].charAt(0), doing: `Changing it: ${words.trim()}`, step: 1, steps: 2 };
    onEvent({ kind: 'working', slot, agent });
    await sleep(pace.stepMs * 2);
    onEvent({ kind: 'ready', slot, look: reworked(look, words) });
  }
});

const IMPORTED: Record<'figma' | 'penpot', { fileName: string; look: Look; found: string[]; missing: string[] }> = {
  figma: {
    fileName: 'Nocturne brand kit',
    look: { ...LOOKS[Brief.Site][0], id: 'figma-kit', name: 'Nocturne brand kit', mood: 'from your Figma file', palette: { page: '#eef0f7', surface: '#ffffff', ink: '#12163a', muted: '#5f648a', accent: '#3b3bff', onAccent: '#ffffff', line: '#d6d9ea' }, display: 'Inter Tight', body: 'Inter Tight', displayWeight: 600, radius: 12 },
    found: ['7 colours', '3 text styles', 'Corner radius 12'],
    missing: ['No shadows in the file', 'The heading font is not installed here, Inter Tight stands in']
  },
  penpot: {
    fileName: 'Nocturne design system',
    look: { ...LOOKS[Brief.Site][1], id: 'penpot-kit', name: 'Nocturne design system', mood: 'from your Penpot file', radius: 10 },
    found: ['8 colours', '2 text styles', 'Corner radius 10'],
    missing: ['No spacing scale, we use ours']
  }
};

export const scriptedImporter = (pace: Pace): DesignImporter => ({
  read: async (source, _link, request): Promise<Imported> => {
    await sleep(pace.stepMs * 2);
    const found = IMPORTED[source === Source.Figma ? 'figma' : 'penpot'];

    return { source, ...found, look: fitted(found.look, request) };
  }
});

export const scriptedAgents = (installed: string[]): Agents => ({ installed: async () => installed.map((id) => ({ id, label: id === 'claude' ? 'Claude Code' : id })) });

const BUILD_STEPS = [
  { text: 'Setting up the project', detail: 'Next.js, Tailwind, a clean git history' },
  { text: 'Writing your design system', detail: 'colours, two fonts, corner radius as tokens' },
  { text: 'Drawing the first page', detail: 'desktop and phone, side by side' },
  { text: 'Opening the editor', detail: 'your page is on the canvas' }
];

export const scriptedBuilder = (pace: Pace): Builder => ({
  build: async (_plan, onLine) => {
    for (const [at, line] of BUILD_STEPS.entries()) {
      onLine({ ...line, step: at + 1, steps: BUILD_STEPS.length });
      await sleep(pace.stepMs);
    }
  }
});
