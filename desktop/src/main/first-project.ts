import { Onboarding } from '../../../inspect/src/messages';

type FirstLaunch = { seen: Onboarding; reopened: number };

export const firstLaunchWanted = ({ seen, reopened }: FirstLaunch): boolean => seen === Onboarding.Pending && reopened === 0;
