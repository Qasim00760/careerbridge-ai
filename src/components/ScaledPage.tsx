import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const PAGE_WIDTH = 794;

/** Shows the fixed-width A4 page scaled down to fit narrow screens, without changing its layout. */
export default function ScaledPage({ children, id }: { children: ReactNode; id?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const s = Math.min(1, outer.current.clientWidth / PAGE_WIDTH);
      setScale(s);
      setHeight(inner.current.offsetHeight * s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="scaled" ref={outer} style={{ height }}>
      <div className="scaled-inner" id={id} ref={inner} style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
