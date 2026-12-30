/** Share profile reads between comments. Subscriber totals can change while the discussion is open. */
export async function loadCommentAuthor(cache, id, supabase, getSubscription) {
  cache[id] ??= supabase
    .from('profiles')
    .select('username,bio')
    .eq('id', id)
    .maybeSingle()
    .then(({ data, error }) => {
      if (error || !data) {
        delete cache[id];
        throw error ?? new Error('Profile unavailable');
      }
      return data;
    });
  const [details, subscription] = await Promise.all([
    cache[id],
    getSubscription(
      `/api/v2/profiles/${encodeURIComponent(id)}/subscription`,
    ).catch(() => null),
  ]);
  return {
    ...details,
    id,
    subscriberCount: subscription?.subscriberCount ?? null,
  };
}
