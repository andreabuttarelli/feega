import type { Difference, Rule } from './design-roles';

export const rolesState = $state<{ rules: Rule[]; exceptions: string[]; asked: Difference | null }>({ rules: [], exceptions: [], asked: null });
