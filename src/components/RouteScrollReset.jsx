import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Reset page scroll for real route changes, not notification overlays. */
export default function RouteScrollReset({ pathname }) {
  const location = useLocation();
  const page = pathname ?? location.pathname;
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [page]);
  return null;
}
