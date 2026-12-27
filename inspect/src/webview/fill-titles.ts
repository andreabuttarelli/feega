export enum FillScope {
  Background = 'fill',
  Text = 'text-fill'
}

const TITLES: Record<FillScope, string> = {
  [FillScope.Background]: 'Background',
  [FillScope.Text]: 'Text colour'
};

export const fillTitle = (scope: FillScope): string => TITLES[scope];

const COLOUR_TITLES: Record<string, string> = {
  color: 'Text colour',
  fill: 'Background',
  'border-color': 'Border colour',
  'outline-color': 'Outline colour',
  'icon-colour': 'Icon colour',
  'icon-fill': 'Icon fill',
  'icon-stroke': 'Icon stroke'
};

export const colourTitle = (row: string): string => COLOUR_TITLES[row] ?? '';
