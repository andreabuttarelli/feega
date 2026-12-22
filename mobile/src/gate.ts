export enum Gate {
  Onboarding = 'onboarding',
  Start = 'start',
  Pick = 'pick',
  App = 'app'
}

type Facts = { onboarded: boolean; signedIn: boolean; demo: boolean; paired: boolean; machines: number };

export const gateOf = ({ onboarded, signedIn, demo, paired, machines }: Facts): Gate => {
  if (demo || paired || machines > 0) {
    return Gate.App;
  }

  if (signedIn) {
    return Gate.Pick;
  }

  return onboarded ? Gate.Start : Gate.Onboarding;
};

const LANDING: Record<Gate, '/onboarding' | '/login' | '/connect' | '/'> = {
  [Gate.Onboarding]: '/onboarding',
  [Gate.Start]: '/login',
  [Gate.Pick]: '/connect',
  [Gate.App]: '/'
};

export const landingOf = (gate: Gate) => LANDING[gate];
