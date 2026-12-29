import { FigmaStep, type FigmaView } from '../host/figma-view';
import { ImportSource, SOURCE_LABEL } from './import-sources';

const CHOICE_TITLE = 'where is your design?';
const PENCIL_TITLE = 'bring in your pencil file';

export type Found = { screens: number; components: number };

const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const foundLine = ({ screens, components }: Found) => {
  const parts = [screens && counted(screens, 'screen'), components && counted(components, 'component')].filter(Boolean);

  return parts.length ? `we found ${parts.join(' and ')}` : 'here is what we found';
};

const TITLE_OF: Record<FigmaStep, (found: Found) => string> = {
  [FigmaStep.SignedOut]: () => 'sign in to bring it in',
  [FigmaStep.Disconnected]: () => 'connect figma once',
  [FigmaStep.Connected]: () => 'paste your figma link',
  [FigmaStep.Diff]: foundLine,
  [FigmaStep.Applied]: () => "it's in"
};

export function titleOf(source: ImportSource | null, view: FigmaView | null, reading: boolean, found: Found): string {
  if (!source) {
    return CHOICE_TITLE;
  }
  if (source === ImportSource.Pencil) {
    return PENCIL_TITLE;
  }
  if (reading) {
    return `reading your ${SOURCE_LABEL[source].toLowerCase()} file`;
  }

  return view ? TITLE_OF[view.step](found) : 'one moment';
}
