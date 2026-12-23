import { describe, expect, it } from 'vitest';
import { CloudError, CloudFailure } from '../../inspect/src/host/cloud-api';
import { keysApiOf } from './keys-send-cli';

const fail = (failure: CloudFailure, message: string) => async () => {
  throw new CloudError(failure, message);
};

describe('the cloud answers npx feega keys send hears', () => {
  it('passes the names through when the code is good', async () => {
    const api = keysApiOf({ keysOpen: async () => ({ project: 'shop', names: ['A_KEY'] }), keysSend: async () => ({ names: ['A_KEY'] }) });

    expect(await api.open('c', 'acme/shop')).toEqual({ ok: true, project: 'shop', names: ['A_KEY'] });
    expect(await api.send('c', 'acme/shop', [{ key: 'A_KEY', value: 'x' }])).toEqual({ ok: true, names: ['A_KEY'] });
  });

  it.each([
    ['invalid_code', 'This code has expired or is not valid. Open the keys dialog for a new one.'],
    ['code_used', 'This code was already used. Open the keys dialog for a new one.'],
    ['wrong_project', 'This folder is not the project the code is for. Run the command in the folder of that project.'],
    ['view_only', 'Only owners and admins of the team can send keys.'],
    ['unknown_key', 'The code was not made for one of these keys.']
  ])('says what %s means', async (code, text) => {
    const api = keysApiOf({ keysOpen: fail(CloudFailure.Http, code), keysSend: fail(CloudFailure.Http, code) });

    expect(await api.open('c', 'a/b')).toEqual({ ok: false, reason: text });
    expect(await api.send('c', 'a/b', [])).toEqual({ ok: false, reason: text });
  });

  it('says to sign in when nobody is', async () => {
    const api = keysApiOf({ keysOpen: fail(CloudFailure.NotSignedIn, 'not signed in to Feega'), keysSend: fail(CloudFailure.NotSignedIn, 'x') });

    expect(await api.open('c', 'a/b')).toEqual({ ok: false, reason: 'Not signed in. Run npx feega sign-in first.' });
  });

  it('says it could not reach Feega for anything else', async () => {
    const api = keysApiOf({
      keysOpen: async () => {
        throw new Error('ECONNRESET');
      },
      keysSend: async () => ({ names: [] })
    });

    expect(await api.open('c', 'a/b')).toEqual({ ok: false, reason: 'Could not reach Feega.' });
  });
});
