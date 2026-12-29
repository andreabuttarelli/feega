import { router } from 'expo-router';
import { TABLET_HOME } from '../state/tablet-home';
import { Nav } from '../layout';
import { useLayout } from '../ui/Centered';

export function useEnterEditor(): (params: Record<string, string>) => void {
  const wide = useLayout().nav === Nav.Sidebar;

  return (params) => {
    if (TABLET_HOME && wide) {
      router.navigate('/');
    }

    router.push({ pathname: '/editor', params });
  };
}
