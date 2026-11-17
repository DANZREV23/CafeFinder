import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Ensures every page visit and route transition across the entire application
 * starts cleanly from the top of the viewport (0, 0), while respecting
 * explicit in-page hash anchors when present.
 */
export function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;

    const scrollWindowToTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      if (document.documentElement) {
        document.documentElement.scrollTop = 0;
      }
      if (document.body) {
        document.body.scrollTop = 0;
      }
    };

    if (hash) {
      const targetId = decodeURIComponent(hash.slice(1));
      const frameId = window.requestAnimationFrame(() => {
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          scrollWindowToTop();
        }
      });
      return () => window.cancelAnimationFrame(frameId);
    }

    scrollWindowToTop();
    const frameId = window.requestAnimationFrame(scrollWindowToTop);
    const timeoutId = window.setTimeout(scrollWindowToTop, 60);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [pathname, search, hash, key]);

  return null;
}
