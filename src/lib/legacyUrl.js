/**
 * Turns old `/app/#/...` links into clean ones.
 * @module lib/legacyUrl
 */

/**
 * @param {Location|URL} location
 * @param {string} base Site root, ending in "/".
 * @returns {string|null} The new address, or null if it's already clean.
 */
export function cleanPath({ pathname, search, hash }, base) {
  const isOldApp = [
    `${base}app`,
    `${base}app/`,
    `${base}app/index.html`,
  ].includes(pathname);
  if (!isOldApp) return null;
  // Any other hash (a sign-in token, say) is kept for whoever needs it.
  if (!hash.startsWith('#/')) return `${base}browse${search}${hash}`;
  const route = new URL(hash.slice(1), 'https://placeholder.invalid');
  const path = route.pathname === '/' ? 'browse' : route.pathname.slice(1);
  const query = [search.slice(1), route.search.slice(1)]
    .filter(Boolean)
    .join('&');
  return `${base}${path}${query ? `?${query}` : ''}${route.hash}`;
}

/**
 * Swaps the address without reloading the page.
 *
 * @param {Window} target
 * @param {string} base
 */
export function redirectLegacyUrl(target, base) {
  const next = cleanPath(target.location, base);
  if (next) target.history.replaceState(target.history.state, '', next);
}
