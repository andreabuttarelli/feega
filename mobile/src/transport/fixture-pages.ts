export enum Look {
  PricingBefore = 'pricing-before',
  PricingAfter = 'pricing-after',
  HeroBefore = 'hero-before',
  HeroAfter = 'hero-after',
  CheckoutBefore = 'checkout-before',
  CheckoutAfter = 'checkout-after'
}

type Spec = { heading: string; sub: string; buttons: string[]; tint: string };

const SPECS: Record<Look, Spec> = {
  [Look.PricingBefore]: { heading: 'Pricing', sub: 'Pick a plan, then a billing period, then a seat count.', buttons: ['Choose plan', 'Choose period', 'Choose seats'], tint: '#2b2b30' },
  [Look.PricingAfter]: { heading: 'Pricing', sub: 'One slider. One price. One click.', buttons: ['Start for 12 euro'], tint: '#14253d' },
  [Look.HeroBefore]: { heading: 'Design tools for teams', sub: 'A platform to collaborate on design.', buttons: ['Learn more'], tint: '#2b2b30' },
  [Look.HeroAfter]: { heading: 'Design in your codebase', sub: 'Select it. Edit it. It lands in the source.', buttons: ['Install the extension'], tint: '#3a2410' },
  [Look.CheckoutBefore]: { heading: 'Checkout', sub: 'Fill in every field to continue.', buttons: ['Back', 'Next', 'Next', 'Pay'], tint: '#2b2b30' },
  [Look.CheckoutAfter]: { heading: 'Checkout', sub: 'Apple Pay or card. Done.', buttons: ['Pay with Apple Pay'], tint: '#14253d' }
};

const button = (label: string, primary: boolean): string =>
  `<button style="font:600 22px -apple-system,Helvetica,sans-serif;padding:18px 32px;border-radius:12px;border:0;margin:8px;color:#fff;background:${primary ? '#0a84ff' : '#4a4a50'}">${label}</button>`;

export function pageUrl(look: Look): string {
  const spec = SPECS[look];
  const buttons = spec.buttons.map((label, index) => button(label, index === spec.buttons.length - 1)).join('');
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:${spec.tint};color:#fff;font-family:-apple-system,Helvetica,sans-serif;padding:24px;box-sizing:border-box"><h1 style="font-size:56px;letter-spacing:-0.04em;margin:0 0 16px">${spec.heading}</h1><p style="font-size:24px;opacity:.7;margin:0 0 32px;max-width:640px">${spec.sub}</p><div>${buttons}</div></body>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
