export const DESIGN_LOOP_PROMPT = 'feega_design_loop';

export const MAX_ROUNDS = 3;

export const DESIGN_LOOP = `Improve a page with Feega by looking at it, not by guessing. Work in a variant so the real files stay untouched.

1. feega_design_brief: read the tokens, type scale, breakpoints and DESIGN.md. Reuse them; do not invent new values.
2. feega_variant_create for the page, then edit by writing files into it with feega_variant_write.
3. feega_look on desktop, then on phone. Read the screenshot and the outline.
4. feega_check on the route with the variant. Fix every error before polishing.
5. Critique against this checklist: hierarchy (one clear first read), spacing rhythm (a few repeated steps), contrast (the outline flags low contrast), alignment (shared edges), mobile (nothing sticks out or is cut), consistency with the tokens from the brief.
6. Edit the variant to fix the worst problem, then go back to step 3. Run at most ${MAX_ROUNDS} rounds, then stop even if the page is not perfect.
7. feega_compare the base and the variant, and tell the human what changed and why.

Leave the variant for the human to review and apply. Never call feega_variant_apply yourself.`;
