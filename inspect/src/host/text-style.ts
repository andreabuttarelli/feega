import { TextStyle } from '@feega/live-edit/text-variant';
import { Styling } from '../messages';

const TEXT_STYLE: Record<Styling, TextStyle> = {
  [Styling.Tailwind]: TextStyle.Tailwind,
  [Styling.Css]: TextStyle.Css
};

export const textStyleOf = (styling: Styling): TextStyle => TEXT_STYLE[styling];
