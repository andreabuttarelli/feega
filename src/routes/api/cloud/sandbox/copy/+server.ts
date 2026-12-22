import { cloudRoute } from '$lib/server/cloud-vm/call';
import { copyHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => copyHandler(call, body));
