export const STYLES_FIXTURE = {
  colors: { 'color/primary/500': '#3B82F6', 'Colors/Ink': { r: 0.1, g: 0.1, b: 0.1, a: 1 } },
  typography: [{ name: 'Heading/H1', font_family: 'Inter', font_size: 48, font_weight: 700, line_height: 56 }],
  spacing: { 'spacing/4': 16 },
  border_radius: [{ name: 'radius/md', value: 8 }],
  shadows: [{ name: 'Card', x: 0, y: 4, blur: 12, color: { r: 0, g: 0, b: 0, a: 0.25 } }],
  total_tokens: 6
};

export const VARIABLES_FIXTURE = {
  meta: {
    variableCollections: {
      c1: { name: 'Theme', defaultModeId: 'm1', modes: [{ modeId: 'm1', name: 'Light' }, { modeId: 'm2', name: 'Dark' }] }
    },
    variables: {
      v1: { id: 'v1', name: 'color/surface', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { m1: { r: 1, g: 1, b: 1, a: 1 }, m2: { r: 0.0667, g: 0.0667, b: 0.0667, a: 1 } } },
      v2: { id: 'v2', name: 'color/brand', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { m1: { r: 0.2314, g: 0.5098, b: 0.9647, a: 1 }, m2: { r: 0.2314, g: 0.5098, b: 0.9647, a: 1 } } },
      v3: { id: 'v3', name: 'color/link', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { m1: { type: 'VARIABLE_ALIAS', id: 'v2' }, m2: { type: 'VARIABLE_ALIAS', id: 'v2' } } },
      v4: { id: 'v4', name: 'radius/lg', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { m1: 12, m2: 12 } },
      v5: { id: 'v5', name: 'spacing/2', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { m1: 8, m2: 8 } },
      v6: { id: 'v6', name: 'copy/label', resolvedType: 'STRING', variableCollectionId: 'c1', valuesByMode: { m1: 'Buy', m2: 'Buy' } }
    }
  }
};

export const COMPOSIO_STYLES = {
  colors: [{ name: 'Overlay', value: '#000000', opacity: 0.5, source: 'style', usage_count: 2 }],
  border_radius: [
    { name: 'Card', value: { top_left: 12, top_right: 12, bottom_right: 12, bottom_left: 12 }, source: 'extracted', usage_count: 3 },
    { name: 'Tab', value: { top_left: 8, top_right: 8, bottom_right: 0, bottom_left: 0 }, source: 'extracted', usage_count: 1 }
  ],
  shadows: [
    {
      name: 'Elevated',
      source: 'style',
      usage_count: 1,
      shadows: [
        { type: 'DROP_SHADOW', visible: true, color: { r: 0, g: 0, b: 0, a: 0.1 }, offset: { x: 0, y: 4 }, radius: 12 },
        { type: 'INNER_SHADOW', visible: true, color: { r: 1, g: 1, b: 1, a: 1 }, offset: { x: 0, y: 1 }, radius: 0 },
        { type: 'DROP_SHADOW', visible: false, color: { r: 0, g: 0, b: 0, a: 1 }, offset: { x: 0, y: 0 }, radius: 40 }
      ]
    }
  ],
  spacing: [],
  typography: [],
  sources: { extracted: 3, style: 2, variable: 0 },
  total_tokens: 4
};
