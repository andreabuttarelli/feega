import { watchPosts } from '../../../source-map/src/post-shader.js';
import * as stills from '../../../source-map/src/post-stills.js';

(window as any).__feegaPosts = (win: Window, root: Element) => watchPosts(win, root, () => Promise.resolve(stills));
