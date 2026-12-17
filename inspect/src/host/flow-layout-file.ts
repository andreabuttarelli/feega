export const FLOW_LAYOUT_VERSION = 1;

const INDENT = 2;

export type FrameBox = { x: number; y: number; w: number; h: number };

export type FlowLayout = { v: number; boxes: Record<string, FrameBox>; devices: Record<string, string[]>; hidden: string[]; copies: string[]; full: string[] };

export const emptyFlowLayout = (): FlowLayout => ({ v: FLOW_LAYOUT_VERSION, boxes: {}, devices: {}, hidden: [], copies: [], full: [] });

export const isEmptyLayout = (layout: FlowLayout): boolean => Object.keys(layout.boxes).length === 0 && Object.keys(layout.devices).length === 0 && layout.hidden.length === 0 && layout.copies.length === 0 && layout.full.length === 0;

const isRecord = (raw: unknown): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const finite = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw);

const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((one): one is string => typeof one === 'string') : []);

function boxOf(raw: unknown): FrameBox | null {
  if (!isRecord(raw) || !finite(raw.x) || !finite(raw.y) || !finite(raw.w) || !finite(raw.h) || raw.w <= 0 || raw.h <= 0) {
    return null;
  }

  return { x: raw.x, y: raw.y, w: raw.w, h: raw.h };
}

export function parseFlowLayout(text: string): FlowLayout {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return emptyFlowLayout();
  }
  if (!isRecord(raw) || raw.v !== FLOW_LAYOUT_VERSION) {
    return emptyFlowLayout();
  }
  const boxes = Object.entries(isRecord(raw.boxes) ? raw.boxes : {}).flatMap(([key, value]) => {
    const box = boxOf(value);

    return box ? [[key, box] as const] : [];
  });
  const devices = Object.entries(isRecord(raw.devices) ? raw.devices : {}).map(([route, sizes]) => [route, strings(sizes)] as const).filter(([, sizes]) => sizes.length > 0);

  return { v: FLOW_LAYOUT_VERSION, boxes: Object.fromEntries(boxes), devices: Object.fromEntries(devices), hidden: strings(raw.hidden), copies: strings(raw.copies), full: strings(raw.full) };
}

export const serializeFlowLayout = (layout: FlowLayout): string => `${JSON.stringify(parseFlowLayout(JSON.stringify(layout)), null, INDENT)}\n`;

export const flowLayoutFile = () => '.feega/flows/layout.json';
