export enum LinkKind {
  Live = 'live',
  Cloud = 'cloud'
}

export const LINK_KIND_NAME: Record<LinkKind, string> = {
  [LinkKind.Live]: 'Live link',
  [LinkKind.Cloud]: 'Cloud link'
};

export const LINK_KIND_EXPLAINER: Record<LinkKind, string> = {
  [LinkKind.Live]: 'Your app runs on your computer. Others see and edit it live while you work.',
  [LinkKind.Cloud]: 'Your app runs online, so nobody needs your computer. Beta, some apps only.'
};
