import { stateCss } from './diagram-states';

export const MAX_SOURCE_CHARS = 20_000;
export const MAX_NODES = 150;
export const MAX_EDGES = 300;
export const MAX_OUTPUT_CHARS = 2_000_000;
export const DRAW_TIMEOUT_MS = 8_000;
export const MIN_TEXT_PX = 13;
export const CACHE_MAX = 60;

const GROUND = '#1e1e1e';
const NODE = '#2a2a2d';
const TEXT = '#f2f2f7';
const LINE = '#8e8e93';
const BLUE = '#0a84ff';
const ORANGE = '#ff9f0a';
export const FONT = "'BDO Grotesk', system-ui, -apple-system, sans-serif";

export const themeVariables = {
  background: GROUND,
  fontFamily: FONT,
  fontSize: `${MIN_TEXT_PX + 1}px`,
  primaryColor: NODE,
  primaryTextColor: TEXT,
  primaryBorderColor: BLUE,
  secondaryColor: NODE,
  tertiaryColor: GROUND,
  lineColor: LINE,
  textColor: TEXT,
  mainBkg: NODE,
  nodeBorder: BLUE,
  clusterBkg: GROUND,
  clusterBorder: LINE,
  edgeLabelBackground: GROUND,
  noteBkgColor: '#3a2a08',
  noteTextColor: TEXT,
  noteBorderColor: ORANGE,
  actorBkg: NODE,
  actorBorder: BLUE,
  actorTextColor: TEXT,
  signalColor: LINE,
  signalTextColor: TEXT,
  labelBoxBkgColor: NODE,
  labelTextColor: TEXT,
  loopTextColor: TEXT,
  activationBkgColor: '#0b2a4d',
  activationBorderColor: BLUE,
  attributeBackgroundColorOdd: NODE,
  attributeBackgroundColorEven: '#232326'
};

export const drawingCss = (): string =>
  [stateCss(), `.row-rect-odd rect{fill:${NODE} !important}`, '.row-rect-even rect{fill:#232326 !important}', `text{font-family:${FONT}}`].join('\n');

export const withDrawingCss = (svg: string): string => svg.replace(/<svg[^>]*>/, (start) => `${start}<style>${drawingCss()}</style>`);

export const mermaidConfig = () => ({
  startOnLoad: false,
  securityLevel: 'strict' as const,
  theme: 'base' as const,
  themeVariables,
  fontFamily: FONT,
  htmlLabels: false,
  suppressErrorRendering: true,
  limits: { maxSourceLength: MAX_SOURCE_CHARS, maxNodes: MAX_NODES, maxEdges: MAX_EDGES, maxOutputLength: MAX_OUTPUT_CHARS }
});
