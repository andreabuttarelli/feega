import { cloudRoute } from '$lib/server/cloud-vm/call';
import { openHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => openHandler(call, body));
