import type { RequestHandler } from './$types';
import { directRoute } from '$lib/server/direct-chat/handlers';

export const POST: RequestHandler = directRoute;
