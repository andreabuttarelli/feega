import { createElement, useEffect } from 'react';
import { color } from '../theme';

type Props = { url: string; onFail: () => void };

export function PageFrame({ url, onFail }: Props) {
  useEffect(() => {
    let current = true;
    fetch(url, { mode: 'no-cors' }).catch(() => current && onFail());

    return () => {
      current = false;
    };
  }, [url]);

  return createElement('iframe', { src: url, style: { border: 0, position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: color.black } });
}
