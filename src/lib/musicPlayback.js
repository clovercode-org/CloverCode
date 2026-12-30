/** Shared, self-contained installer; serialized into sandboxed HTML/PJS/p5 pages. */
export function installMusicPlayback(target) {
  const settings = new WeakMap();
  let active = null;
  let revision = 0;
  let timer = null;
  let cancelRetry = () => {};
  let removeEnded = () => {};
  const reloadedSources = new WeakSet();
  const clamp = (value) => Math.max(0, Math.min(1, Number(value) || 0));

  function clearPlayback() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    cancelRetry();
    cancelRetry = () => {};
    removeEnded();
    removeEnded = () => {};
    if (active && settings.has(active))
      active.volume = settings.get(active).volume;
  }

  target.playMusic = function (track, options = {}) {
    if (typeof track === 'string') track = target.getMusic(track);
    if (!track || typeof track.play !== 'function')
      throw new TypeError('playMusic expects getMusic(name) or a music name.');
    const previous = settings.get(track) ?? {
      volume: track.volume,
      fadeIn: 0,
      fadeOut: 0,
    };
    const config = {
      volume:
        options.volume === undefined ? previous.volume : clamp(options.volume),
      fadeIn:
        options.fadeIn === undefined
          ? previous.fadeIn
          : Number.isFinite(Number(options.fadeIn))
            ? Math.max(0, Number(options.fadeIn))
            : 0,
      fadeOut:
        options.fadeOut === undefined
          ? previous.fadeOut
          : Number.isFinite(Number(options.fadeOut))
            ? Math.max(0, Number(options.fadeOut))
            : 0,
    };
    settings.set(track, config);
    const ticket = ++revision;
    clearPlayback();
    if (active && active !== track) active.pause();
    active = track;
    // A failed preload remains cached by getMusic(). Clear the browser's media
    // error once before replaying; play() alone cannot recover that element.
    if (track.error && !reloadedSources.has(track)) {
      reloadedSources.add(track);
      track.load();
    }
    track.volume = config.volume;
    if (options.loop !== undefined) track.loop = Boolean(options.loop);
    if (options.restart || track.ended) track.currentTime = 0;
    let fadeStart = track.currentTime;
    let lastPosition = track.currentTime;
    // Set the initial gain before play(), not after its promise resolves: the
    // first audible samples must not briefly play at full volume.
    if (config.fadeIn > 0) track.volume = 0;

    const updateFade = () => {
      if (ticket !== revision || track.paused) return;
      const duration = track.duration;
      const position = track.currentTime;
      // Native looping keeps playback continuous; a backward wrap starts the
      // next fade-in. The media clock also avoids fading while buffering.
      if (position < lastPosition - 0.1) fadeStart = 0;
      lastPosition = position;
      const cap =
        Number.isFinite(duration) && duration > 0 ? duration / 2 : Infinity;
      const fadeIn = Math.min(config.fadeIn, cap);
      const fadeOut = Math.min(config.fadeOut, cap);
      const incoming = fadeIn > 0 ? clamp((position - fadeStart) / fadeIn) : 1;
      const outgoing =
        fadeOut > 0 && Number.isFinite(duration)
          ? clamp((duration - position) / fadeOut)
          : 1;
      track.volume = config.volume * Math.min(incoming, outgoing);
    };
    if (config.fadeIn > 0 || config.fadeOut > 0) {
      updateFade();
      timer = setInterval(updateFade, 50);
      track.addEventListener('timeupdate', updateFade);
    }
    const onEnded = () => {
      if (ticket === revision) clearPlayback();
    };
    track.addEventListener('ended', onEnded);
    removeEnded = () => {
      track.removeEventListener('ended', onEnded);
      track.removeEventListener('timeupdate', updateFade);
    };

    // `paused === false` does not prove playback started: play() may still be
    // pending or have been interrupted during a menu-to-game transition. Always
    // request playback and observe its promise, including on autoplay retries.
    let request;
    try {
      // Keep this synchronous with the user gesture for strict autoplay policies.
      request = track.play();
    } catch (error) {
      request = Promise.reject(error);
    }
    const playback = Promise.resolve(request)
      .then(() => {
        if (ticket === revision) updateFade();
        return track;
      })
      .catch((error) => {
        if (ticket !== revision) return track;
        clearPlayback();
        if (
          (error.name === 'NotSupportedError' || track.error) &&
          !reloadedSources.has(track)
        ) {
          reloadedSources.add(track);
          track.load();
          return target.playMusic(track, { ...options, restart: true });
        }
        if (error.name !== 'NotAllowedError') {
          console.warn(
            'Could not play music (' +
              (track.currentSrc || track.src || 'unknown source') +
              '): ' +
              error.message,
          );
          throw error;
        }
        const retry = () => {
          cancelRetry();
          if (ticket === revision) target.playMusic(track);
        };
        cancelRetry = () => {
          window.removeEventListener('pointerdown', retry, true);
          window.removeEventListener('keydown', retry, true);
        };
        window.addEventListener('pointerdown', retry, true);
        window.addEventListener('keydown', retry, true);
        return track;
      });
    // Existing programs often ignore the return value; callers can still catch
    // the original promise without an unhandled rejection in legacy sketches.
    playback.catch(() => {});
    return playback;
  };

  target.pauseMusic = function (track = active) {
    if (track === active) {
      revision++;
      clearPlayback();
    }
    track?.pause();
  };
  target.stopMusic = function (track = active) {
    target.pauseMusic(track);
    if (track) track.currentTime = 0;
  };
}
