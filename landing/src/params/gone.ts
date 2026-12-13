import type { ParamMatcher } from '@sveltejs/kit';
import { isGone } from '$lib/site/gone/gone';

export const match: ParamMatcher = (param) => isGone(param);
