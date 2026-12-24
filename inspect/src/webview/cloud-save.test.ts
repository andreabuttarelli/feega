import { describe, expect, it } from 'vitest';
import { CloudAct, type CloudDone } from '../cloud-work';
import { savedOf } from './cloud-save';

const CASES: [CloudAct, CloudDone | null, unknown][] = [
  [CloudAct.Save, { ok: true, branch: 'feega/x' }, { ok: true, text: 'Saved to GitHub on feega/x.' }],
  [CloudAct.Save, { ok: true, message: 'Nothing to save.' }, { ok: true, text: 'Nothing to save.' }],
  [CloudAct.Save, { ok: false, message: 'Feega cannot write to this repo.' }, { ok: false, text: 'Feega cannot write to this repo.' }],
  [CloudAct.Save, null, { ok: false, text: 'Could not reach Feega. Try again.' }],
  [CloudAct.Pull, { ok: true, branch: 'feega/x', pullUrl: 'https://github.com/acme/site/pull/7' }, { ok: true, text: 'Pull request opened on feega/x.', url: 'https://github.com/acme/site/pull/7' }],
  [CloudAct.Pull, { ok: true, branch: 'feega/x', pullUrl: null, pullError: 'A pull request is already open.' }, { ok: true, text: 'Saved on feega/x. A pull request is already open.' }],
  [CloudAct.Status, null, null]
];

describe('the words after a save in Cloud', () => {
  it.each(CASES)('%s answered %j', (act, done, words) => {
    expect(savedOf(act, done)).toEqual(words);
  });
});
