# CloverCode game music

## Uploaded electro collection — AleXZavesa

The generated WAV compositions have been removed and replaced by the four
unmodified MP3s supplied by the project owner:

| Picker name                    | Duration       |
| ------------------------------ | -------------- |
| `electro/alexzavesa-cyberpunk` | 113.76 seconds |
| `electro/alexzavesa-dark`      | 59.61 seconds  |
| `electro/alexzavesa-evgeny`    | 167.50 seconds |
| `electro/alexzavesa-techno`    | 99.34 seconds  |

Credit: **AleXZavesa**, https://pixabay.com/users/alexzavesa-24262182/.
The creator profile also credits Evgeny Bardyuzha on the Rattle collaboration;
the supplied evgeny filename is retained without inventing a verified track URL.
These uploads use the **Pixabay Content License**, not CC0. Standalone
distribution is restricted: review the asset-library use before deployment and
retain the original download/license records. See `licenses/alexzavesa.txt` and
https://pixabay.com/service/license-summary/.

Music is bundled by URL, not embedded. The sound-effect generator no longer
creates music. The game shuffles Cyberpunk, Dark, Evgeny, and Techno during
flight and retains the original `menu/stage-select` theme for the menu. Each
track plays once per shuffled batch, with no immediate repeat across batches.
Rotation uses native `ended` events with `loop: false`; the next track starts
from the beginning with its own fade-in, and the previous track's fade is canceled.

## Playback in HTML, p5.js, and ProcessingJS

```js
var music = getMusic('electro/alexzavesa-cyberpunk');
playMusic(music, { loop: true, volume: 0.4, fadeIn: 1.2, fadeOut: 0.5 });
```

`fadeIn` and `fadeOut` are nonnegative numbers of seconds (default `0`, disabled).
`fadeIn` starts at zero volume before playback, ramps up on start/resume, and
repeats after each native loop wrap. New playlist tracks use their own fade-in.
`fadeOut` fades the final part of a loop or one-shot track. Each fade is capped
at half the track duration. With both enabled, the quieter gain wins if they
overlap. They insert no delay/silent interval and do not crossfade two tracks.
Omitted options retain their previous values; use `fadeIn: 0` or `fadeOut: 0`
to disable a fade. Fade timing follows the audio clock, not the game's draw loop.
`pauseMusic()` cancels fading and pauses; `stopMusic()` also rewinds. Switching
tracks cancels the old fade and starts the new track's fade-in. `playMusic` returns a promise resolving to the audio
element; keep the result of `getMusic` for `.addEventListener('ended', nextTrack)`
when building a playlist with `loop: false`. Do not call playback every frame.

## Existing third-party collection

Eight tracks by **Kistol**, **Juhani Junkala (SubspaceAudio)**, and **Cleyton
Kauffman**, released by their artists under **CC0** on OpenGameArt. These are not
Minecraft recordings. Downloaded audio is unmodified.

| Picker name           | Composition                          | Source                                                | Original file                                              |
| --------------------- | ------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------- |
| `piano/daisy`         | Daisy                                | https://opengameart.org/content/daisy                 | `daisy_0.ogg`                                              |
| `piano/bluebonnet`    | Bluebonnet (looped)                  | https://opengameart.org/content/bluebonnet            | `bluebonnet_in_b_major_looped_0.ogg`                       |
| `piano/forget-me-not` | Forget Me Not (looped)               | https://opengameart.org/content/forget-me-not         | `forget_me_not_in_f_major_looped.ogg`                      |
| `arcade/stage-1`      | Stage 1 — Juhani Junkala             | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 1. Stage 1.ogg`      |
| `arcade/stage-2`      | Stage 2 — Juhani Junkala             | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 2. Stage 2.ogg`      |
| `arcade/boss-fight`   | Boss Fight — Juhani Junkala          | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 3. Boss Fight.ogg`   |
| `menu/stage-select`   | Stage Select — Juhani Junkala        | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 4. Stage Select.ogg` |
| `ambient/exploration` | Exploration Theme — Cleyton Kauffman | https://opengameart.org/content/exploration-theme     | `Exploration Theme/Exploration Theme.ogg`                  |

The four chiptunes are from `Juhani Junkala [Chiptune Adventures] OGG.zip`.
Exploration Theme is from `exploration_theme.zip`. Original license notices are
preserved in `licenses/`. The artist pages and included notices both specify CC0.

Download prefix: `https://opengameart.org/sites/default/files/`.
License: https://creativecommons.org/publicdomain/zero/1.0/

Durations come from the Ogg Vorbis stream's final granule position and sample
rate. Music ships as local assets rather than large embedded base64 strings.
Exported HTML points to absolute CloverCode asset URLs and needs access to that
host. Offline deployments must include the music assets.

Click a track name inside `getMusic("piano/bluebonnet")` to browse and preview.
The picker's Repeat preview button only affects the preview player. In a program,
use `playMusic(track, { loop: true, volume: 0.4 })`, including during initialization.
If the browser blocks autoplay, playback retries on the next click or keypress.
`pauseMusic(track)` retains the position; `playMusic(track)` resumes it.
`stopMusic(track)` pauses and rewinds. Only one background track plays at a time.

Old generated track names remain aliases so existing sketches keep working.
