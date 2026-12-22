import { inPreview, type Origins } from '../../../inspect/src/host/preview-headers';
import { Verdict, schemeVerdict } from '../../../inspect/src/page-effects';

export enum FrameDecision {
  Allow = 'allow',
  Stay = 'stay'
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function frameDecision(url: string, editor: string, origins: Origins | null, main: boolean, playing = false): FrameDecision {
  if (!URL.canParse(url)) {
    return FrameDecision.Allow;
  }
  if (schemeVerdict(url, playing) === Verdict.Hold) {
    return FrameDecision.Stay;
  }

  const target = new URL(url);
  const editorOrigin = editor && URL.canParse(editor) ? new URL(editor).origin : '';
  if (editorOrigin && target.origin === editorOrigin) {
    return FrameDecision.Allow;
  }
  if (origins && (target.origin === origins.preview || inPreview(url, origins))) {
    return main ? FrameDecision.Stay : FrameDecision.Allow;
  }
  if (main) {
    return FrameDecision.Stay;
  }

  return FrameDecision.Allow;
}

export function frameAfterFailure(preview: string, failedUrl: string): string | null {
  if (!URL.canParse(preview) || !URL.canParse(failedUrl)) {
    return null;
  }

  const failed = new URL(failedUrl);
  const home = new URL(preview);
  if (failed.origin === home.origin || !LOOPBACK.has(failed.hostname)) {
    return null;
  }

  return `${home.origin}${failed.pathname}${failed.search}`;
}
