import { requestKindOf } from './kinds';
import { shaped } from './shapes';
import { Brief, CLEAN, CONTENT, FREE, GENERIC_ITEMS, GENERIC_NAV, STAGES, briefOf } from './fixtures';
import { CLEAN_SLOT, FREE_SLOTS, FailReason, Source, type Agents, type Builder, type DesignImporter, type Imported, type Look, type LookMaker } from './model';

export type Pace = { stepMs: number };

export const REAL_PACE: Pace = { stepMs: 650 };

export const INSTANT: Pace = { stepMs: 0 };

const SPREAD_MS = 0.45;
const NOCTURNE = /nocturne/i;
const SUBJECT_PREFIX = /^(a|an)\s+(site|website|portfolio|landing page|page)\s+(for|to)\s+/i;
const RADIUS_STEP = 8;
const RADIUS_MAX = 28;
const WEIGHT_STEP = 200;
const WEIGHT_MAX = 800;
const ELECTRIC_BLUE = '#004dff';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const subjectOf = (request: string) => sentence(request.replace(SUBJECT_PREFIX, '').trim());

const tailored = (request: string, brief: Brief) => NOCTURNE.test(request) || brief === Brief.Dashboard;

const headlineOf = (look: Look, request: string, brief: Brief) => (tailored(request, brief) ? look.headline : `${subjectOf(request)}.`);

const brandOf = (look: Look, request: string, brief: Brief) => (tailored(request, brief) ? look.brand : sentence(request.trim().split(/\s+/).at(-1) ?? look.brand));

const contentOf = (look: Look, request: string, brief: Brief): Pick<Look, 'lede' | 'nav' | 'section' | 'items'> => (tailored(request, brief) ? CONTENT[brief] : { lede: look.lede, nav: GENERIC_NAV, section: 'What we do', items: GENERIC_ITEMS });

const fitted = (look: Look, request: string): Look => {
  const brief = briefOf(request);

  return shaped({ ...look, ...contentOf(look, request, brief), brand: brandOf(look, request, brief), headline: headlineOf(look, request, brief) }, requestKindOf(request));
};

const GENERIC_LEDE = 'Made for you, in your own words.';

const genericLede = (look: Look, request: string) => (tailored(request, briefOf(request)) ? look : { ...look, lede: GENERIC_LEDE });

export const looksFor = (request: string, round: number): Look[] => {
  const brief = briefOf(request);
  const pool = FREE[brief];
  const start = (round * FREE_SLOTS.length) % pool.length;
  const free = FREE_SLOTS.map((_, at) => pool[(start + at) % pool.length]);

  return [CLEAN[brief], ...free].map((look) => fitted(genericLede(look, request), request));
};

type Tweak = (look: Look) => Look;

const TWEAKS: [RegExp, Tweak][] = [
  [/round|soft|friendly/i, (look) => ({ ...look, radius: Math.min(RADIUS_MAX, look.radius + RADIUS_STEP) })],
  [/sharp|square|strict/i, (look) => ({ ...look, radius: 0 })],
  [/bold|strong|heavy/i, (look) => ({ ...look, displayWeight: Math.min(WEIGHT_MAX, look.displayWeight + WEIGHT_STEP) })],
  [/warm|orange|red/i, (look) => ({ ...look, palette: { ...look.palette, accent: '#e2552b', onAccent: '#ffffff' } })],
  [/cool|blue|calm/i, (look) => ({ ...look, palette: { ...look.palette, accent: ELECTRIC_BLUE, onAccent: '#ffffff' } })],
  [/dark|night/i, (look) => ({ ...look, palette: { ...look.palette, page: '#0c0d12', surface: '#16181f', ink: '#f1efe9', muted: '#8d909b', line: '#2a2d37' } })]
];

const reworked = (look: Look, words: string): Look => {
  const tweaked = TWEAKS.reduce((current, [pattern, tweak]) => (pattern.test(words) ? tweak(current) : current), look);

  return { ...tweaked, id: `${look.id}-v2`, name: `${look.name}, changed`, mood: words.trim() };
};

export type Faults = Record<number, FailReason>;

export const scriptedMaker = (pace: Pace, faults: Faults = {}): LookMaker => ({
  make: async (asked, round, slots, onEvent) => {
    const request = asked.text;
    const looks = looksFor(request, round);
    const stages = STAGES[briefOf(request)];

    await Promise.all(
      slots.map(async (slot) => {
        for (const [at, stage] of stages.entries()) {
          onEvent({ kind: 'working', slot, agent: { role: stage.role, doing: stage.doing, step: at + 1, steps: stages.length } });
          await sleep(pace.stepMs * (1 + (slot - CLEAN_SLOT) * SPREAD_MS));
        }
        const reason = faults[slot];
        onEvent(reason ? { kind: 'failed', slot, reason } : { kind: 'ready', slot, look: looks[slot] });
      })
    );
  },
  change: async (look, words, slot, onEvent) => {
    onEvent({ kind: 'working', slot, agent: { role: 'Change', doing: `Changing it: ${words.trim()}`, step: 1, steps: 2 } });
    await sleep(pace.stepMs * 2);
    onEvent({ kind: 'ready', slot, look: reworked(look, words) });
  }
});

const IMPORTED_BASE = {
  figma: { fileName: 'Nocturne brand kit', found: ['7 colours', '3 text styles', 'Corner radius 10'], missing: ['No shadows in the file', 'The heading font is not installed here, Geist stands in'] },
  penpot: { fileName: 'Nocturne design system', found: ['8 colours', '2 text styles', 'Corner radius 10'], missing: ['No spacing scale, we use ours'] }
};

const importedLook = (source: 'figma' | 'penpot'): Look => {
  const base = CLEAN[Brief.Site];

  return { ...base, id: `${source}-kit`, name: IMPORTED_BASE[source].fileName, mood: `from your ${source === 'figma' ? 'Figma' : 'Penpot'} file`, palette: { ...base.palette, accent: ELECTRIC_BLUE, onAccent: '#ffffff', spot: ELECTRIC_BLUE, muted: '#5b6275' }, radius: 10 };
};

export const scriptedImporter = (pace: Pace): DesignImporter => ({
  read: async (source, _link, request): Promise<Imported> => {
    await sleep(pace.stepMs * 2);
    const key = source === Source.Figma ? 'figma' : 'penpot';

    return { source, ...IMPORTED_BASE[key], look: fitted(importedLook(key), request) };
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
  build: async (plan, onLine) => {
    for (const [at, line] of BUILD_STEPS.entries()) {
      onLine({ ...line, step: at + 1, steps: BUILD_STEPS.length });
      await sleep(pace.stepMs);
    }

    return { ok: true, path: `${plan.folder}/${plan.name}` };
  }
});
