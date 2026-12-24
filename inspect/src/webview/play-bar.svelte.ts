export const playBar: { chat: boolean; locales: string[]; active: string | null; pick: (code: string) => void; browser: () => void } = $state({
  chat: false,
  locales: [],
  active: null,
  pick: () => undefined,
  browser: () => undefined
});
