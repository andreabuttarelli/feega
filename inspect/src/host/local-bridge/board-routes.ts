export type BoardState = { show: (board: string, item: string | null, force: boolean) => Promise<void> };

export const boardRoutes = (state: BoardState): Record<string, (query: URLSearchParams) => Promise<unknown>> => ({
  '/boards/show': async (query) => {
    await state.show(query.get('board') ?? '', query.get('item'), query.get('open') === '1');

    return { ok: true };
  }
});
