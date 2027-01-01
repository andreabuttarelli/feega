import type { RequestHandler } from './$types';
import { chatDeps } from '$lib/server/cloud-chats/deps';
import { markMoved } from '$lib/server/cloud-chats/handlers';

export const POST: RequestHandler = ({ request, params }) => markMoved(chatDeps(), request, params.id);
