import type { RequestHandler } from './$types';
import { chatDeps } from '$lib/server/cloud-chats/deps';
import { listPictures, uploadPicture } from '$lib/server/cloud-chats/picture-handlers';

export const GET: RequestHandler = ({ request, url }) => listPictures(chatDeps(), request, url);

export const POST: RequestHandler = ({ request, url }) => uploadPicture(chatDeps(), request, url);
