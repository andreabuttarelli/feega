import type { Actions, PageServerLoad } from './$types';
import { loadMachinesPage, MachineOp, runMachineAction } from '$lib/server/cloud/machines-page';

export const load: PageServerLoad = (event) => loadMachinesPage(event);

export const actions: Actions = {
  rename: runMachineAction(MachineOp.Rename),
  removeMember: runMachineAction(MachineOp.RemoveMember),
  revoke: runMachineAction(MachineOp.Revoke)
};
