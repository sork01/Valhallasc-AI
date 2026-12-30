'use strict';
/* Looping music from an mp3 for Valhalla Rumble. The three scores (title, meadow, Crags) are written in dybase2 and
   played from client/assets/music_*.mp3; this file is the one player they share.
   API: const m = createLoopMusic(ctx, url); m.start(); m.setLevel(0..1, seconds); m.duck(seconds); m.stop();
   m.running tells whether it is meant to be playing, m.loaded whether the file has been decoded.
   The file is fetched and decoded on first use. A song that cannot load is silent, never an error, and is retried on
   the next start(). Each play gets its own fade gain, so a quick stop and start never lets the old run back up.
   A decoded loop is ~30 MB: a score that stays stopped for RELEASE_AFTER seconds gives its buffer back and decodes again on
   its next start (every zone has a day and a night score, so keeping them all held hundreds of MB after a long tour).
   Of the stopped ones only the latest waits that long, for a step back over the border: five lands in two minutes held 240 MB. */
(() => {
  const FADE_IN = 2.5, FADE_OUT = 1.2;
  const releaseAfter = () => (window.__musicReleaseS ?? 60) * 1000;      // tests shorten it
  const outputs = new WeakMap(), waiting = [];      // stopped scores that still hold their buffer, oldest first
  const forget = drop => { const i = waiting.indexOf(drop); if (i >= 0) waiting.splice(i, 1); };
  window.setLoopMusicOutput = (ctx, output) => outputs.set(ctx, output);
  // Letting go is not enough: the browser may take a minute to notice 40 MB of samples nobody plays. They are handed back at once.
  const wipe = b => { try { for (let i = 0; i < b.numberOfChannels; i++) window.giveBack?.(b.getChannelData(i)); } catch (e) { /* an older browser frees it in its own time */ } };
  function createLoopMusic(ctx, url) {
    const master = ctx.createGain(); master.gain.value = 0; master.connect(outputs.get(ctx) || ctx.destination);
    let buffer = null, loading = null, voice = null, running = false, level = 1, duckUntil = 0, gen = 0, unload = 0;

    function load() {
      if (buffer) return Promise.resolve(buffer);
      const g = gen;                                                  // a load that finishes after a release keeps nothing
      if (!loading) loading = fetch(url)
        .then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); })
        .then(data => ctx.decodeAudioData(data))
        .then(b => { if (g === gen) return (buffer = b); wipe(b); return null; })
        .catch(e => { if (g === gen) loading = null; console.warn('music not loaded', e.message || e); return null; });
      return loading;
    }
    const drop = () => { forget(drop); clearTimeout(unload); if (!running) { const old = buffer; gen++; buffer = null; loading = null; if (old) setTimeout(() => wipe(old), (FADE_OUT + 1) * 1000); } };      // (a run still fading out holds the sound itself)
    function play() {
      if (!running || voice || !buffer) return;
      const now = ctx.currentTime, gain = ctx.createGain(), source = ctx.createBufferSource();
      source.buffer = buffer; source.loop = true;
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(1, now + FADE_IN);
      source.connect(gain); gain.connect(master); source.start(now + .05);
      voice = { source, gain };
    }
    function release(v) {
      const now = ctx.currentTime;
      v.gain.gain.cancelScheduledValues(now); v.gain.gain.setValueAtTime(v.gain.gain.value, now); v.gain.gain.linearRampToValueAtTime(0, now + FADE_OUT);
      setTimeout(() => { try { v.source.stop(); } catch (e) { /* already stopped */ } v.gain.disconnect(); try { v.source.disconnect(); v.source.buffer = null; } catch (e) { /* it goes with the node */ } }, (FADE_OUT + .3) * 1000);
    }
    function applyLevel(t, secs) {
      const target = level * (t < duckUntil ? .4 : 1);
      master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(target, t + secs);
    }
    return {
      start() { if (running) return; running = true; clearTimeout(unload); forget(drop); applyLevel(ctx.currentTime, .1); load().then(play); },
      stop() {
        if (!running) return; running = false; if (voice) { release(voice); voice = null; }
        clearTimeout(unload); unload = setTimeout(drop, releaseAfter()); waiting.push(drop); while (waiting.length > 1) waiting[0]();
      },
      setLevel(v, secs = 1.5) { level = v; applyLevel(ctx.currentTime, secs); },
      duck(secs = 2.5) {                                              // dip under a sound effect (the horn)
        if (!running) return; const now = ctx.currentTime; duckUntil = now + secs; applyLevel(now, .15);
        setTimeout(() => applyLevel(ctx.currentTime, 1.2), secs * 1000);
      },
      get running() { return running; },
      get loaded() { return !!buffer; },
      get output() { return master; },                                // the per-track level before the shared master gain
      get duration() { return buffer ? buffer.duration : 0; },
    };
  }
  // Use audio time so suspending a background tab cannot skip the outgoing fade.
  window.createMusicTransition = ctx => {
    let current = null, quietAt = 0;
    return next => {
      const now = ctx.currentTime;
      if (current && current !== next) {
        current.stop(); current = null; quietAt = now + FADE_OUT;
      }
      if (!current && next && now >= quietAt) { current = next; current.start(); }
    };
  };
  window.createLoopMusic = createLoopMusic;
})();
