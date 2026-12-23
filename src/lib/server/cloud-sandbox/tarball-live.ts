import { deltaHandler } from './delta-route';
import { hubForOrg } from '$lib/server/site-edit/live-hub';
import { sandboxDb } from './service-db';
import { tarballHandler } from './tarball-route';
import { supabaseTickets } from './tarball-ticket';

export const ticketStore = () => supabaseTickets(sandboxDb());

const liveDeps = () => ({
  store: ticketStore(),
  tokenOf: async (orgId: string) => (await (await hubForOrg(orgId))?.token()) ?? null,
  send: fetch,
  nowMs: Date.now
});

export const liveTarball = (request: Request): Promise<Response> => tarballHandler(request, liveDeps());

export const liveDelta = (request: Request): Promise<Response> => deltaHandler(request, liveDeps());
