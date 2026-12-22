import { NOBODY, type FollowState } from './follow';

let state = $state.raw<FollowState>(NOBODY);

export const follows = {
  get state() {
    return state;
  },
  set state(next: FollowState) {
    state = next;
  }
};
