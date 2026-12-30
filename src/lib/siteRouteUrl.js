/** Absolute site-relative clean route, respecting root and subpath deployments. */
export function siteRouteUrl(route, base = import.meta.env.BASE_URL) {
  return `${base.replace(/\/?$/, '/')}${route.replace(/^\/+/, '')}`;
}
