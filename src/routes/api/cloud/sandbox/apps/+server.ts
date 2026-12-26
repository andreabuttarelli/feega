import { OrgAction } from '$lib/org-roles';
import { phoneCloudRoute } from '$lib/server/cloud-vm/call';
import { appsHandler } from '$lib/server/cloud-sandbox/handlers';

export const GET = phoneCloudRoute((call, url) => appsHandler(call, { project: url.searchParams.get('project') }), OrgAction.View);
