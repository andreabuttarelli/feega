import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView } from './messages';

const sourceOf = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const rowsMissing = (kinds: Record<string, string>, name: string, source: string) =>
  Object.keys(kinds).filter((member) => !source.includes(`[${name}.${member}]:`));

const HOST_KINDS_ANSWERED_BY_LEASE = ['CloudWork'];

const VIEW_KINDS_WITHOUT_APP_ROW = ['Show', 'GitRefs', 'GitRefCard', 'GitRefSee', 'FilesFound', 'MessageRefused', 'ProposalPicture', 'Swipes', 'SwipesOutcome', 'SwipesChange', 'PhoneFileData', 'ViewEdited', 'ViewVersionList'];

describe('every message has someone to answer it', () => {
  it('gives each message to the host a row in the session handlers', () => {
    expect(rowsMissing(ToHost, 'ToHost', sourceOf('./host/session.ts'))).toEqual(HOST_KINDS_ANSWERED_BY_LEASE);
  });

  it('gives each message to the view a row in the app handlers, bar the ones listed', () => {
    expect(rowsMissing(ToView, 'ToView', sourceOf('./webview/App.svelte'))).toEqual(VIEW_KINDS_WITHOUT_APP_ROW);
  });
});
