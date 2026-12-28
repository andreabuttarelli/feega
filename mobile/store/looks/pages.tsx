const CREAM = '#f3eee4';
const INK = '#23201b';
const ORANGE = '#ff5100';

const dataUri = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const FONT = "font-family=\"Helvetica, Arial, sans-serif\"";

const frame = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844"><rect width="390" height="844" fill="${CREAM}"/>${body}</svg>`;

const nav = `<text x="24" y="86" ${FONT} font-size="22" font-weight="700" fill="${INK}">Rye &amp; Co.</text><g fill="${INK}"><rect x="330" y="70" width="36" height="3"/><rect x="330" y="80" width="36" height="3"/><rect x="330" y="90" width="36" height="3"/></g>`;

const loaf = (y: number): string => `<rect x="24" y="${y}" width="342" height="190" rx="22" fill="#e4d6bb"/><ellipse cx="195" cy="${y + 105}" rx="118" ry="58" fill="#b9803d"/><ellipse cx="195" cy="${y + 92}" rx="104" ry="44" fill="#d39a52"/><path d="M130 ${y + 82}q22 -18 34 0M178 ${y + 74}q22 -18 34 0M226 ${y + 82}q22 -18 34 0" stroke="#8a5a22" stroke-width="5" fill="none" stroke-linecap="round"/>`;

export const homeBefore = dataUri(
  frame(`<text x="24" y="116" ${FONT} font-size="26" fill="#6b655a">Fresh bread baked by hand</text>
<text x="24" y="150" ${FONT} font-size="26" fill="#6b655a">every single morning in</text>
<text x="24" y="184" ${FONT} font-size="26" fill="#6b655a">the old town since 1994</text>
<text x="24" y="228" ${FONT} font-size="16" fill="#8b8579">Sourdough, rye and seeded loaves from</text>
<text x="24" y="252" ${FONT} font-size="16" fill="#8b8579">our own oven, ready before you wake up.</text>
${loaf(300)}
<rect x="24" y="760" width="190" height="52" rx="26" fill="#bdb6a8"/><text x="62" y="793" ${FONT} font-size="17" fill="#ffffff">Order now</text>`)
);

export const homeAfter = dataUri(
  frame(`<text x="24" y="92" ${FONT} font-size="52" font-weight="700" letter-spacing="-2.2" fill="${INK}">Fresh bread,</text>
<text x="24" y="142" ${FONT} font-size="52" font-weight="700" letter-spacing="-2.2" fill="${INK}">every morning.</text>
<rect x="24" y="164" width="196" height="54" rx="27" fill="${ORANGE}"/><text x="60" y="198" ${FONT} font-size="19" font-weight="700" fill="#ffffff">Order now</text>
${loaf(250)}
<text x="24" y="500" ${FONT} font-size="16" fill="#6b655a">Sourdough, rye and seeded loaves from our own oven.</text>`)
);

export const PRICING_BUY = { x: 0.06, y: 0.655, w: 0.88, h: 0.085 };

export const pricing = dataUri(
  frame(`${nav}
<text x="24" y="160" ${FONT} font-size="40" font-weight="700" letter-spacing="-1.6" fill="${INK}">Bread club</text>
<rect x="24" y="196" width="342" height="188" rx="22" fill="#e9e1d1"/><text x="48" y="246" ${FONT} font-size="20" font-weight="700" fill="${INK}">One loaf a week</text><text x="48" y="282" ${FONT} font-size="16" fill="#6b655a">Picked up at the shop, any day.</text><text x="48" y="340" ${FONT} font-size="30" font-weight="700" fill="${INK}">24 / month</text>
<rect x="24" y="404" width="342" height="188" rx="22" fill="#e9e1d1"/><text x="48" y="454" ${FONT} font-size="20" font-weight="700" fill="${INK}">Two loaves a week</text><text x="48" y="490" ${FONT} font-size="16" fill="#6b655a">Delivered to your door.</text><text x="48" y="548" ${FONT} font-size="30" font-weight="700" fill="${INK}">42 / month</text>
<rect x="24" y="556" width="342" height="60" rx="30" fill="${ORANGE}"/><text x="150" y="594" ${FONT} font-size="19" font-weight="700" fill="#ffffff">Buy</text>
<rect x="0" y="590" width="390" height="254" fill="#1d1b18"/><text x="24" y="640" ${FONT} font-size="17" font-weight="700" fill="#f2f2f2">We use cookies</text><text x="24" y="668" ${FONT} font-size="14" fill="#cfcfcf">To count visits and remember your choices.</text><rect x="24" y="700" width="150" height="48" rx="24" fill="#f2f2f2"/><text x="62" y="731" ${FONT} font-size="16" font-weight="700" fill="#1d1b18">Accept all</text>`)
);

const club = (buttonFill: string, buttonInk: string): string =>
  dataUri(
    frame(`<text x="24" y="110" ${FONT} font-size="44" font-weight="700" letter-spacing="-1.8" fill="${INK}">Bread club</text>
<text x="24" y="146" ${FONT} font-size="17" fill="#6b655a">A fresh loaf, every week.</text>
<rect x="24" y="180" width="342" height="170" rx="22" fill="#e9e1d1"/><text x="48" y="228" ${FONT} font-size="20" font-weight="700" fill="${INK}">One loaf a week</text><text x="48" y="262" ${FONT} font-size="16" fill="#6b655a">Picked up at the shop, any day.</text><text x="48" y="318" ${FONT} font-size="28" font-weight="700" fill="${INK}">24 / month</text>
<rect x="24" y="378" width="190" height="54" rx="27" fill="${buttonFill}"/><text x="60" y="412" ${FONT} font-size="18" font-weight="700" fill="${buttonInk}">Join the club</text>
<rect x="24" y="470" width="342" height="170" rx="22" fill="#e9e1d1"/><text x="48" y="518" ${FONT} font-size="20" font-weight="700" fill="${INK}">Two loaves a week</text><text x="48" y="552" ${FONT} font-size="16" fill="#6b655a">Delivered to your door.</text><text x="48" y="608" ${FONT} font-size="28" font-weight="700" fill="${INK}">42 / month</text>`)
  );

export const clubBefore = club('#bdb6a8', '#ffffff');
export const clubAfter = club(ORANGE, '#ffffff');
export const CLUB_BUTTON = { x: 0.06, y: 0.445, w: 0.49, h: 0.066 };
export const HOME_HEADLINE = { x: 0.04, y: 0.06, w: 0.92, h: 0.17 };
export const HOME_BUTTON = { x: 0.05, y: 0.19, w: 0.5, h: 0.07 };

export const gifts = dataUri(
  frame(`<text x="24" y="110" ${FONT} font-size="44" font-weight="700" letter-spacing="-1.8" fill="${INK}">Gift cards</text>
<text x="24" y="146" ${FONT} font-size="17" fill="#6b655a">Give someone a month of bread.</text>
<rect x="24" y="190" width="342" height="200" rx="26" fill="${ORANGE}"/><text x="52" y="262" ${FONT} font-size="30" font-weight="700" fill="#ffffff">Rye &amp; Co.</text><text x="52" y="350" ${FONT} font-size="46" font-weight="700" fill="#ffffff">30</text>
<rect x="24" y="420" width="190" height="54" rx="27" fill="${INK}"/><text x="60" y="454" ${FONT} font-size="18" font-weight="700" fill="#ffffff">Buy a card</text>`)
);
