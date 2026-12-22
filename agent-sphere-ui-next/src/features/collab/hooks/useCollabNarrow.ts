import { useEffect, useRef, useState } from 'react';
import { COLLAB_LAYOUT } from '../constants';

export function useCollabNarrow() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const update = (width: number) => {
      setNarrow(width <= COLLAB_LAYOUT.NARROW_BREAKPOINT);
    };
    update(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') {
      const onResize = () => update(element.getBoundingClientRect().width);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { shellRef: ref, narrow };
}
