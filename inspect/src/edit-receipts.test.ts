import { expect, it } from 'vitest';
import { isTracked } from './edit-receipts';
import { editKindOf } from './host/edit-kind';
import { EditKind } from './host/usage';
import { ToHost, type HostMessage } from './messages';

const ASKS_THE_PERSON_OR_ONLY_READS = [ToHost.ImageChoose, ToHost.IconGet];

it('asks an answer for every message that edits a file', () => {
  const edits = Object.values(ToHost).filter((kind) => editKindOf({ kind, ask: {} } as unknown as HostMessage) !== EditKind.Other);

  expect(edits.filter((kind) => !isTracked({ kind })).sort()).toEqual([...ASKS_THE_PERSON_OR_ONLY_READS].sort());
});
