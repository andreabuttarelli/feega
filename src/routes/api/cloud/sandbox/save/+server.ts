import { cloudRoute } from '$lib/server/cloud-vm/call';
import { saveHandler } from '$lib/server/cloud-sandbox/handlers';

export const config = { maxDuration: 800 };

export const POST = cloudRoute((call, _url, body) => saveHandler(call, body));
