import type { RequestHandler } from './$types';
import { chatDeps } from '$lib/server/cloud-chats/deps';
import { deleteChat, getChat, putChat } from '$lib/server/cloud-chats/handlers';

export const GET: RequestHandler = ({ request, params }) => getChat(chatDeps(), request, params.id);

export const PUT: RequestHandler = ({ request, params }) => putChat(chatDeps(), request, params.id);

export const DELETE: RequestHandler = ({ request, params }) => deleteChat(chatDeps(), request, params.id);
