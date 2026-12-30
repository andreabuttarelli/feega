import type { RequestHandler } from './$types';
import { deleteHandler, listHandler, putHandler } from '$lib/server/cloud-env/handlers';
import { envDb } from '$lib/server/cloud-env/service-db';
import { machineAuth } from '$lib/server/cloud-sandbox/machine-auth-db';

const context = { db: envDb, machine: machineAuth };

export const GET: RequestHandler = ({ request, params }) => listHandler(request, params.id, context);

export const PUT: RequestHandler = ({ request, params }) => putHandler(request, params.id, context);

export const DELETE: RequestHandler = ({ request, params }) => deleteHandler(request, params.id, context);
