import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { handleHook } from '$lib/server/routines/hook-handler';
import { hookDb, hookStoreOf } from '$lib/server/routines/hook-db';

export const POST: RequestHandler = ({ request, params }) => handleHook(request, params.routineId, { store: hookStoreOf(hookDb()), key: env.ROUTINE_HOOK_KEY, now: Date.now });
