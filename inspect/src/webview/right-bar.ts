import { Mode } from '../messages';

export type BarSelection<Pick> = { picked: Pick | null; several: boolean };

const SHOWS_SELECTION: Record<Mode, boolean> = {
  [Mode.Design]: true,
  [Mode.Navigate]: false,
  [Mode.Interact]: false
};

export function barSelection<Pick>(mode: Mode, selection: BarSelection<Pick>): BarSelection<Pick> {
  return SHOWS_SELECTION[mode] ? selection : { picked: null, several: false };
}
