import type { Component } from 'svelte';

export enum Frame {
  Panel = 'panel',
  Dialog = 'dialog'
}

export type ScreenProps = Record<string, any>;

export type Load<P extends ScreenProps> = () => Promise<{ default: Component<P> }>;

export class Screen {
  view = $state.raw<Component<any> | null>(null);
  failed = $state(false);
  #load: Load<any>;

  constructor(load: Load<any>) {
    this.#load = load;
  }

  async open() {
    this.failed = false;
    try {
      this.view ??= (await this.#load()).default;
    } catch {
      this.failed = true;
    }
  }
}
