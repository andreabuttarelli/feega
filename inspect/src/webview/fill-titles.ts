export enum FillScope {
  Background = 'fill',
  Text = 'text-fill'
}

const TITLES: Record<FillScope, string> = {
  [FillScope.Background]: 'Background',
  [FillScope.Text]: 'Text colour'
};

export const fillTitle = (scope: FillScope): string => TITLES[scope];
