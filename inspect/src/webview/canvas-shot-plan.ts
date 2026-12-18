import { CanvasTarget, type CanvasShotAsk, type CanvasShotReply } from '../agents/canvas-shot';

export type ShotTile = { key: string; label: string; x: number; y: number; width: number; height: number; url: string | null };

export type ShotFrame = ShotTile & { route: string; size: string };

export type ShotCard = ShotTile & { flow: string };

export type ShotWorld = { frames: ShotFrame[]; cards: ShotCard[]; focusedRoute: string | null };

export type ShotPlan = { tiles: ShotTile[]; x: number; y: number; width: number; height: number };

export type ShotDeps = { world: () => ShotWorld | null; draw: (plan: ShotPlan) => Promise<string | null> };

const MARGIN = 48;
const CLOSED: Record<CanvasTarget, string> = {
  [CanvasTarget.Flows]: 'The Flows map is not open. Open Flows in Feega first.',
  [CanvasTarget.Page]: 'No page is open in the editor canvas. Open a page in Feega first.'
};

const OPEN_ON_OTHER: Record<CanvasTarget, (world: ShotWorld) => boolean> = {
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

function planOf(tiles: ShotTile[]): ShotPlan {
  const left = Math.min(...tiles.map((tile) => tile.x)) - MARGIN;
  const top = Math.min(...tiles.map((tile) => tile.y)) - MARGIN;
  const right = Math.max(...tiles.map((tile) => tile.x + tile.width)) + MARGIN;
  const bottom = Math.max(...tiles.map((tile) => tile.y + tile.height)) + MARGIN;

  return { tiles, x: left, y: top, width: right - left, height: bottom - top };
}

export function shotPlanOf(world: ShotWorld, ask: CanvasShotAsk): ShotPlan | string {
  if (!OPEN_ON_OTHER[ask.target](world)) {
    return CLOSED[ask.target];
  }
  const everything = [...world.frames, ...world.cards];
  const tiles = ask.focus ? framed(world, ask.focus) : everything;
  if (tiles.length === 0) {
    return ask.focus ? `Nothing on the canvas matches ${ask.focus}. Pass a route, a flow id or a frame such as /about::phone.` : 'The canvas has no cards yet.';
  }

  return planOf(tiles);
}

export async function canvasShotOf({ world, draw }: ShotDeps, ask: CanvasShotAsk): Promise<CanvasShotReply> {
  const now = world();
  const plan = now ? shotPlanOf(now, ask) : CLOSED[ask.target];
  if (typeof plan === 'string') {
    return { png: null, note: plan };
  }
  const png = await draw(plan);

  return png ? { png, note: null } : { png: null, note: 'The canvas picture could not be drawn.' };
}
