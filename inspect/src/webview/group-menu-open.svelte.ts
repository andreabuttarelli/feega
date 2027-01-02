export const groupMenuOpen = $state<{ n: number; add: boolean }>({ n: 0, add: false });

export const askGroupMenu = (add = false) => {
  groupMenuOpen.n += 1;
  groupMenuOpen.add = add;
};
