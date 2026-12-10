import { cloudRoute } from '$lib/server/cloud-vm/call';
import { saveHandler } from '$lib/server/projects/save-handler';

export const POST = cloudRoute((call, _url, body) => saveHandler(call, body));
