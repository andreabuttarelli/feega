import type { FrameSize } from '../../../packages/boards/src/frame';
import type { Size } from './sizes';
import type { ComponentRow } from '../host/component-list';

export type PageChoice = { route: string; label: string };

export type BoardToolApi = {
  pages: PageChoice[];
  components: ComponentRow[];
  text: () => void;
  doc: () => void;
  imageFile: (file: File) => void;
  link: (address: string) => void;
  view: (route: string, device: Size) => void;
  frame: (size: FrameSize) => void;
  component: (row: ComponentRow) => void;
  fit: () => void;
  undo: () => void;
  redo: () => void;
};

export const boardTools = $state<{ api: BoardToolApi | null }>({ api: null });
