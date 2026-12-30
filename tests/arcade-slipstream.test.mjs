import assert from 'node:assert/strict';
import test from 'node:test';
import { slipstream } from '../src/arcade/slipstream/client.js';
import { scoreUrl } from '../src/arcade/scoreRequest.js';

test('Arcade score requests show the top 10 scores', () => {
  assert.equal(
    scoreUrl('/scores', 'https://arcade.example', null, 10).href,
    'https://arcade.example/scores?limit=10',
  );
});

test('SLIPSTREAM keeps the game path on a shared Arcade host', async (t) => {
  const session = { user: { id: 'player' }, access_token: 'fixture' };
  const auth = {
    async getSession() {
      return { data: { session } };
    },
  };
  const base = 'https://arcade.example/slipstream';
  const game = slipstream({ auth }, base);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([
      url.href,
      options.method ?? 'GET',
      options.headers.Authorization,
    ]);
    return Response.json({});
  });
  assert.equal(game.cover, base + '/cover.webp');
  await game.getScores({});
  await game.getPilot({ userId: 'player' });
  await game.equip({ userId: 'player', ship: 1 });
  assert.deepEqual(calls, [
    [base + '/scores', 'GET', undefined],
    [base + '/pilot', 'GET', 'Bearer fixture'],
    [base + '/ship', 'POST', 'Bearer fixture'],
  ]);
});
