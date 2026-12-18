export type Awake = { active: string | null; hovered: string | null; waking: boolean };

export const restsNow = (key: string, awake: Awake): boolean => !awake.waking && key !== awake.active && key !== awake.hovered;
