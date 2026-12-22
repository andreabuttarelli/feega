import { CELL_ATTR } from './variant-row.js';

export const AREA_ID = 'feega-area';
export const HOST_ATTR = 'data-feega-host';
export const FIXED_WIDTH_PARAM = 'fixw';
export const FIXED_HEIGHT_PARAM = 'fixh';
export const PROBE_PARAM = 'probe';

const CELL = `[${CELL_ATTR}]`;
const MAX_MEASURED = 2000;

export function fixedOf(search) {
  const params = new URLSearchParams(search);

  return { w: params.has(FIXED_WIDTH_PARAM), h: params.has(FIXED_HEIGHT_PARAM) };
}

export function areaCss({ w, h }) {
  if (!w && !h) {
    return '';
  }
  const page = `html,body{overflow:hidden!important}body{display:block!important;margin:0!important;padding:0!important;min-height:0!important;width:${w ? '100vw' : 'max-content'}!important;height:${h ? '100vh' : 'auto'}!important}`;
  const root = `#root{width:${w ? '100vw' : 'max-content'};height:${h ? '100vh' : 'auto'}}`;
  const row = `#root :has(> ${CELL}){width:${w ? '100vw' : 'max-content'}!important;${h ? 'height:100vh!important;' : ''}}`;
  const cell = `${CELL}{position:relative;box-sizing:border-box;min-width:0;${w ? 'flex:1 1 0!important;width:auto!important;overflow-x:clip;' : ''}${h ? 'height:100vh!important;overflow-y:clip;' : ''}}`;
  const host = `[${HOST_ATTR}]{${w ? 'width:100%;' : ''}${h ? 'height:100%;' : ''}}`;
  const name = `${CELL}:only-child>span:last-child{display:none}${h ? `${CELL}>span:last-child{position:absolute;left:0;bottom:0}` : ''}`;

  return page + root + row + cell + host + name;
}

function shownIn(cell) {
  const first = cell.firstElementChild;
  if (!first) {
    return [];
  }

  return first.hasAttribute(HOST_ATTR) ? [...first.children] : [first];
}

export function extentOf(cell) {
  const origin = cell.getBoundingClientRect();
  const boxes = shownIn(cell)
    .flatMap((root) => [root, ...root.querySelectorAll('*')])
    .slice(0, MAX_MEASURED)
    .map((el) => el.getBoundingClientRect());

  return {
    width: Math.max(0, ...boxes.map((box) => box.right - origin.left)),
    height: Math.max(0, ...boxes.map((box) => box.bottom - origin.top))
  };
}
