import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCommentAuthor } from '../src/lib/comment-author.js';

test('hover cards refresh the V2 total even when profile details are cached', async () => {
  let reads = 0;
  const cache = {};
  const db = {
    from(table) {
      assert.equal(table, 'profiles');
      return this;
    },
    select() {
      return this;
    },
    eq(field, id) {
      assert.equal(field, 'id');
      assert.equal(id, 'author');
      return this;
    },
    async maybeSingle() {
      reads++;
      return { data: { username: 'Creator' } };
    },
  };
  const load = (count) =>
    loadCommentAuthor(cache, 'author', db, async (path) => {
      assert.equal(path, '/api/v2/profiles/author/subscription');
      if (count == null) throw Error('Unavailable');
      return { subscriberCount: count };
    });
  assert.equal((await load(40)).subscriberCount, 40);
  assert.equal((await load(41)).subscriberCount, 41);
  assert.equal((await load(null)).subscriberCount, null);
  assert.equal((await load(0)).subscriberCount, 0);
  assert.equal(reads, 1);
});
