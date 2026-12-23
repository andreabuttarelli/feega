import type { RequestHandler } from './$types';
import { switchPicture, uploadPicture } from '$lib/server/project-pictures/handlers';

export const POST: RequestHandler = ({ request, params }) => uploadPicture(request, params.id);

export const PATCH: RequestHandler = ({ request, params }) => switchPicture(request, params.id);
