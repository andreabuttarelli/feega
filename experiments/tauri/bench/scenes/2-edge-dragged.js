const edge = q('[data-testid="chat-divider"]');
const before = width();
let held = 'yes';
edge.setPointerCapture = () => { held = 'stubbed'; };
fire(edge, 'pointerdown', before, 400);
for (let x = before; x > 360; x -= 20) { fire(edge, 'pointermove', x, 400); await wait(16); }
fire(edge, 'pointerup', 360, 400);
await wait(500);
await scene({ step: 'edge', before, after: width(), held });
