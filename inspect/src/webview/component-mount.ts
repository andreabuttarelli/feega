import type { ComponentRow } from '../host/component-list';
import { pageUrlOf } from './app-address';

const MOUNT_ROUTE = '/__feega/mount';

export const mountUrlOf = (base: string, { file, name }: Pick<ComponentRow, 'file' | 'name'>, props: Record<string, unknown> = {}): string => pageUrlOf(`${MOUNT_ROUTE}?${new URLSearchParams({ file, name, props: JSON.stringify(props), fit: '1' })}`, base);
