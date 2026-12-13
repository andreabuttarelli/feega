export enum LeftTab {
  Layers = 'layers',
  Pages = 'pages',
  Components = 'components',
  Comments = 'comments'
}

export enum Tab {
  Properties = 'properties'
}

export const TAB_LABEL: Record<Tab, string> = {
  [Tab.Properties]: 'Style'
};

export const DEFAULT_TAB = Tab.Properties;


export enum CanvasKind {
  Pages = 'pages',
  Components = 'components'
}

export enum ElementTab {
  Style = 'style',
  Issues = 'issues'
}
