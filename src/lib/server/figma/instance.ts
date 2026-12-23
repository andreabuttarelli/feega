import { env } from '$env/dynamic/private';
import { composioFigma } from './composio-figma';
import { cachedFigma } from './figma-cache';
import type { FigmaPort } from './port';

let shared: FigmaPort | null = null;

export const figmaPort = (): FigmaPort => (shared ??= cachedFigma(composioFigma({ apiKey: env.COMPOSIO_API_KEY ?? '', authConfigId: env.COMPOSIO_FIGMA_AUTH_CONFIG_ID })));
