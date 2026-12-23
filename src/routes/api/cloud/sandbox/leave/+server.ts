import { cloudRoute } from '$lib/server/cloud-vm/call';
import { leaveHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => leaveHandler(call, body));
