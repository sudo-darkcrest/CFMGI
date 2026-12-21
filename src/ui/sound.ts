// Tiny synthesized game sounds (no audio files to download): a referee's
// whistle, a crowd roar for big plays and a groan for turnovers.

let ctx: AudioContext | null = null;
const audio = () => (ctx ??= new AudioContext());

function noise(seconds: number, gainPeak: number, freq: number) {
  const a = audio();
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * seconds), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.6;
  const g = a.createGain();
  const t = a.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gainPeak, t + seconds * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(g).connect(a.destination);
  src.start();
}

export function playSound(kind: 'whistle' | 'cheer' | 'groan') {
  try {
    const a = audio();
    if (kind === 'whistle') {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(2900, t); o.frequency.linearRampToValueAtTime(3200, t + 0.35);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g).connect(a.destination); o.start(); o.stop(t + 0.45);
    } else if (kind === 'cheer') noise(2.2, 0.25, 1200);
    else noise(1.2, 0.12, 300);
  } catch { /* audio not available */ }
}
