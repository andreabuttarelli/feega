export type Source = { readonly key: string; readonly label: string; readonly url: string };

export const SOURCES: Readonly<Record<string, Source>> = {
  S1: { key: 'S1', label: 'Anti AI slop ban list', url: 'https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list' },
  S2: { key: 'S2', label: '12 built with AI signals', url: 'https://www.utsubo.com/blog/built-with-ai-trust-signals-2026' },
  S3: { key: 'S3', label: 'ai-design-tells', url: 'https://pypi.org/project/ai-design-tells/' },
  S4: { key: 'S4', label: 'Fix the AI-generated look', url: 'https://dev.to/alanwest/how-to-fix-the-ai-generated-look-in-your-frontend-1ahh' },
  S5: { key: 'S5', label: 'Spot the slop', url: 'https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c' },
  S6: { key: 'S6', label: 'Users can tell', url: 'https://dev.to/olehvolos/users-can-tell-when-your-ui-was-ai-generated-and-they-dont-like-it-33kn' },
  S7: { key: 'S7', label: 'Vibe coded sites look the same', url: 'https://codemyspec.com/blog/vibe-coded-websites-look-the-same' },
  S8: { key: 'S8', label: '100 vibe-coded sites analysed', url: 'https://dev.to/kaplich/i-analyzed-100-vibe-coded-websites-and-found-these-common-mistakes-5275' },
  S10: { key: 'S10', label: 'Preventing design system drift', url: 'https://www.figma.com/blog/how-to-prevent-drift-in-your-design-system/' },
  S13: { key: 'S13', label: "Blame Tailwind's indigo-500", url: 'https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p' }
};
