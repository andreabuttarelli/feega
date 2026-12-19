import { DISCORD_URL } from '../../../landing/src/lib/site/links';
import { Link } from './types';

export const LINKS: Record<Link, string> = {
  [Link.Account]: 'https://oh.feega.app/app/settings/profile',
  [Link.Billing]: 'https://oh.feega.app/app/settings/billing',
  [Link.Studios]: 'https://oh.feega.app/app/studios',
  [Link.Machines]: 'https://oh.feega.app/app/machines',
  [Link.Links]: 'https://oh.feega.app/app/links',
  [Link.Github]: 'https://oh.feega.app/app/settings/github',
  [Link.Docs]: 'https://docs.feega.app',
  [Link.Community]: DISCORD_URL,
  [Link.Node]: 'https://nodejs.org/en/download'
};
