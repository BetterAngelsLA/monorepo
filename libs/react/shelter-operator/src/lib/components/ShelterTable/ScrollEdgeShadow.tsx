import { mergeCss } from '@monorepo/react/shared';
import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

type TProps = {
  /** The sideways scrolling element. Render the shadow after it. */
  scrollRef: RefObject<HTMLElement | null>;
  className?: string;
};

/**
 * Shadow on the right edge while more content is off-screen to the right.
 *
 * Keeps its own state so scrolling doesn't re-render the scrolled content.
 */
export function ScrollEdgeShadow(props: TProps) {
  const { scrollRef, className } = props;

  const [visible, setVisible] = useState(false);
  // Classic (non-overlay) scrollbars take up room at the edges.
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const [scrollbarHeight, setScrollbarHeight] = useState(0);

  useLayoutEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const checkScroll = () => {
      const { scrollLeft, scrollWidth, clientWidth } = scrollEl;
      setVisible(scrollLeft + clientWidth < scrollWidth - 1);
    };

    // Sizes only change on resize, so scrolling doesn't measure them.
    const measure = () => {
      const { offsetWidth, offsetHeight, clientWidth, clientHeight } = scrollEl;
      // clientLeft and clientTop are the border widths, the same on each side.
      setScrollbarWidth(offsetWidth - clientWidth - 2 * scrollEl.clientLeft);
      setScrollbarHeight(offsetHeight - clientHeight - 2 * scrollEl.clientTop);
      checkScroll();
    };

    measure();
    scrollEl.addEventListener('scroll', checkScroll, { passive: true });

    // The content's width changes when columns are shown or hidden.
    const observer = new ResizeObserver(measure);
    observer.observe(scrollEl);
    if (scrollEl.firstElementChild) {
      observer.observe(scrollEl.firstElementChild);
    }

    return () => {
      scrollEl.removeEventListener('scroll', checkScroll);
      observer.disconnect();
    };
  }, [scrollRef]);

  return (
    <div
      aria-hidden="true"
      data-testid="scroll-edge-shadow"
      className={mergeCss([
        'pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-xl border border-transparent transition-opacity duration-200',
        visible ? 'opacity-100' : 'opacity-0',
        className,
      ])}
    >
      <div
        className="absolute top-0 w-2.5 shadow-[inset_-8px_0_10px_-8px_rgba(30,51,66,0.35)]"
        style={{ right: scrollbarWidth, bottom: scrollbarHeight }}
      />
    </div>
  );
}
