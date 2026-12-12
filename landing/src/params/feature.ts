import type { ParamMatcher } from '@sveltejs/kit';
import { FEATURES_HUB } from '$lib/site/topics';

export const match: ParamMatcher = (param) => Object.hasOwn(FEATURES_HUB.topics, param);
