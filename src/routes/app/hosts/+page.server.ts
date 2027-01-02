import type { Actions, PageServerLoad } from './$types';
import { loadMachinesPage, MachineOp, runMachineAction, runOpenAction, runPairAction } from '$lib/server/cloud/machines-page';

export const load: PageServerLoad = (event) => loadMachinesPage(event);

export const actions: Actions = {
  rename: runMachineAction(MachineOp.Rename),
  removeMember: runMachineAction(MachineOp.RemoveMember),
  revoke: runMachineAction(MachineOp.Revoke),
  remote: runMachineAction(MachineOp.Remote),
  pair: runPairAction,
  open: runOpenAction
};
