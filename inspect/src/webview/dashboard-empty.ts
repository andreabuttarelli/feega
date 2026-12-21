import { ResultKind, type DashboardResult } from '../host/data/dashboard-run';

export const hasNoRows = ({ blocks }: DashboardResult): boolean => blocks.length > 0 && blocks.every((block) => block.kind === ResultKind.Table && block.rows.length === 0 && !block.writable);
