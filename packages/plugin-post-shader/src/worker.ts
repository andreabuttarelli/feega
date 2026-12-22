import { runPlugin } from '@feega/plugin-api/client';
import { postShaderPlugin } from './plugin';

runPlugin((api) => postShaderPlugin(api));
