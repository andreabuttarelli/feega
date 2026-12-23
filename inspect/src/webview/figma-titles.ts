import { FigmaStep, type FigmaView } from '../host/figma-view';
import { ImportSource, SOURCE_LABEL } from './import-sources';

const CHOICE_TITLE = 'where is your design?';

const TITLE_OF: Record<FigmaStep, (found: number) => string> = {
  [FigmaStep.SignedOut]: () => 'sign in to bring it in',
  [FigmaStep.Disconnected]: () => 'connect figma once',
  [FigmaStep.Connected]: () => 'paste your figma link',
  [FigmaStep.Diff]: (found) => (found ? `we found ${found} components` : 'here is what we found'),
  [FigmaStep.Applied]: () => "it's in"
};

export function titleOf(source: ImportSource | null, view: FigmaView | null, reading: boolean, found: number): string {
  if (!source) {
    return CHOICE_TITLE;
  }
  if (reading) {
    return `reading your ${SOURCE_LABEL[source].toLowerCase()} file`;
  }

  return view ? TITLE_OF[view.step](found) : 'one moment';
}
