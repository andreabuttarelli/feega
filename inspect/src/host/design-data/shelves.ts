import { BOARDS_DIR, LAYOUT_FILE, parseLayout } from '@feega/boards/model';
import type { ProjectView } from '../figma-components';
import type { Shelf } from '../figma-board';

type Read = (path: string) => Promise<{ text: string } | null>;

export async function shelvesOf(project: ProjectView | null, read: Read): Promise<Shelf[]> {
  const shelves = await Promise.all(
    (project?.pages?.boards ?? []).map(async (board) => {
      const held = await read(`${BOARDS_DIR}/${board}/${LAYOUT_FILE}`);

      return held && { board, layout: parseLayout(held.text, board) };
    })
  );

  return shelves.filter((shelf): shelf is Shelf => shelf !== null);
}

export const shelfNamed = (shelves: Shelf[], name: string): Shelf | undefined => shelves.find(({ board, layout }) => [board, layout.title.toLowerCase()].includes(name.toLowerCase()));
