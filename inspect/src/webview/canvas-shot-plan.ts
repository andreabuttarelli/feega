import { CanvasTarget, type CanvasShotAsk, type CanvasShotReply } from '../agents/canvas-shot';
import { ArrowMark, headPath, scrollMarkPath, type Arrow } from './flows';

const CARD_PREFIX = 'flow:';

export type ShotTile = { key: string; label: string; x: number; y: number; width: number; height: number; url: string | null };

export type ShotFrame = ShotTile & { route: string; size: string };

export type ShotCard = ShotTile & { flow: string };

export type ShotArrow = { between: [string, string]; d: string; head: string; ring: { x: number; y: number; w: number; h: number } | null; scrollMark: string | null; dot: { x: number; y: number } };

export const shotArrowOf = (arrow: Arrow, scale: number): ShotArrow => {
  const [from, to] = arrow.key.split('>');

  return { between: [`${CARD_PREFIX}${from}`, `${CARD_PREFIX}${to}`], d: arrow.d, head: headPath(arrow, scale), ring: arrow.anchored ? arrow.source : null, scrollMark: arrow.mark === ArrowMark.Scroll ? scrollMarkPath(arrow.from, scale) : null, dot: arrow.dot };
};

export type ShotWorld = { frames: ShotFrame[]; cards: ShotCard[]; arrows: ShotArrow[]; focusedRoute: string | null };

export type ShotPlan = { tiles: ShotTile[]; arrows: ShotArrow[]; x: number; y: number; width: number; height: number };

export type TileTarget = Exclude<CanvasTarget, CanvasTarget.Board>;

export type TileAsk = CanvasShotAsk & { target: TileTarget };

export const isTileAsk = (ask: CanvasShotAsk): ask is TileAsk => ask.target !== CanvasTarget.Board;

export type ShotDeps = { world: () => ShotWorld | null; draw: (plan: ShotPlan) => Promise<string | null>; pause?: (ms: number) => Promise<void>; paint?: (keys: string[]) => Promise<void> };

const PAINT_TRIES = 40;
const PAINT_STEP_MS = 250;
const NOT_PAINTED = 'The page is not painted yet: the picture would be empty.';
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const MARGIN = 48;
const CLOSED: Record<TileTarget, string> = {
  [CanvasTarget.Flows]: 'The Flows map is not open. Open Flows in Feega first.',
  [CanvasTarget.Page]: 'No page is open in the editor canvas. Open a page in Feega first.'
};

const OPEN_ON_OTHER: Record<TileTarget, (world: ShotWorld) => boolean> = {
  [CanvasTarget.Flows]: (world) => world.focusedRoute === null,
  [CanvasTarget.Page]: (world) => world.focusedRoute !== null
};

const framed = (world: ShotWorld, focus: string): ShotTile[] => {
  const byKey = world.frames.filter((frame) => frame.key === focus);
  const byRoute = world.frames.filter((frame) => frame.route === focus);
  const bySize = world.frames.filter((frame) => frame.size === focus);
  const byFlow = world.cards.filter((card) => card.flow === focus);

  return [byKey, byRoute, byFlow, bySize].find((found) => found.length > 0) ?? [];
};

function planOf(tiles: ShotTile[], arrows: ShotArrow[]): ShotPlan {
  const left = Math.min(...tiles.map((tile) => tile.x)) - MARGIN;
  const top = Math.min(...tiles.map((tile) => tile.y)) - MARGIN;
  const right = Math.max(...tiles.map((tile) => tile.x + tile.width)) + MARGIN;
  const bottom = Math.max(...tiles.map((tile) => tile.y + tile.height)) + MARGIN;

  const shown = new Set(tiles.map((tile) => tile.key));

  return { tiles, arrows: arrows.filter((arrow) => arrow.between.every((key) => shown.has(key))), x: left, y: top, width: right - left, height: bottom - top };
}

export function shotPlanOf(world: ShotWorld, ask: TileAsk): ShotPlan | string {
  if (!OPEN_ON_OTHER[ask.target](world)) {
    return CLOSED[ask.target];
  }
  const everything = [...world.frames, ...world.cards];
  const tiles = ask.focus ? framed(world, ask.focus) : everything;
  if (tiles.length === 0) {
    return ask.focus ? `Nothing on the canvas matches ${ask.focus}. Pass a route, a flow id or a frame such as /about::phone.` : 'The canvas has no cards yet.';
  }

  return planOf(tiles, world.arrows);
}

const unpainted = (plan: ShotPlan): boolean => plan.tiles.some((tile) => tile.url === null);

async function planned({ world, pause = sleep, paint }: ShotDeps, ask: TileAsk): Promise<ShotPlan | string> {
  for (let tries = 0; ; tries++) {
    const now = world();
    const plan = now ? shotPlanOf(now, ask) : CLOSED[ask.target];
    if (typeof plan === 'string' || !ask.painted || !unpainted(plan)) {
      return plan;
    }
    if (tries >= PAINT_TRIES) {
      return NOT_PAINTED;
    }
    await paint?.(plan.tiles.filter((tile) => tile.url === null).map((tile) => tile.key));
    await pause(PAINT_STEP_MS);
  }
}

export async function canvasShotOf(deps: ShotDeps, ask: TileAsk): Promise<CanvasShotReply> {
  const plan = await planned(deps, ask);
  if (typeof plan === 'string') {
    return { png: null, note: plan };
  }
  const png = await deps.draw(plan);

  return png ? { png, note: null } : { png: null, note: 'The canvas picture could not be drawn.' };
}
