import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { pageTitle } from '../lib/pageTitles';

/** Route defaults reset stale titles; async entity headings supply program/user names. */
export default function RouteDocumentTitle() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    document.title = pageTitle(pathname);
    const update = () => {
      const heading = document.querySelector(
        'main .project-title-row h1, main h1',
      );
      const title = pageTitle(
        pathname,
        heading?.dataset.pageTitle || heading?.textContent?.trim() || '',
      );
      if (document.title !== title) document.title = title;
    };
    const observer = new MutationObserver(update);
    const content = document.querySelector('.page-content');
    if (content)
      observer.observe(content, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-page-title'],
      });
    update();
    return () => observer.disconnect();
  }, [pathname]);
  return null;
}
