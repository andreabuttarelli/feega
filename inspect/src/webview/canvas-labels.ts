const LABEL_STEP_RATIO = 1.2;
export const LABEL_PX = 12;
export const LABEL_MAX = 80;
export const LABEL_PAD_PX = 6;
export const LABEL_PAD_MAX = 20;
export const ROUTE_LABEL_RATIO = 1.15;
export const LABEL_LINE = 1.25;

export type LabelMetrics = { font: number; pad: number; routeBottom: number; sizeTop: number };

export function labelMetrics(scale: number, rowHead: number): LabelMetrics {
  const font = Math.min(LABEL_PX / scale, LABEL_MAX);
  const pad = Math.min(LABEL_PAD_PX / scale, LABEL_PAD_MAX);

  return { font, pad, routeBottom: font * ROUTE_LABEL_RATIO * LABEL_LINE, sizeTop: rowHead - pad - font * LABEL_LINE };
}

const TAG_TEXT_PX = 11;
const TAG_MIN_PX = 10;
const TAG_HIGH_ZOOM_RATIO = 0.85;
const TAG_EASE_FROM = 0.5;
const TAG_EASE_TO = 1.5;

export function tagScale(zoom: number): number {
  const floor = Math.max(TAG_HIGH_ZOOM_RATIO, TAG_MIN_PX / TAG_TEXT_PX);
  const t = Math.min(Math.max((zoom - TAG_EASE_FROM) / (TAG_EASE_TO - TAG_EASE_FROM), 0), 1);
  const eased = t * t * (3 - 2 * t);

  return (1 - (1 - floor) * eased) / zoom;
}

export enum Zooming {
  Moving = 'moving',
  Settled = 'settled'
}

export function steppedZoom(from: number): (zoom: number, state: Zooming) => number {
  let shown = from;

  return (zoom, state) => {
    if (state === Zooming.Settled || Math.max(zoom / shown, shown / zoom) > LABEL_STEP_RATIO) {
      shown = zoom;
    }

    return shown;
  };
}
