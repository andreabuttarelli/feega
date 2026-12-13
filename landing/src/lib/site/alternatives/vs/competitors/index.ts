import { vsArticle } from '../build';
import { BOLT } from './bolt';
import { BUILDER_IO } from './builder-io';
import { FRONTMAN } from './frontman';
import { PLASMIC } from './plasmic';
import { STAGEWISE } from './stagewise';
import { TEMPO } from './tempo';
import { WEBFLOW } from './webflow';

const COMPETITORS = [WEBFLOW, BOLT, BUILDER_IO, PLASMIC, FRONTMAN, STAGEWISE, TEMPO];

export const VS_ARTICLES = Object.fromEntries(COMPETITORS.map((c) => [`feega-vs-${c.slug}`, vsArticle(c)]));
