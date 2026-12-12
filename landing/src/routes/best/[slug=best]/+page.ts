import { BEST_HUB } from '$lib/site/topics';
import { topicPath } from '$lib/site/topics/topic';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => Object.keys(BEST_HUB.topics).map((slug) => ({ slug }));

export const load: PageLoad = ({ params }) => ({ topic: BEST_HUB.topics[params.slug], path: topicPath(BEST_HUB, params.slug) });
