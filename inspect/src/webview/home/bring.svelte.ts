export const bringing = $state<{ url: string | null }>({ url: null });

export const openBring = (url = '') => Object.assign(bringing, { url });

export const closeBring = () => Object.assign(bringing, { url: null });
