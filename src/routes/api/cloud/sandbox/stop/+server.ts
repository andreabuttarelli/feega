import { OrgAction } from '$lib/org-roles';
import { Standing, cloudRoute } from '$lib/server/cloud-vm/call';
import { stopHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => stopHandler(call, body), OrgAction.Edit, Standing.Exempt);
