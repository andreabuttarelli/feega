export type FigmaColor = { r: number; g: number; b: number; a?: number };

export type FigmaAlias = { type: string; id: string };

export type FigmaPaint = {
  type: string;
  visible?: boolean;
  isMask?: boolean;
  color?: FigmaColor;
  imageRef?: string;
  opacity?: number;
  boundVariables?: { color?: FigmaAlias };
  gradientStops?: { position: number; color: FigmaColor }[];
  gradientHandlePositions?: { x: number; y: number }[];
};

export type FigmaEffect = { type: string; visible?: boolean; color?: FigmaColor; offset?: { x: number; y: number }; radius?: number; spread?: number };

export type FigmaTextStyle = {
  fontFamily?: string;
  fontWeight?: number;
  fontSize?: number;
  lineHeightPx?: number;
  letterSpacing?: number;
  textAlignHorizontal?: string;
  textCase?: string;
};

export type FigmaPropertyDefinition = { type: string; defaultValue?: string | boolean; variantOptions?: string[] };

export type FigmaPropertyValue = { type: string; value: string | boolean };

export type FigmaNode = {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  isMask?: boolean;
  children?: FigmaNode[];
  characters?: string;
  layoutMode?: string;
  layoutSizingHorizontal?: string;
  layoutSizingVertical?: string;
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  itemSpacing?: number;
  counterAxisSpacing?: number;
  layoutWrap?: string;
  gridColumnCount?: number;
  gridRowCount?: number;
  gridRowGap?: number;
  gridColumnGap?: number;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  cornerRadius?: number;
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  strokeWeight?: number;
  strokeCap?: string;
  strokeCenterline?: boolean;
  strokeAlign?: string;
  strokeDashes?: number[];
  strokeJoin?: string;
  individualStrokeWeights?: { top?: number; right?: number; bottom?: number; left?: number };
  rectangleCornerRadii?: number[];
  effects?: FigmaEffect[];
  opacity?: number;
  style?: FigmaTextStyle;
  characterStyleOverrides?: number[];
  styleOverrideTable?: Record<string, FigmaTextStyle & { fills?: FigmaPaint[] }>;
  fillGeometry?: { path: string; windingRule?: string }[];
  strokeGeometry?: { path: string; windingRule?: string }[];
  size?: { x: number; y: number };
  relativeTransform?: number[][];
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number };
  componentId?: string;
  componentProperties?: Record<string, FigmaPropertyValue>;
  componentPropertyDefinitions?: Record<string, FigmaPropertyDefinition>;
  componentPropertyReferences?: Record<string, string>;
  boundVariables?: Record<string, FigmaAlias | FigmaAlias[]>;
  styles?: Record<string, string>;
};

export type FigmaFile = {
  document: FigmaNode;
  components?: Record<string, { key?: string; name: string; description?: string; componentSetId?: string }>;
  componentSets?: Record<string, { key?: string; name: string; description?: string }>;
  styles?: Record<string, { name: string; styleType: string }>;
};

export type VariableNames = Record<string, string>;
