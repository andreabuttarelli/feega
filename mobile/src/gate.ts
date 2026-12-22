export enum Gate {
  Onboarding = 'onboarding',
  Start = 'start',
  App = 'app'
}

type Facts = { onboarded: boolean; signedIn: boolean; demo: boolean; paired: boolean };

export const gateOf = ({ onboarded, signedIn, demo, paired }: Facts): Gate => {
  if (signedIn || demo || paired) {
    return Gate.App;
  }

  return onboarded ? Gate.Start : Gate.Onboarding;
};
