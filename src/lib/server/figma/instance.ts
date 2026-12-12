import { env } from '$env/dynamic/private';
import { composioFigma } from './composio-figma';
import type { FigmaPort } from './port';

export const figmaPort = (): FigmaPort => composioFigma({ apiKey: env.COMPOSIO_API_KEY ?? '', authConfigId: env.COMPOSIO_FIGMA_AUTH_CONFIG_ID });
