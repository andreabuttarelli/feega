import { useEffect, useState } from 'react';
import { appleAvailable } from './apple';

export function useApple() {
  const [apple, setApple] = useState(false);

  useEffect(() => {
    appleAvailable().then(setApple, () => setApple(false));
  }, []);

  return apple;
}
