import { readSheets } from './domPage';
import { gradePage } from './grade';
import type { Grade } from './types';

declare global {
  interface Window {
    __feegaGrade?: () => Promise<Grade>;
  }
}

const FETCH_TIMEOUT_MS = 8000;

async function fetchSheet(href: string): Promise<string> {
  try {
    const reply = await fetch(href, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });

    return reply.ok ? await reply.text() : '';
  } catch {
    return '';
  }
}

window.__feegaGrade = async () => {
  const sheets = readSheets(document);
  const extra = await Promise.all(sheets.blockedHrefs.map(fetchSheet));

  return gradePage(document, extra);
};
