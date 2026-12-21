import { SOURCE_ATTR } from './runtime.js';

const SCAN_CAP = 4000;

const sourcesOf = (report) => [
  ...report.errors.map((item) => item.src),
  ...report.links.map((site) => site.src),
  ...report.overflow.elements.map((spill) => spill.src),
  ...report.clipped.map((clip) => clip.src),
  ...(report.design?.titles ?? []).map((title) => title.src),
  ...(report.design?.crowded ?? []).map((group) => group.src),
  ...(report.design?.slop ?? []).map((copy) => copy.src),
  ...(report.design?.noAlt ?? []),
  ...(report.design?.smallTargets ?? []).map((target) => target.src),
  ...(report.design?.viewportTied ?? []).map((tied) => tied.src)
];

export function boxesOf(win, report) {
  const wanted = new Set(sourcesOf(report).filter(Boolean));
  const boxes = {};
  if (wanted.size === 0) {
    return boxes;
  }
  const elements = [...win.document.body.querySelectorAll(`[${SOURCE_ATTR}]`)].slice(0, SCAN_CAP);
  for (const element of elements) {
    const src = element.getAttribute(SOURCE_ATTR);
    if (!wanted.has(src) || src in boxes) {
      continue;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      boxes[src] = { x: Math.round(rect.left + win.scrollX), y: Math.round(rect.top + win.scrollY), w: Math.round(rect.width), h: Math.round(rect.height) };
    }
  }

  return boxes;
}
