import type { ParamMatcher } from '@sveltejs/kit';
import { BEST_HUB } from '$lib/site/topics';

export const match: ParamMatcher = (param) => Object.hasOwn(BEST_HUB.topics, param);
