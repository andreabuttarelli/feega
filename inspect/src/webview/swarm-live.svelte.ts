import { runSwarm, type Card } from '../swarm/director';
import { ActionKind, type Doing, type LivePersona, type Observation, type Outcome, type Pilot, type Result, type Element } from '../swarm/types';
import { Screen, type Persona } from './swarm-scenario';
import { Size } from './sizes';
import { PACE, Phase, type Noted, type Point, type Summary } from './swarm-engine';
import { startMood, worstDrop, type Mood, type MoodPoint } from '../swarm/mood';
import { bubbleSize, placeBubble } from './swarm-bubble';
import { SWARM_ZOOM } from './swarm-camera';
import { RunPhase, type Box, type Cursor } from './swarm-run.svelte';
import { bridgeBetween, crumbsOf, flightMs, lengthOf, pointAlong } from './swarm-travel';
import { spotlight } from './swarm-spotlight';
import { CameraMode, movesCamera } from './swarm-camera-mode';

export type CardRef = { route: string; size: Size };

export type Trail = { id: string; color: string; points: Point[]; landed: boolean };

export type LiveNote = Noted & { frame: string; anchor: Point; bubble: Box; heat: number };

export const rankFindings = (findings: LiveNote[], worstUrls: string[]): LiveNote[] => {
  const hot = (note: LiveNote) => (worstUrls.some((url) => url.split('?')[0] === note.route) ? 0 : 1);

  return [...findings].sort((a, b) => hot(a) - hot(b));
};

export type LivePort = {
  now: () => number;
  frames: (next: (at: number) => void) => () => void;
  sleep: (ms: number) => Promise<void>;
  box: (route: string, size: Size) => Box | null;
  boxes: () => Box[];
  prepare: (personas: LivePersona[]) => Promise<void>;
  observe: (card: CardRef) => Promise<Observation | null>;
  act: (card: CardRef, move: Doing) => Promise<Outcome>;
  follow: (point: Point) => void;
  restore: (card: CardRef) => void;
  ensure: (card: CardRef, from: CardRef) => Promise<Box | null>;
  pin: (cards: CardRef[]) => void;
  ready: (card: CardRef) => Promise<boolean>;
  edge: (from: string, to: string) => Point[] | null;
  track: (point: Point) => void;
  camera: () => CameraMode;
  done: (result: Result) => void;
};

const SIZE_OF: Record<Screen, Size> = { [Screen.Desktop]: Size.Desktop, [Screen.Phone]: Size.Phone };
const ENTRY: Point = { x: 0.5, y: 0.04 };
const PIXELS_PER_MS = 1.6;
const MOVE_MAX_MS = 1500;
const SETTLE_MS = 900;
const HIDDEN_SHOT: Observation = { url: '', title: '', text: '', elements: [], screenshot: null };

const ease = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

const pathOf = (url: string): string => {
  try {
    return new URL(url, 'http://x').pathname;
  } catch {
    return url;
  }
};

export const cardOf = (persona: LivePersona): CardRef => ({ route: pathOf(persona.start), size: SIZE_OF[persona.screen] });

const centreOf = (box: Box, rect: Element['rect']): Point => ({ x: box.x + rect.x + rect.w / 2, y: box.y + rect.y + rect.h / 2 });

