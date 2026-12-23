import type { RequestHandler } from './$types';

const APP_ID = 'MYXSR852F6.app.feega.mobile';
const PAIR_PATH = '/pair';

const BODY = { applinks: { details: [{ appIDs: [APP_ID], components: [{ '/': PAIR_PATH }] }] } };

export const GET: RequestHandler = () =>
  new Response(JSON.stringify(BODY), {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=3600'
    }
  });
