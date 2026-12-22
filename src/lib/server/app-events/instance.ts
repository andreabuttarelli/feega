import { env } from '$env/dynamic/private';
import { composioTriggers } from './composio-triggers';
import type { TriggerPort } from './trigger-port';

export const triggerPort = (): TriggerPort => composioTriggers({ apiKey: env.COMPOSIO_API_KEY ?? '' });

export const eventsAvailable = (): boolean => Boolean(env.COMPOSIO_EVENTS_SECRET && env.COMPOSIO_API_KEY);
