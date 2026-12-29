type Spec = { headline: string; sub: string; button: string; ink: string; paper: string; accent: string };

const pageOf = ({ headline, sub, button, ink, paper, accent }: Spec): string => {
  const html = `<!doctype html><body style="margin:0;height:800px;overflow:hidden;box-sizing:border-box;padding:64px 80px;background:${paper};color:${ink};font-family:-apple-system,Helvetica,sans-serif"><div style="display:flex;justify-content:space-between;font-size:36px;font-weight:700"><span>studio nove</span><span style="opacity:.5">work · shop · contact</span></div><h1 style="font-size:132px;line-height:1;letter-spacing:-0.045em;margin:96px 0 32px;max-width:1100px">${headline}</h1><p style="font-size:44px;margin:0 0 56px;opacity:.65">${sub}</p><span style="display:inline-block;padding:32px 64px;border-radius:999px;font-size:44px;font-weight:700;color:#fff;background:${accent}">${button}</span></body>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
};

export const PAGE_BEFORE = pageOf({ headline: 'Welcome to our website', sub: 'We are a company that does many things.', button: 'Learn more', ink: '#3a3a3a', paper: '#e4e4e4', accent: '#8a8a8a' });

export const PAGE_AFTER = pageOf({ headline: 'Chairs made<br>to last', sub: 'Solid oak, built by hand in Turin.', button: 'Shop chairs', ink: '#161616', paper: '#f4efe6', accent: '#ff5100' });
