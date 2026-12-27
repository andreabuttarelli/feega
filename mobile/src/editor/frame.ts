import { Size, sizeOf } from '../layout';

export type Insets = { top: number; right: number; bottom: number; left: number };

const NO_PAD: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export const onDesktopFrame = (width: number, tablet: boolean): boolean => tablet && sizeOf(width) !== Size.Phone;

export const desktopFramePad = (width: number, insets: Insets, tablet: boolean): Insets => (onDesktopFrame(width, tablet) ? insets : NO_PAD);
