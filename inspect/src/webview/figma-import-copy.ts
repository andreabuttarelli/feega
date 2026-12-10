import { DiffAction, type DiffRow } from '@feega/live-edit/import-kinds';
import { keyOf } from '../host/figma-view';

export const connectLabel = (team: string | null) => (team ? `Connect Figma for ${team}` : 'Connect Figma');

export const connectedLabel = (connectedBy: string | null) => (connectedBy ? `Connected by ${connectedBy}` : 'Connected');

export const changing = (rows: DiffRow[]) => rows.filter((row) => row.action !== DiffAction.Skip);

export const keysOf = (rows: DiffRow[]) => changing(rows).map(keyOf);

export const applyLabel = (count: number) => (count === 1 ? 'Apply 1 token' : `Apply ${count} tokens`);

export const appliedLabel = (count: number) => (count === 1 ? 'Updated 1 token. Undo it from Changes.' : `Updated ${count} tokens. Undo them as one from Changes.`);
