import type { RequestHandler } from './$types';
import { chatDeps } from '$lib/server/cloud-chats/deps';
import { listChats } from '$lib/server/cloud-chats/handlers';

export const GET: RequestHandler = ({ request, url }) => listChats(chatDeps(), request, url);
