import { OrgAction } from '$lib/org-roles';
import { Standing, phoneCloudRoute } from '$lib/server/cloud-vm/call';
import { stopHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = phoneCloudRoute((call, _url, body) => stopHandler(call, body), OrgAction.Edit, Standing.Exempt);
