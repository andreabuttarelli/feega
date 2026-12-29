export enum Gate {
  NewPassword = 'new-password',
  Onboarding = 'onboarding',
  Start = 'start',
  App = 'app'
}

type Facts = { onboarded: boolean; signedIn: boolean; paired: boolean; machines: number; recovering: boolean };

export const gateOf = ({ onboarded, signedIn, paired, machines, recovering }: Facts): Gate => {
  if (recovering) {
    return Gate.NewPassword;
  }

  if (signedIn && !onboarded) {
    return Gate.Onboarding;
  }

  return paired || machines > 0 || signedIn ? Gate.App : Gate.Start;
};

const LANDING: Record<Gate, '/new-password' | '/onboarding' | '/login' | '/'> = {
  [Gate.NewPassword]: '/new-password',
  [Gate.Onboarding]: '/onboarding',
  [Gate.Start]: '/login',
  [Gate.App]: '/'
};

export const landingOf = (gate: Gate) => LANDING[gate];
