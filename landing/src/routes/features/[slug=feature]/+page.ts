import { FEATURES_HUB } from '$lib/site/topics';
import { topicPath } from '$lib/site/topics/topic';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => Object.keys(FEATURES_HUB.topics).map((slug) => ({ slug }));

export const load: PageLoad = ({ params }) => ({ topic: FEATURES_HUB.topics[params.slug], path: topicPath(FEATURES_HUB, params.slug) });
