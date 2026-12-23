import { OrgAction } from '$lib/org-roles';
import { Standing, phoneCloudRoute } from '$lib/server/cloud-vm/call';
import { snapshotHandler } from '$lib/server/carry-on/handlers';
import { liveCarry } from '$lib/server/carry-on/live';

export const config = { maxDuration: 60 };

export const POST = phoneCloudRoute((call, _url, body) => snapshotHandler(call, body, liveCarry()), OrgAction.Edit, Standing.Exempt);
