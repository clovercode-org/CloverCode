import {
  programSoundSources,
  programSoundFileSources,
} from './programSounds.js';
import { programMusicSources } from './programMusic.js';
import { installMusicPlayback } from './musicPlayback.js';

/** Install bundled audio helpers before an HTML project's own scripts execute. */
export function programAudioScript(
  origin,
  baseUrl,
  { inlineSounds = true } = {},
) {
  const base = new URL(baseUrl, origin);
  const absolute = (sources) =>
    Object.fromEntries(
      Object.entries(sources).map(([name, src]) => [
        name,
        new URL(src, base).href,
      ]),
    );
  const sounds = JSON.stringify(
    absolute(inlineSounds ? programSoundSources : programSoundFileSources),
  ).replace(/</g, '\\u003c');
  const music = JSON.stringify(absolute(programMusicSources)).replace(
    /</g,
    '\\u003c',
  );
  return `<script>(() => {
    const sounds = ${sounds}, tracks = ${music};
    const soundCache = new Map(), musicCache = new Map();
    const volume = value => Math.max(0, Math.min(1, Number(value) || 0));
    function get(source, sources, cache, kind) {
      const name = String(source).replace(/\\.(wav|mp3|ogg)$/i, '');
      if (!Object.hasOwn(sources, name)) throw new Error('Unknown bundled ' + kind + ': ' + source);
      if (!cache.has(name)) {
        const audio = new Audio(sources[name]);
        audio.audio = audio;
        cache.set(name, audio);
      }
      return cache.get(name);
    }
    window.getSound = name => get(name, sounds, soundCache, 'sound');
    window.getMusic = name => get(name, tracks, musicCache, 'music');
    window.playSound = (sound, level = 1) => {
      if (typeof sound === 'string') sound = getSound(sound);
      sound.volume = volume(level);
      sound.currentTime = 0;
      return sound.play().catch(error => { console.warn('Could not play sound: ' + error.message); });
    };
    (${installMusicPlayback.toString()})(window);
  })();</script>`;
}
