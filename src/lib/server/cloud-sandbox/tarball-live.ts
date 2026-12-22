import { hubForOrg } from '$lib/server/site-edit/live-hub';
import { sandboxDb } from './service-db';
import { tarballHandler } from './tarball-route';
import { supabaseTickets } from './tarball-ticket';

export const ticketStore = () => supabaseTickets(sandboxDb());

export const liveTarball = (request: Request): Promise<Response> =>
  tarballHandler(request, {
    store: ticketStore(),
    tokenOf: async (orgId) => (await (await hubForOrg(orgId))?.token()) ?? null,
    send: fetch,
    nowMs: Date.now
  });
