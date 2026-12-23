import { createElement } from 'react';
import { color } from '../theme';

type Props = { url: string };

export function PageFrame({ url }: Props) {
  return createElement('iframe', { src: url, style: { border: 0, position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: color.black } });
}
