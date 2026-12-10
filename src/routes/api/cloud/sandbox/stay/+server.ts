import { cloudRoute } from '$lib/server/cloud-vm/call';
import { stayHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => stayHandler(call, body));
