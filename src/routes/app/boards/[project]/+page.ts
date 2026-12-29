import type { PageLoad } from './$types';
import { loadBoards } from '$lib/web-boards/load';
import { BOARDS_API, type BoardList } from '$lib/web-boards/types';

export const load: PageLoad = async ({ fetch, params }) => ({
  id: params.project,
  list: await loadBoards<BoardList>(fetch, `${BOARDS_API}?${new URLSearchParams({ project: params.project })}`)
});
