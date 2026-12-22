// Menu music: original marching-band style tunes synthesized with Web Audio (no audio files, works offline).
// Brass melody, tuba oom-pah bass, snare and bass drum. Starts after the first tap or click (browser rule).

type Note = [beat: number, midi: number, beats: number];
interface Tune { name: string; bpm: number; root: number; chords: number[][]; melody: Note[] }

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** a chord from a scale degree (0 = I) as semitones above the key root */
const triad = (deg: number) => [0, 2, 4].map(i => { const d = deg + i; return MAJOR[d % 7] + 12 * Math.floor(d / 7); });

/** a melody line that walks the chord tones with a set rhythm, for the second and third tunes */
function walk(root: number, degrees: number[], rhythm: number[][], seed: number): Note[] {
  const out: Note[] = [];
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  degrees.forEach((deg, bar) => {
    const tones = triad(deg).map(x => root + 12 + x);
    const pattern = rhythm[bar % rhythm.length];
    let t = 0, k = Math.floor(rnd() * 3);
    for (const d of pattern) {
      const up = rnd() < 0.6 ? 1 : -1;
      k = (k + up + 3) % 3;
      const octave = rnd() < 0.25 ? 12 : 0;
      out.push([bar * 4 + t, tones[k] + octave, d]);
      t += d;
    }
  });
  return out;
}

const TUNES: Tune[] = [
  {
    name: 'Fight song', bpm: 116, root: 58, chords: [0, 0, 3, 0, 4, 4, 0, 0].map(triad),
    melody: [[0, 70, 1], [1, 74, 1], [2, 77, 1.5], [3.5, 79, 0.5], [4, 77, 1], [5, 74, 1], [6, 70, 2],
      [8, 75, 1], [9, 79, 1], [10, 82, 1.5], [11.5, 81, 0.5], [12, 79, 1], [13, 77, 1], [14, 74, 2],
      [16, 77, 1], [17, 81, 1], [18, 84, 1.5], [19.5, 82, 0.5], [20, 81, 1], [21, 79, 1], [22, 77, 2],
      [24, 82, 1], [25, 77, 0.5], [25.5, 79, 0.5], [26, 81, 1], [27, 82, 1], [28, 86, 1.5], [29.5, 82, 0.5], [30, 82, 2]],
  },
  { name: 'Pregame', bpm: 104, root: 55, chords: [0, 5, 3, 4, 0, 5, 3, 4].map(triad),
    melody: walk(55, [0, 5, 3, 4, 0, 5, 3, 4], [[1, 1, 1, 1], [1.5, 0.5, 2], [1, 0.5, 0.5, 2], [2, 1, 1]], 7) },
  { name: 'Homecoming', bpm: 126, root: 60, chords: [0, 3, 4, 3, 0, 3, 4, 0].map(triad),
    melody: walk(60, [0, 3, 4, 3, 0, 3, 4, 0], [[0.5, 0.5, 1, 1, 1], [1, 1, 2], [0.5, 0.5, 0.5, 0.5, 2], [1.5, 0.5, 1, 1]], 21) },
];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: number | undefined;
let wanted = false;
let tune = 0, loops = 0, nextBeat = 0, startAt = 0;
let noiseBuf: AudioBuffer | null = null;

function setup() {
  if (ctx) return ctx;
  ctx = new AudioContext();
  const comp = ctx.createDynamicsCompressor();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function brass(t: number, m: number, dur: number) {
  const a = ctx!, g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2400, t + 0.06); f.frequency.exponentialRampToValueAtTime(1200, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.04); g.gain.setValueAtTime(0.13, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
  for (const det of [-6, 6]) { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.1); }
  f.connect(g).connect(master!);
}
function tuba(t: number, m: number, dur: number) {
  const a = ctx!, o = a.createOscillator(), g = a.createGain();
  o.type = 'triangle'; o.frequency.value = hz(m);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!); o.start(t); o.stop(t + dur + 0.05);
}
function drum(t: number, kind: 'snare' | 'kick' | 'crash', accent = 1) {
  const a = ctx!;
  if (kind === 'kick') {
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(master!); o.start(t); o.stop(t + 0.25);
    return;
  }
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = kind === 'crash' ? 5000 : 1800;
  const len = kind === 'crash' ? 1.4 : 0.09;
  g.gain.setValueAtTime((kind === 'crash' ? 0.12 : 0.11) * accent, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(master!); src.start(t); src.stop(t + len + 0.05);
}

/** schedule one beat of the current tune */
function beat(b: number, t: number, spb: number) {
  const T = TUNES[tune];
  const bar = Math.floor(b / 4) % T.chords.length, inBar = b % 4;
  const chord = T.chords[bar];
  // oom-pah: root on 1 and 3, fifth on 2 and 4 (an octave below the melody)
  tuba(t, T.root - 12 + (inBar % 2 === 0 ? chord[0] : chord[2] - 12 + (chord[2] < 7 ? 12 : 0)), spb * 0.6);
  drum(t, inBar % 2 === 0 ? 'kick' : 'snare', inBar === 0 ? 1.3 : 1);
  drum(t + spb / 2, 'snare', 0.5);
  if (inBar === 3) { drum(t + spb * 0.75, 'snare', 0.4); }
  if (b === 0) drum(t, 'crash');
  for (const [nb, m, d] of T.melody) if (nb >= b && nb < b + 1) brass(t + (nb - b) * spb, m, d * spb * 0.92);
}

function tick() {
  if (!ctx) return;
  const T = TUNES[tune];
  const spb = 60 / T.bpm, total = T.chords.length * 4;
  while (startAt + nextBeat * spb < ctx.currentTime + 0.25) {
    beat(nextBeat, startAt + nextBeat * spb, spb);
    nextBeat++;
    if (nextBeat >= total) {
      startAt += total * spb; nextBeat = 0; loops++;
      // a short breath between tunes, then the next one
      if (loops >= 2) { loops = 0; tune = (tune + 1) % TUNES.length; startAt += 1.5; }
    }
  }
}

function begin() {
  const a = setup();
  void a.resume();
  if (timer !== undefined) return;
  startAt = a.currentTime + 0.1; nextBeat = 0; loops = 0;
  master!.gain.cancelScheduledValues(a.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, a.currentTime);
  master!.gain.linearRampToValueAtTime(0.09, a.currentTime + 1.5);
  timer = window.setInterval(tick, 100);
  tick();
}

function end() {
  if (timer === undefined || !ctx) return;
  const a = ctx;
  master!.gain.cancelScheduledValues(a.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, a.currentTime);
  master!.gain.linearRampToValueAtTime(0, a.currentTime + 0.6);
  window.clearInterval(timer); timer = undefined;
}

// browsers only allow sound after the player taps or clicks something
let unlocked = false;
function unlock() {
  unlocked = true;
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
  if (wanted) begin();
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

/** Turn the menu music on or off (fades). */
export function setMusic(on: boolean) {
  wanted = on;
  if (!on) end();
  else if (unlocked) begin();
}

/** The music preference outside a career (title screen), remembered on this device. */
export const musicPref = () => (typeof localStorage === 'undefined' ? true : localStorage.getItem('gd-music') !== 'off');
export const saveMusicPref = (on: boolean) => { try { localStorage.setItem('gd-music', on ? 'on' : 'off'); } catch { /* private mode */ } };
