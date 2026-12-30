# Arcade score paging

The frontend accepts the existing `GET /scores` and `GET /slipstream/scores`
responses (`rows` and `best`). Those legacy responses expose only the top five
or ten players; they cannot provide a global rank for an unlisted player.

To enable the full leaderboard, both Arcade servers need to return:

```json
{
  "rows": [{ "user_id": "player-id", "score": 1200, "rank": 1 }],
  "best": 300,
  "rank": 83,
  "nextOffset": 25
}
```

- Initial requests have no query parameters, for compatibility with old servers.
- Subsequent requests use `?offset=25&limit=25` on the same endpoint.
- `nextOffset` is a positive integer for the next page, or `null` on the last page.
- `best` and top-level `rank` describe the authenticated player across the entire
  leaderboard, independently of the requested page. Both are null for guests or
  players with no score.
- Return one best score per player, sorted by score descending with a stable
  user-ID tie breaker. Calculate global row ranks before applying pagination.
- If tied scores share a rank, apply the same ranking rule to row and viewer ranks.
- Pagination must be bounded and validated server-side. These are read-only
  endpoints; existing score submission and game authentication remain unchanged.

The frontend appends pages near the bottom of the list, retains loaded scores if
a refresh fails, and offers retry buttons. It only sends paging parameters when
the server supplies `nextOffset`, so old deployments keep working.

The Arcade server source is not included in this repository. Deploying the
frontend alone will not remove the existing server-side score cap.