export function swarmLive(port: LivePort) {
  let phase = $state(RunPhase.Idle);
  let cursors = $state<Cursor[]>([]);
  let notes = $state<LiveNote[]>([]);
  let lit = $state<Record<string, string[]>>({});
  let trails = $state<Trail[]>([]);
  let summary = $state<Summary | null>(null);
  let aborter: AbortController | null = null;
  const points = new Map<string, Point>();
  const phases = new Map<string, Phase>();
  const seen = new Map<string, Element[]>();
  const paths = new Map<string, string>();
  const personas = new Map<string, LivePersona>();
  const cards = new Map<string, CardRef>();
  const visited = new Map<string, string[]>();
  const touched = new Map<string, CardRef>();
  const light = spotlight();
  const moods = new Map<string, Mood>();
  let results: Result[] = [];

  const show = () => {
    cursors = [...points].flatMap(([id, point]) => (personas.has(id) ? [{ persona: personas.get(id)! as Persona, point, phase: phases.get(id) ?? Phase.Acting, mood: moods.get(id), crumbs: crumbsOf(visited.get(id) ?? []) }] : []));
  };

  const cardNow = (persona: LivePersona): CardRef => cards.get(persona.id) ?? cardOf(persona);

  const boxOf = (persona: LivePersona): Box => port.box(cardNow(persona).route, cardNow(persona).size) ?? { x: 0, y: 0, width: 0, height: 0 };

  const keyOf = (card: CardRef) => `${card.route}|${card.size}`;

  const pinAll = () => port.pin([...cards.values()]);

  const holdsCamera = (persona: LivePersona): boolean => movesCamera(port.camera()) && light.claim(persona.id, port.now(), [...personas.keys()].filter((id) => phases.get(id) !== Phase.Done));

  function watch(persona: LivePersona, point: Point) {
    if (holdsCamera(persona)) {
      port.follow(point);
    }
  }

  const entryOf = (persona: LivePersona): Point => {
    const box = boxOf(persona);

    return { x: box.x + ENTRY.x * box.width, y: box.y + ENTRY.y * box.height };
  };

  function glide(persona: LivePersona, to: Point): Promise<void> {
    const from = points.get(persona.id) ?? entryOf(persona);
    const ms = Math.min(MOVE_MAX_MS, PACE.moveMinMs + Math.hypot(to.x - from.x, to.y - from.y) / PIXELS_PER_MS);
    phases.set(persona.id, Phase.Moving);

    return new Promise((resolve) => {
      const start = port.now();
      const stop = port.frames((at) => {
        const t = Math.min(1, (at - start) / ms);
        const k = ease(t);
        points.set(persona.id, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
        show();
        if (t >= 1) {
          stop();
          phases.set(persona.id, Phase.Acting);
          resolve();
        }
      });
    });
  }

  function fly(persona: LivePersona, path: Point[], filmed: boolean): Promise<void> {
    const ms = flightMs(lengthOf(path));
    phases.set(persona.id, Phase.Moving);
    const id = `${persona.id}:${trails.length}`;
    trails = [...trails, { id, color: persona.color, points: [path[0]], landed: false }];

    return new Promise((resolve) => {
      const start = port.now();
      const stop = port.frames((at) => {
        const t = Math.min(1, (at - start) / ms);
        const here = pointAlong(path, ease(t));
        points.set(persona.id, here);
        trails = trails.map((one) => (one.id === id ? { ...one, points: [...one.points, here], landed: t >= 1 } : one));
        filmed && port.track(here);
        show();
        if (t >= 1) {
          stop();
          phases.set(persona.id, Phase.Acting);
          resolve();
        }
      });
    });
  }

  async function travel(persona: LivePersona, to: CardRef): Promise<boolean> {
    const from = cardNow(persona);
    const landing = await port.ensure(to, from);
    const leaving = port.box(from.route, from.size);
    if (!landing || !leaving) {
      return false;
    }
    const along = port.edge(from.route, to.route) ?? bridgeBetween(leaving, landing);
    const here = points.get(persona.id) ?? entryOf(persona);
    const arrival = { x: landing.x + ENTRY.x * landing.width, y: landing.y + ENTRY.y * landing.height };
    const edge = `${from.route}>${to.route}`;
    lit = { ...lit, [edge]: [...(lit[edge] ?? []), persona.color] };
    cards.set(persona.id, to);
    pinAll();
    touched.set(keyOf(to), to);
    paths.set(persona.id, to.route);
    visited.set(persona.id, [...(visited.get(persona.id) ?? [from.route]), to.route]);
    const filmed = holdsCamera(persona);
    await fly(persona, [here, ...along, arrival], filmed);
    filmed && port.follow(arrival);
    await port.ready(to);
    port.restore(from);

    return true;
  }

  function crossed(persona: LivePersona, url: string) {
    const now = pathOf(url);
    const before = paths.get(persona.id);
    paths.set(persona.id, now);
    if (before && before !== now) {
      lit = { ...lit, [`${before}>${now}`]: [...(lit[`${before}>${now}`] ?? []), persona.color] };
    }
  }

  async function typeInto(persona: LivePersona, move: Extract<Doing, { kind: ActionKind.Type }>): Promise<Outcome> {
    let outcome: Outcome = { ok: true };
    for (let i = 1; i <= move.text.length; i++) {
      outcome = await port.act(cardNow(persona), { ...move, text: move.text.slice(0, i) });
      await port.sleep(PACE.typeCharMs);
    }

    return outcome;
  }

  async function perform(persona: LivePersona, move: Doing): Promise<Outcome> {
    const card = cardNow(persona);
    if (move.kind === ActionKind.Click || move.kind === ActionKind.Type) {
      const element = seen.get(persona.id)?.find((one) => one.ref === move.ref);
      if (!element) {
        return { ok: false, error: `There is no element ${move.ref} on the page. Use a ref from the last turn.` };
      }
      const point = centreOf(boxOf(persona), element.rect);
      watch(persona, point);
      await glide(persona, point);
    }
    const outcome = move.kind === ActionKind.Type ? await typeInto(persona, move) : await port.act(card, move);
    await port.sleep(move.kind === ActionKind.Scroll ? PACE.scrollMs : SETTLE_MS);

    return outcome;
  }

  async function observe(persona: LivePersona): Promise<Observation> {
    if (!cards.has(persona.id)) {
      cards.set(persona.id, cardOf(persona));
      pinAll();
      touched.set(keyOf(cardOf(persona)), cardOf(persona));
      visited.set(persona.id, [cardOf(persona).route]);
    }
    let found = (await port.observe(cardNow(persona))) ?? HIDDEN_SHOT;
    const landed = found.url === '' ? null : pathOf(found.url);
    if (landed !== null && landed !== cardNow(persona).route && (await travel(persona, { route: landed, size: cardNow(persona).size }))) {
      found = (await port.observe(cardNow(persona))) ?? found;
    } else {
      crossed(persona, found.url);
    }
    seen.set(persona.id, found.elements);
    if (!points.has(persona.id)) {
      points.set(persona.id, entryOf(persona));
      phases.set(persona.id, Phase.Waiting);
      show();
    }

    return found;
  }

  async function note(persona: LivePersona, text: string, severity: LiveNote['severity'], step: number) {
    const box = boxOf(persona);
    const anchor = points.get(persona.id) ?? entryOf(persona);
    const bubble = placeBubble({ anchor, size: bubbleSize(SWARM_ZOOM), card: box, taken: [...port.boxes(), ...notes.map((one) => one.bubble)] });
    const spot = { x: box.width === 0 ? 0 : (anchor.x - box.x) / box.width, y: box.height === 0 ? 0 : (anchor.y - box.y) / box.height };
    const route = pathOf(paths.get(persona.id) ?? persona.start);
    notes = [...notes, { heat: (moods.get(persona.id)?.frustration ?? 0) / 100, afterStep: step, route, at: spot, note: text, severity, id: `${persona.id}:${notes.length}`, persona, size: cardNow(persona).size, frame: cardNow(persona).route, anchor, bubble }];
  }

  async function finish(persona: LivePersona, result: Result) {
    results = [...results, result];
    port.done(result);
    phases.set(persona.id, Phase.Done);
    show();
  }

  function mood(persona: LivePersona, point: MoodPoint) {
    moods.set(persona.id, point.mood);
    show();
  }

  const card: Card = { observe: (persona) => observe(persona), perform, note, mood, finish };

  function wrapUp() {
    const rows = [...personas.values()].map((persona) => {
      const result = results.find((one) => one.persona === persona.id);

      const timeline = result?.timeline ?? [];

      return { persona, success: result?.success ?? false, steps: result?.steps ?? 0, summary: result?.summary ?? '', abandoned: result?.abandoned, verdict: result?.verdict, timeline, worst: worstDrop(timeline) };
    });
    summary = { personas: rows, findings: rankFindings(notes, rows.flatMap((row) => (row.worst ? [row.worst.url] : []))) };
    cursors = [];
    phase = RunPhase.Done;
  }

  function clear() {
    aborter?.abort();
    aborter = null;
    phase = RunPhase.Idle;
    cursors = [];
    notes = [];
    lit = {};
    trails = [];
    summary = null;
    points.clear();
    phases.clear();
    seen.clear();
    paths.clear();
    personas.clear();
    cards.clear();
    pinAll();
    visited.clear();
    touched.clear();
    moods.clear();
    results = [];
  }

  return {
    get phase() {
      return phase;
    },
    get cursors() {
      return cursors;
    },
    get notes() {
      return notes;
    },
    get lit() {
      return lit;
    },
    get trails() {
      return trails;
    },
    get summary() {
      return summary;
    },
    startOf: (id: string): CardRef | null => {
      const persona = personas.get(id);

      return persona ? cardOf(persona) : null;
    },
    async start(list: LivePersona[], pilot: Pilot, allowed: (url: string) => boolean) {
      clear();
      phase = RunPhase.Preparing;
      list.forEach((persona) => (personas.set(persona.id, persona), moods.set(persona.id, persona.mood ?? startMood(persona.trait))));
      const mine = new AbortController();
      aborter = mine;
      await port.prepare(list);
      if (mine.signal.aborted) {
        return;
      }
      phase = RunPhase.Running;
      await runSwarm({ personas: list, card, pilot, allowed, signal: mine.signal });
      if (mine.signal.aborted) {
        return;
      }
      [...touched.values()].forEach((card) => port.restore(card));
      wrapUp();
    },
    stop() {
      const wasRunning = aborter !== null;
      [...touched.values()].forEach((card) => port.restore(card));
      clear();

      return wasRunning;
    }
  };
}
