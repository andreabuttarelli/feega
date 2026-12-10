import { Framework, frameworkOf, type SheetRule } from '@feega/plugin-api/protocol';
import { Animation, BOX, GradientKind, dataOf, pathOf, type Blob } from './blob';

export enum Syntax {
  Html = 'html',
  Jsx = 'jsx'
}

const DEFAULT_SIZE = 240;
const MORPH_SHAPES = [0, 1, 2, 0];
const MORPH_SECONDS = 40;
const DRIFT_SECONDS = 30;
const SPLINE = '0.45 0 0.55 1';
const BLUR_REGION = 'x="-30%" y="-30%" width="160%" height="160%"';
const DRIFT_KEYFRAMES = 'feega-blob-drift';
const ORIGIN = `${BOX / 2}px ${BOX / 2}px`;
const INDENT = '  ';

export const syntaxOf = (file: string): Syntax => (frameworkOf(file) === Framework.React ? Syntax.Jsx : Syntax.Html);

const camel = (name: string) => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

const attributeOf = (syntax: Syntax, name: string, value: string) => `${syntax === Syntax.Jsx ? camel(name) : name}="${value}"`;

const idOf = (blob: Blob) => `blob-${blob.seed.toString(36)}`;

const seconds = (base: number, blob: Blob) => `${base / blob.speed}s`;

const nested = (lines: string[]) => lines.map((line) => INDENT + line).join('\n');

function stopsOf(blob: Blob, syntax: Syntax): string[] {
  const last = blob.colors.length - 1;
  return blob.colors.map((color, i) => `<stop offset="${i === 0 ? '0' : i === last ? '1' : '.5'}" ${attributeOf(syntax, 'stop-color', color)}/>`);
}

function gradientOf(blob: Blob, syntax: Syntax): string[] {
  const turn = `gradientTransform="rotate(${blob.angle} .5 .5)"`;
  const open = blob.gradient === GradientKind.Radial ? `<radialGradient id="${idOf(blob)}" cx=".5" cy=".5" r=".6" fx=".35" fy=".35" ${turn}>` : `<linearGradient id="${idOf(blob)}" ${turn}>`;
  const close = blob.gradient === GradientKind.Radial ? '</radialGradient>' : '</linearGradient>';
  return [open, ...stopsOf(blob, syntax).map((stop) => INDENT + stop), close];
}

const blurOf = (blob: Blob): string[] => (blob.blur > 0 ? [`<filter id="${idOf(blob)}-blur" ${BLUR_REGION}><feGaussianBlur stdDeviation="${blob.blur}"/></filter>`] : []);

function pathTag(blob: Blob, syntax: Syntax, extra: string[], shape: number): string {
  const blurred = blob.blur > 0 ? [`filter="url(#${idOf(blob)}-blur)"`] : [];
  const parts = [...extra, attributeOf(syntax, 'pointer-events', 'none'), ...blurred, `fill="url(#${idOf(blob)})"`, `d="${pathOf(blob, shape)}"`];
  return `<path ${parts.join(' ')}`;
}

function morphOf(blob: Blob, syntax: Syntax): string[] {
  const times = ['0', '0.33', '0.66', '1'].join(';');
  const splines = MORPH_SHAPES.slice(1).map(() => SPLINE).join(';');
  const values = MORPH_SHAPES.map((shape) => pathOf(blob, shape)).join(';');
  const animate = `<animate attributeName="d" dur="${seconds(MORPH_SECONDS, blob)}" repeatCount="indefinite" calcMode="spline" keyTimes="${times}" keySplines="${splines}" values="${values}"/>`;
  return [`${pathTag(blob, syntax, ['data-role="live"'], 0)}>`, INDENT + animate, '</path>', `${pathTag(blob, syntax, ['data-role="still"', 'display="none"'], 0)}/>`];
}

function driftStyle(blob: Blob, syntax: Syntax): string {
  const animation = `${DRIFT_KEYFRAMES} ${seconds(DRIFT_SECONDS, blob)} ease-in-out infinite alternate`;
  return syntax === Syntax.Jsx ? `style={{ transformOrigin: '${ORIGIN}', animation: '${animation}' }}` : `style="transform-origin: ${ORIGIN}; animation: ${animation}"`;
}

function shapeOf(blob: Blob, syntax: Syntax): string[] {
  if (blob.animation === Animation.Morph) {
    return morphOf(blob, syntax);
  }
  const still = `${pathTag(blob, syntax, [], 0)}/>`;
  return blob.animation === Animation.Drift ? [`<g data-role="drift" ${driftStyle(blob, syntax)}>`, INDENT + still, '</g>'] : [still];
}

export function innerOf(blob: Blob, syntax: Syntax): string {
  return [`<defs>`, nested([...gradientOf(blob, syntax), ...blurOf(blob)]), '</defs>', ...shapeOf(blob, syntax)].join('\n');
}

export function svgOf(blob: Blob, syntax: Syntax): string {
  const data = Object.entries(dataOf(blob)).map(([name, value]) => `${name}="${value}"`);
  const attributes = [`viewBox="0 0 ${BOX} ${BOX}"`, `width="${DEFAULT_SIZE}"`, `height="${DEFAULT_SIZE}"`, 'aria-hidden="true"', ...data];
  return `<svg\n${nested(attributes)}\n>\n${nested(innerOf(blob, syntax).split('\n'))}\n</svg>`;
}

const SHEET_CSS = `@keyframes ${DRIFT_KEYFRAMES} {
  from { transform: translate(0, 0) rotate(0deg); }
  to { transform: translate(10px, -12px) rotate(8deg); }
}

@media (prefers-reduced-motion: reduce) {
  [data-blob] [data-role=live] { display: none; }
  [data-blob] [data-role=still] { display: inline; }
  [data-blob] [data-role=drift] { animation: none !important; }
}
`;

export const SHEET: SheetRule = { marker: `@keyframes ${DRIFT_KEYFRAMES}`, css: SHEET_CSS };

export const sheetOf = (blob: Blob): SheetRule | undefined => (blob.animation === Animation.None ? undefined : SHEET);
