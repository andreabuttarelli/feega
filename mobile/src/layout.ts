export enum Column {
  Form = 560,
  List = 720,
  Grid = 1080
}

export const PANEL_FROM = 700;

export const panelWanted = (width: number): boolean => width >= PANEL_FROM;
