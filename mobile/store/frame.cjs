const fs = require('node:fs');
const path = require('node:path');

const FONT = path.resolve(__dirname, '../assets/fonts/BdoGrotesk-Medium.ttf');

const TARGETS = {
  phone: { canvas: { width: 1320, height: 2868 }, frameWidth: 1045, top: 430, border: 14, radius: 118, pixel: 11, rows: 13, font: 108, lift: 265, bar: 54, barFont: 17, art: { frameTop: 1360, drawTop: 500, pixel: 19, gap: 70, headTop: 165 } },
  tablet: { canvas: { width: 2064, height: 2752 }, frameWidth: 1700, top: 540, border: 16, radius: 72, pixel: 14, rows: 14, font: 140, lift: 300, bar: 24, barFont: 12, art: { frameTop: 1420, drawTop: 590, pixel: 25, gap: 100, headTop: 240 } }
};

const URI = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;

const statusBar = (target) => {
  const k = target.frameWidth / (target.canvas.width === 1320 ? 440 : 834);
  const h = target.bar * k;
  const f = target.barFont * k;

  return `<div class="bar" style="height:${h}px;padding:0 ${h * 0.55}px;font-size:${f}px"><span>9:41</span><svg height="${f}" viewBox="0 0 66 17" fill="#fff"><rect x="0" y="11" width="3" height="6" rx="1"/><rect x="5" y="8" width="3" height="9" rx="1"/><rect x="10" y="5" width="3" height="12" rx="1"/><rect x="15" y="1" width="3" height="16" rx="1"/><path d="M30 4.5a10 10 0 0 1 14 0l-1.6 1.7a7.6 7.6 0 0 0-10.8 0zM33.4 8a5.2 5.2 0 0 1 7.2 0L37 12.2z"/><rect x="48.5" y="1.5" width="16" height="13" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="50.2" y="3.2" width="12.6" height="9.6" rx="2" fill="#fff"/></svg></div>`;
};

module.exports = { FONT, TARGETS, statusBar, URI };
