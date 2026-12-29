export type Limits = { ms: number; chars: number };

const hostPage = (nonce: string, channel: string, chars: number): string => {
  const script = `
  const channel = ${JSON.stringify(channel)};
  const tell = (message) => parent.postMessage({ channel, ...message }, '*');
  addEventListener('message', ({ source, data }) => {
    if (source !== parent || data?.channel !== channel) { return; }
    const worker = new Worker(URL.createObjectURL(new Blob([data.script], { type: 'text/javascript' })));
    worker.onmessage = ({ data }) => tell({ html: typeof data === 'string' && data.length <= ${chars} ? data : null });
    worker.onerror = (event) => { event.preventDefault(); tell({ html: null }); };
  });
  tell({ ready: true });`;
  const policy = `default-src 'none'; script-src 'nonce-${nonce}'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`;

  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><script nonce="${nonce}">${script}</script>`;
};

export function runSandboxed(script: string, nonce: string, { ms, chars }: Limits): Promise<string | null> {
  return new Promise((done) => {
    const channel = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.hidden = true;
    const finish = (html: string | null) => {
      clearTimeout(timer);
      removeEventListener('message', hear);
      frame.remove();
      done(html);
    };
    const hear = ({ source, data }: MessageEvent) => {
      if (source !== frame.contentWindow || data?.channel !== channel) {
        return;
      }
      if (data.ready) {
        frame.contentWindow?.postMessage({ channel, script }, '*');
        return;
      }
      finish(typeof data.html === 'string' && data.html.length <= chars ? data.html : null);
    };
    const timer = setTimeout(() => finish(null), ms);
    addEventListener('message', hear);
    frame.srcdoc = hostPage(nonce, channel, chars);
    document.body.append(frame);
  });
}
