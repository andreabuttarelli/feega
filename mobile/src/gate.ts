export enum Gate {
  NewPassword = 'new-password',
  Onboarding = 'onboarding',
  Start = 'start',
  Pick = 'pick',
  App = 'app'
}

type Facts = { onboarded: boolean; signedIn: boolean; demo: boolean; paired: boolean; machines: number; recovering: boolean };

export const gateOf = ({ onboarded, signedIn, demo, paired, machines, recovering }: Facts): Gate => {
  if (recovering) {
    return Gate.NewPassword;
  }

  if (demo || paired || machines > 0) {
    return Gate.App;
  }

  if (signedIn) {
    return Gate.Pick;
  }

  return onboarded ? Gate.Start : Gate.Onboarding;
};

const LANDING: Record<Gate, '/new-password' | '/onboarding' | '/login' | '/connect' | '/'> = {
  [Gate.NewPassword]: '/new-password',
  [Gate.Onboarding]: '/onboarding',
  [Gate.Start]: '/login',
  [Gate.Pick]: '/connect',
  [Gate.App]: '/'
};

export const landingOf = (gate: Gate) => LANDING[gate];
