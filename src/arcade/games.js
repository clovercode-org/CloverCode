/**
 * Every game in the Arcade. To add one, add an entry here.
 * The lobby, the game's page and its high scores are built from this list.
 *
 * Each entry has:
 * - `id`: used in the URL, `/arcade/<id>`. Keep it unique.
 * - `projectId`: optional. The original published program for author details, votes and links.
 * - `title`, `author`, `description`, `players`: shown to users.
 * - `controls`: `{ keys, action }`, shown under the game.
 * - `width`, `height`: canvas size in pixels.
 * - `hud(state)`: the text drawn over the game from what `onHud` reports.
 * - `getScores({ userId, signal, offset })`: resolves to `{ best, rank, nextOffset, rows }`,
 *   where rows contain `{ user_id, score, rank }`. `rank` is the signed-in player's
 *   global rank; `nextOffset` is the next page's offset, or null for the last page.
 *   Legacy servers may omit ranks and nextOffset (top scores only).
 *   with `rows` sorted best first. `userId` is undefined for guests.
 * - `startRun({ canvas, userId, onReady, onHud, onEnd, onError })`: returns `{ stop }`.
 *   `onEnd` receives `{ score, saved }`.
 * @module arcade/games
 */
import { supabase } from '../lib/supabase';
import * as twisty from './twisty/twisty';
import { slipstream } from './slipstream/client';

// Set VITE_ARCADE_URL to move to another Arcade server.
const server =
  import.meta.env.VITE_ARCADE_URL || 'https://spektor.taild05e52.ts.net:8443';
const flightServer =
  import.meta.env.VITE_SLIPSTREAM_URL ||
  'https://spektor.taild05e52.ts.net:8443/slipstream/';

export const games = [
  {
    id: 'twisty-road',
    projectId: '5834f83f-c219-4cdc-8f4d-5a262599c782',
    title: 'Twisty Road',
    author: 'Isaac Emerald',
    description: 'Steer a rolling ball along a winding road and collect coins.',
    players: 'Single player',
    controls: { keys: ['A', 'D', '←', '→'], action: 'to steer' },
    width: 1000,
    height: 600,
    hud: ({ score = 0, coins = 0 }) => `Score ${score} · Coins ${coins}`,
    getScores: (options) => twisty.getScores({ ...options, supabase, server }),
    startRun: (options) => twisty.startRun({ ...options, supabase, server }),
  },
  {
    id: 'slipstream',
    projectId: 'f07af588-afde-481e-954f-fc05f150b0eb',
    title: 'SLIPSTREAM',
    author: 'Isaac Emerald',
    players: 'Single player',
    description:
      'Thread the gates, collect gems and dash through seven districts.',
    controls: {
      keys: ['W', 'A', 'S', 'D'],
      action: 'or drag to fly · Space to dash · P to pause',
    },
    width: 900,
    height: 600,
    status: ({ score = 0, gems = 0 }) => `Score ${score} · ${gems} gems`,
    ...slipstream(supabase, flightServer),
  },
];
