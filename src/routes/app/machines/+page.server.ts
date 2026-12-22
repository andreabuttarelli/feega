import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { MACHINES_PATH } from '$lib/app/nav';

const MOVED_PERMANENTLY = 308;

export const load: PageServerLoad = () => redirect(MOVED_PERMANENTLY, MACHINES_PATH);
