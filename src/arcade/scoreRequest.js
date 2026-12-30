/** Read-only score requests have a deadline and retry transient network/server failures. */
export async function scoreRequest(url, { signal, headers = {} } = {}) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort(signal.reason);
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers,
        cache: 'no-store',
        redirect: 'error',
        mode: 'cors',
      });
      if (!response.ok) {
        const error = new Error(`Scores unavailable (${response.status}).`);
        error.status = response.status;
        throw error;
      }
      const board = await response.json();
      return board;
    } catch (error) {
      signal?.throwIfAborted();
      if (
        attempt >= 2 ||
        (error.status && error.status < 500 && error.status !== 429)
      )
        throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
}

/** Old servers do not support paging; only send offsets advertised by the response. */
export function scoreUrl(path, base, offset, limit) {
  const url = new URL(path, base);
  if (offset != null) {
    url.searchParams.set('offset', String(offset));
    url.searchParams.set('limit', '25');
  } else if (limit != null) {
    url.searchParams.set('limit', String(limit));
  }
  return url;
}
