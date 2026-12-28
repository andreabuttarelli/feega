import { siFigma, siGithub, siGmail, siGoogleanalytics, siLinear, siNotion, siPosthog } from 'simple-icons';

export type AppMark = { path: string; fill: string };

const WHITE = '#FFFFFF';

export const APP_MARKS: Record<string, AppMark> = {
  googleanalytics: { path: siGoogleanalytics.path, fill: `#${siGoogleanalytics.hex}` },
  posthog: { path: siPosthog.path, fill: '#F54E00' },
  gmail: { path: siGmail.path, fill: `#${siGmail.hex}` },
  github: { path: siGithub.path, fill: WHITE },
  figma: { path: siFigma.path, fill: `#${siFigma.hex}` },
  linear: { path: siLinear.path, fill: WHITE },
  notion: { path: siNotion.path, fill: WHITE }
};
