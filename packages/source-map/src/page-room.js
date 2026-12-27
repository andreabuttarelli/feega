export const ROOM = 'feega:room';
const ROOM_ID = 'feega-room';

export function makeRoom(doc, px) {
  const known = doc.getElementById(ROOM_ID);
  if (!px) {
    known?.remove();
    return;
  }

  const style = known ?? doc.head.appendChild(doc.createElement('style'));
  style.id = ROOM_ID;
  style.textContent = `html::after{content:"";display:block;height:${Math.round(px)}px}`;
}
