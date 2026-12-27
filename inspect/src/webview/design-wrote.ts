import type { FigmaView } from '../host/figma-view';

type Applied = NonNullable<FigmaView['applied']>;

export const wroteFiles = (applied: Applied): boolean => applied.count > 0 || (applied.pages?.length ?? 0) > 0 || (applied.arrived?.length ?? 0) > 0;
