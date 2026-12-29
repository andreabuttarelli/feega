import { Nav } from '../layout';
import { useLayout } from './Centered';

export const usePhone = (): boolean => useLayout().nav !== Nav.Sidebar;
