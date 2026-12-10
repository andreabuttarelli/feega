import { AdminPage } from '$lib/admin/pages';
import { adminPageLoad } from '$lib/server/admin/stats-live';

export const load = adminPageLoad(AdminPage.Collaboration);
