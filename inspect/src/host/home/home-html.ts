const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data:", "connect-src 'self'"].join('; ');

export const HOME_STYLES = ['tokens.css', 'fonts.css', 'tab-bar.css', 'style.css', 'web.css'];

export const homeHtml = () => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${HOME_STYLES.map((name) => `<link rel="stylesheet" href="/home/${name}">`).join('\n')}
<title>Feega</title>
</head>
<body>
<header id="bar" class="tab-bar"></header>
<main id="main"></main>
<script src="/home/home.js"></script>
</body>
</html>`;
