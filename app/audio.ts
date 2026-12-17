// Keep the original numeric IDs so previously saved scene choices still work.
// Gains compensate for different source levels, with a compressor for transients.
export const recordings = [
  ["rain-on-window", 0.85],
  ["thunder", 1.4],
  ["crickets", 14],
  ["campfire", 13],
  ["droplets", 5.5],
  ["waves", 8],
  ["howling-wind", 1.6],
  ["walk-in-snow", 2],
  ["birds", 1.05],
  ["river", 3.6],
  ["seagulls", 2.4],
  ["rowing-boat", 2.2],
] as const;

export function ambience(onError: () => void) {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  master.connect(limiter).connect(ctx.destination);

  function start(mode: number) {
    const [name, trim] = recordings[mode];
    const media = new Audio();
    media.loop = true;
    media.src = `/ambience/${name}.mp3`;
    const source = ctx.createMediaElementSource(media);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(master);
    function dispose() {
      media.onerror = null;
      media.pause();
      media.removeAttribute("src");
      media.load();
      source.disconnect();
      gain.disconnect();
    }
    return { media, gain, mode, trim, dispose };
  }
  type Track = ReturnType<typeof start>;
  let current: Track | undefined;
  let pending: Track | undefined;
  let pause: ReturnType<typeof setTimeout> | undefined;
  const fading = new Set<Track>();
  function retire(track: Track) {
    track.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.065);
    fading.add(track);
    setTimeout(() => {
      if (fading.delete(track)) track.dispose();
    }, 400);
  }
  function fail(track: Track) {
    if (track !== pending && track !== current) return;
    if (track === pending) pending = undefined;
    if (track === current) current = undefined;
    track.dispose();
    onError();
  }
  return {
    play(level: number, mode: number) {
      clearTimeout(pause);
      master.gain.setTargetAtTime(level / 100, ctx.currentTime, 0.05);
      if (pending && (!level || pending.mode !== mode)) {
        const stale = pending;
        pending = undefined;
        stale.dispose();
      }
      if (!level) {
        pause = setTimeout(() => current?.media.pause(), 320);
        return;
      }
      void ctx.resume().catch(onError);
      if (pending) return;
      if (current?.mode === mode) {
        const track = current;
        if (track.media.paused) void track.media.play().catch(() => fail(track));
        return;
      }
      const next = start(mode);
      pending = next;
      next.media.onerror = () => fail(next);
      void next.media.play().then(
        () => {
          if (pending !== next) return;
          if (current) retire(current);
          current = next;
          pending = undefined;
          next.gain.gain.setTargetAtTime(next.trim, ctx.currentTime, 0.075);
        },
        () => fail(next),
      );
    },
    close() {
      clearTimeout(pause);
      const tracks = [pending, current, ...fading];
      pending = current = undefined;
      fading.clear();
      for (const track of tracks) track?.dispose();
      void ctx.close();
    },
  };
}
