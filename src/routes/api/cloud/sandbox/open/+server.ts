import { phoneCloudRoute } from '$lib/server/cloud-vm/call';
import { openHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = phoneCloudRoute((call, _url, body) => openHandler(call, body));
