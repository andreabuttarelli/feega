import type { RequestHandler } from './$types';
import { cloudSecret } from '$lib/server/cloud-vm/config';
import { previewBucket } from '$lib/server/cloud-vm/preview-bucket';
import { servePreview } from '$lib/server/cloud-vm/preview-serve';
import { previewStoreOf } from '$lib/server/cloud-vm/previews';

export const trailingSlash = 'ignore';

export const GET: RequestHandler = ({ params, url }) =>
  servePreview({ store: previewStoreOf(previewBucket()), secret: cloudSecret(), id: params.id, pathname: url.pathname, search: url.searchParams });
