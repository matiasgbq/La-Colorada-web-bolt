type Recognition = {
  lang: string;
  start(): void;
  abort(): void;
  onstart(): void;
  onresult(event: { results: { 0: { 0: { transcript: string } } } }): void;
  onend(): void;
  onerror(): void;
};
export type Engine = new () => Recognition;

// Frequency in Hz, onset and duration in seconds. Leave space after the receipt tone.
const notes = {
  listening: [[523, 0, .085], [698, .075, .13]],
  received: [[494, 0, .105]],
  ready: [[659, .19, .13], [988, .30, .22]],
  clarify: [[392, .19, .16]],
  failed: [[392, 0, .16]],
};

export function voiceFeedback() {
  let context: AudioContext | undefined;
  function unlock() {
    try {
      context ??= new AudioContext();
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch { /* Audio is optional, including on browsers with restricted playback. */ }
  }
  function play(cue: keyof typeof notes) {
    const ctx = context;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      for (const [hz, offset, duration] of notes[cue]) {
        const start = now + offset;
        const wave = ctx.createOscillator();
        const gain = ctx.createGain();
        wave.frequency.value = hz;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(.085, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
        wave.connect(gain);
        gain.connect(ctx.destination);
        wave.start(start);
        wave.stop(start + duration + .01);
      }
    } catch { /* Keep speech and visual feedback working if audio is interrupted. */ }
  }
  function close() {
    void context?.close().catch(() => {});
    context = undefined;
  }
  return { unlock, play, close };
}

export function startDictation(Speech: Engine, callbacks: {
  listening(): void;
  review(input: string): boolean;
  failed(): void;
  play(cue: keyof typeof notes): void;
}) {
  const voice = new Speech();
  let active = true;
  voice.lang = 'es-AR';
  voice.onstart = () => {
    if (!active) return;
    callbacks.listening();
    callbacks.play('listening');
  };
  voice.onresult = event => {
    if (!active) return;
    const input = event.results[0][0].transcript.trim();
    if (!input) return voice.onerror();
    active = false;
    callbacks.play('received');
    callbacks.play(callbacks.review(input) ? 'ready' : 'clarify');
  };
  voice.onerror = voice.onend = () => {
    if (!active) return;
    active = false;
    callbacks.failed();
    callbacks.play('failed');
  };
  voice.start();
  return () => {
    if (!active) return;
    active = false;
    voice.abort();
  };
}
