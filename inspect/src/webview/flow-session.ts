import { placement } from './flow-fold';
import { StepKind, boxOf, imagePath, labelOf, uniqueSlug, type Flow, type FlowFork, type Step, type StepRect, type Viewport } from '../host/flow-record';

export type Action = { kind: StepKind; text: string; src: string | null; rect: StepRect | null; url: string; value?: string; nth?: number; scroll?: number; view?: View };

export type View = { scroll: number; image: string | null };

export type Screen = { url: string; image: string | null; scroll?: number };

const VIEW_CAPTURE = -1;

export type Recording = { start: string; viewport: Viewport; screens: Screen[]; actions: Action[]; waiting: boolean; view?: View; from?: FlowFork };

export type Finished = { flow: Flow; images: { path: string; data: string }[] };

export const begin = (url: string, viewport: Viewport, from?: FlowFork): Recording => ({ start: url, viewport, screens: [], actions: [], waiting: true, ...(from ? { from } : {}) });

export const onStep = ({ view, ...rec }: Recording, action: Action): Recording => ({ ...rec, actions: [...rec.actions, view?.image ? { ...action, view } : action], waiting: true });

const movedLate = (rec: Recording): boolean => rec.screens.length >= 2 && rec.screens.at(-1)?.url === rec.screens.at(-2)?.url && rec.actions.at(-1)?.kind === StepKind.Click;

export function onQuiet(rec: Recording, url: string, viewport?: Viewport, scroll?: number): { rec: Recording; capture: number | null } {
  const last = rec.screens.at(-1);
  if (viewport && rec.screens.length === 0) {
    rec = { ...rec, viewport };
  }
  if (!rec.waiting && last?.url === url) {
    if (scroll === undefined || scroll === last.scroll) {
      return { rec: { ...rec, view: undefined }, capture: null };
    }

    return { rec: { ...rec, view: { scroll, image: null } }, capture: VIEW_CAPTURE };
  }
  const redirected = !rec.waiting && last !== undefined;
  if (redirected && movedLate(rec)) {
    const screens = [...rec.screens.slice(0, -1), { url, image: null, scroll }];

    return { rec: { ...rec, screens, waiting: false }, capture: screens.length - 1 };
  }
  const actions = redirected ? [...rec.actions, { kind: StepKind.Navigate, text: url, src: null, rect: null, url: last.url }] : rec.actions;
  const screens = [...rec.screens, { url, image: null, scroll }];

  return { rec: { ...rec, actions, screens, waiting: false }, capture: screens.length - 1 };
}

export function onImage(rec: Recording, index: number, data: string): Recording {
  if (index === VIEW_CAPTURE) {
    return rec.view ? { ...rec, view: { ...rec.view, image: data } } : rec;
  }

  return { ...rec, screens: rec.screens.map((screen, i) => (i === index ? { ...screen, image: data } : screen)) };
}

export function finish(rec: Recording, name: string, taken: string[]): Finished | null {
  const shown = rec.screens.filter((screen) => screen.image !== null);
  const count = Math.min(rec.actions.length, shown.length - 1);
  if (count < 1) {
    return null;
  }
  const slug = uniqueSlug(name, taken);
  const steps: Step[] = [];
  const images: Finished['images'] = [];

  for (let i = 0; i <= count; i++) {
    const screen = shown[i];
    const action = rec.actions[i];
    const path = imagePath(slug, steps.length);
    const base = { url: screen.url, image: path };
    if (i === count) {
      steps.push({ ...base, kind: StepKind.Navigate, label: labelOf(StepKind.Navigate, screen.url), src: null, box: null });
      images.push({ path, data: screen.image as string });
      continue;
    }
    const taken = action.view ?? screen;
    const exact = action.rect !== null && action.scroll !== undefined && taken.scroll === action.scroll;
    const planned = action.rect ? placement(action.rect, action.scroll ?? 0, rec.viewport) : null;
    const seen = exact ? { scrollTo: action.view ? action.view.scroll : null, rect: action.rect! } : planned;
    const picture = exact ? taken.image : seen?.scrollTo == null ? screen.image : null;
    if (seen?.scrollTo != null) {
      steps.push({ ...base, kind: StepKind.Scroll, label: labelOf(StepKind.Scroll, action.text), src: null, box: null, scroll: seen.scrollTo });
      images.push({ path, data: screen.image as string });
    }
    const own = seen?.scrollTo != null ? { url: screen.url, image: imagePath(slug, steps.length) } : base;
    steps.push({ ...own, kind: action.kind, label: labelOf(action.kind, action.text), src: action.src, box: boxOf(seen?.rect, rec.viewport), ...(action.value === undefined ? {} : { value: action.value }), ...(action.nth === undefined ? {} : { nth: action.nth }), ...(action.text ? { name: action.text } : {}) });
    if (picture !== null) {
      images.push({ path: own.image, data: picture });
    }
  }

  return { flow: { name, slug, start: rec.start, viewport: rec.viewport, steps, ...(rec.from ? { from: rec.from } : {}) }, images };
}
