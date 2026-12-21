export type Awake = { active: string | null; hovered: string | null; waking: boolean; playing: boolean; moving: boolean };

export const restsNow = (key: string, awake: Awake): boolean => awake.playing || awake.moving || (!awake.waking && key !== awake.active && key !== awake.hovered);
