export enum DiagramState {
  Exists = 'exists',
  Todo = 'todo',
  Change = 'change',
  Missing = 'missing'
}

export type StateLook = { word: string; stroke: string; fill: string; dash: string; width: number };

export const STATE_LOOKS: Record<DiagramState, StateLook> = {
  [DiagramState.Exists]: { word: 'exists', stroke: '#0a84ff', fill: '#0b2a4d', dash: 'none', width: 2 },
  [DiagramState.Todo]: { word: 'to do', stroke: '#ff9f0a', fill: '#2a1c06', dash: '7 5', width: 2 },
  [DiagramState.Change]: { word: 'to change', stroke: '#ff9f0a', fill: '#4a2c05', dash: 'none', width: 4 },
  [DiagramState.Missing]: { word: 'not connected', stroke: '#c7c7cc', fill: '#1e1e1e', dash: '2 4', width: 2 }
};

export const STATES = Object.values(DiagramState);

const SHAPES = ['rect', 'polygon', 'circle', 'ellipse', 'path'];

const selectorOf = (state: DiagramState): string => SHAPES.map((shape) => `.node.${state} ${shape}`).join(', ');

export const stateCss = (): string =>
  STATES.map((state) => {
    const { stroke, fill, dash, width } = STATE_LOOKS[state];

    return `${selectorOf(state)}{fill:${fill} !important;stroke:${stroke} !important;stroke-width:${width}px !important;stroke-dasharray:${dash} !important}`;
  }).join('\n');

export const statesIn = (svg: Element): DiagramState[] => STATES.filter((state) => svg.querySelector(`.node.${state}`));
