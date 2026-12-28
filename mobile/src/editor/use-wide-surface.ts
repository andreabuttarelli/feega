import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useApp } from '../app-state';
import { Nav } from '../layout';
import { useLayout } from '../ui/Centered';
import { landsWide, surfaceHost, type Spot } from './wide';

export function useWideSurface(): void {
  const path = usePathname();
  const wide = useLayout().nav === Nav.Sidebar;
  const { linked } = useApp();
  const host = surfaceHost(path, linked);
  const before = useRef<Spot | null>(null);

  useEffect(() => {
    const now = { path, wide, host };
    const lands = landsWide(before.current, now);
    before.current = now;
    lands && router.push({ pathname: '/editor', params: { host, wide: '1' } });
  }, [path, wide, host]);
}
