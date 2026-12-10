import { cloudRoute } from '$lib/server/cloud-vm/call';
import { activityHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => activityHandler(call, body));
