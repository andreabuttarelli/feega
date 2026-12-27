import type { HomeBridge } from './home-bridge';
import { ActionId } from './intent';

export type Capabilities = { folders: boolean; product: boolean; updates: boolean; agentSignIn: boolean };

export const capabilitiesOf = (bridge: HomeBridge | undefined): Capabilities => ({
  folders: typeof bridge?.pickFolder === 'function',
  product: bridge?.product !== undefined,
  updates: typeof bridge?.checkUpdates === 'function',
  agentSignIn: typeof bridge?.signInAgent === 'function'
});

export const engineChoice = (bridge: HomeBridge | undefined, agent: string | null): boolean => !capabilitiesOf(bridge).folders && agent === null;

const NEEDS: Record<ActionId, keyof Capabilities | null> = {
  [ActionId.OpenProject]: null,
  [ActionId.OpenFolder]: 'folders',
  [ActionId.NewProduct]: 'product',
  [ActionId.BringFigma]: 'product',
  [ActionId.BringPenpot]: 'product',
  [ActionId.CloneGithub]: 'product',
  [ActionId.OpenSettings]: null,
  [ActionId.SignIn]: null,
  [ActionId.Update]: 'updates'
};

export const possible = (action: ActionId, have: Capabilities): boolean => {
  const need = NEEDS[action];

  return need === null || have[need];
};
