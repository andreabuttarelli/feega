import { sendEmail } from '$lib/server/email';
import type { ToldJob } from './schedule-run';

const STUDIOS_PATH = '/app/studios';
const SUBJECT = 'A scheduled publish did not go out';

export async function tellScheduleFailed(job: ToldJob, reason: string): Promise<void> {
  const host = new URL(job.origin).host;
  const text = `The publish you scheduled for ${host} did not go out. Reason: ${reason}. Nothing was lost: open ${STUDIOS_PATH} to schedule it again or publish by hand.`;

  await sendEmail({ to: job.email, subject: SUBJECT, html: `<p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`, text });
}
