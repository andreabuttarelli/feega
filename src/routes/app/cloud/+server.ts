import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { PROJECTS_PATH } from '$lib/settings/paths';

const SEE_OTHER = 303;

export const GET: RequestHandler = () => redirect(SEE_OTHER, PROJECTS_PATH);
