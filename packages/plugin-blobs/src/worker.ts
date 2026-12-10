import { runPlugin } from '@feega/plugin-api/client';
import { blobsPlugin } from './plugin';

runPlugin((api) => blobsPlugin(api));
