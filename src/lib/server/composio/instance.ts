import { env } from '$env/dynamic/private';
import { composioApps } from './composio-apps';
import { composioToolkits } from './composio-toolkits';
import type { AppsPort } from '../mcp/ports';
import type { ToolkitsPort } from './toolkits-port';

export const toolkitsPort = (): ToolkitsPort => composioToolkits({ apiKey: env.COMPOSIO_API_KEY ?? '' });

export const appsPort = (): AppsPort => composioApps({ apiKey: env.COMPOSIO_API_KEY ?? '' });
