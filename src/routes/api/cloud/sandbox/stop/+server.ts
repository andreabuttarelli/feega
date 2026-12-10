import { cloudRoute } from '$lib/server/cloud-vm/call';
import { stopHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => stopHandler(call, body));
