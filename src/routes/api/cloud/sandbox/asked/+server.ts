import { cloudRoute } from '$lib/server/cloud-vm/call';
import { askedHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => askedHandler(call, body));
