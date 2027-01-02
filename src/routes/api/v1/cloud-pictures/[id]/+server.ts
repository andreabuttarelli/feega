import type { RequestHandler } from './$types';
import { chatDeps } from '$lib/server/cloud-chats/deps';
import { getPicture } from '$lib/server/cloud-chats/picture-handlers';

export const GET: RequestHandler = ({ request, params }) => getPicture(chatDeps(), request, params.id);
