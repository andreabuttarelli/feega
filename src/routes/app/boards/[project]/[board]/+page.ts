import type { PageLoad } from './$types';
import { loadBoards } from '$lib/web-boards/load';
import { BOARDS_API, type OpenBoard } from '$lib/web-boards/types';

export const load: PageLoad = async ({ fetch, params }) => ({
  id: params.project,
  board: params.board,
  open: await loadBoards<OpenBoard>(fetch, `${BOARDS_API}/${encodeURIComponent(params.board)}?${new URLSearchParams({ project: params.project })}`)
});
