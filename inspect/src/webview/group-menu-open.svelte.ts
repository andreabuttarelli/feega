const MENU_X_PX = 24;

export const groupMenuOpen = $state<{ n: number; add: boolean; x: number }>({ n: 0, add: false, x: MENU_X_PX });

export const askGroupMenu = (add = false, x = MENU_X_PX) => {
  groupMenuOpen.n += 1;
  groupMenuOpen.add = add;
  groupMenuOpen.x = x;
};
