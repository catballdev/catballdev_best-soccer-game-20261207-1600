export function createAudioEngine() {
  let context = null;
  let master = null;
  let ambienceGain = null;
  let ambienceSource = null;
  let started = false;
  let muted = false;

  function makeContext() {
    if (context) return context;
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return null;
    context = new Context();
    master = context.createGain();
    master.gain.value = 0.34;
    master.connect(context.destination);
    return context;
  }

  async function start() {
    const audio = makeContext();
    if (!audio) return false;
    if (audio.state === 'suspended') await audio.resume();
    if (!started) {
      started = true;
      startAmbientBed();
    }
    return true;
  }

  function startAmbientBed() {
    if (!context || ambienceSource) return;
    const buffer = createNoiseBuffer(context, 3.2);
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = 560;
    filter.Q.value = 0.5;
    gain.gain.value = 0.0001;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    ambienceSource = source;
    ambienceGain = gain.gain;
  }

  function play(event, strength = 1) {
    if (!started || !context || muted) return;
    if (event === 'kick') playKick(strength);
    else if (event === 'pass') playPass(strength);
    else if (event === 'goal') playCheer();
    else if (event === 'start') playWhistle(false);
    else if (event === 'end') playWhistle(true);
  }

  function playKick(strength) {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(118 + strength * 30, now);
    oscillator.frequency.exponentialRampToValueAtTime(53, now + 0.085);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.17 + strength * 0.08, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + 0.13);
    playNoiseClick(now, 0.045, 0.035 + strength * 0.025);
  }

  function playPass(strength) {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(250 + strength * 55, now);
    oscillator.frequency.exponentialRampToValueAtTime(160, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.095, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + 0.12);
  }

  function playNoiseClick(now, duration, volume) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = createNoiseBuffer(context, duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration);
  }

  function playWhistle(final) {
    const now = context.currentTime;
    const count = final ? 2 : 1;
    for (let index = 0; index < count; index += 1) {
      const startAt = now + index * 0.2;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(final ? 1650 : 1850, startAt);
      oscillator.frequency.linearRampToValueAtTime(final ? 1390 : 1620, startAt + 0.52);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(0.11, startAt + 0.035);
      gain.gain.setValueAtTime(0.11, startAt + 0.32);
      gain.gain.linearRampToValueAtTime(0.0001, startAt + 0.58);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.6);
    }
  }

  function playCheer() {
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = createNoiseBuffer(context, 1.5);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(2100, now + 0.45);
    filter.Q.value = 0.65;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.17, now + 0.12);
    gain.gain.setValueAtTime(0.15, now + 0.48);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + 1.5);
    for (let index = 0; index < 3; index += 1) {
      const oscillator = context.createOscillator();
      const tone = context.createGain();
      const startAt = now + index * 0.08;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(520 + index * 90, startAt);
      oscillator.frequency.exponentialRampToValueAtTime(680 + index * 100, startAt + 0.24);
      tone.gain.setValueAtTime(0.0001, startAt);
      tone.gain.linearRampToValueAtTime(0.045, startAt + 0.06);
      tone.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.9);
      oscillator.connect(tone);
      tone.connect(master);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.92);
    }
  }

  function createNoiseBuffer(audio, seconds) {
    const frames = Math.max(1, Math.floor(audio.sampleRate * seconds));
    const buffer = audio.createBuffer(1, frames, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < frames; index += 1) {
      const phase = index / audio.sampleRate;
      const grit = Math.sin(index * 12.9898 + 78.233) * 0.48 + Math.sin(index * 7.113 + 9.17) * 0.31 + Math.sin(index * 31.77 + 2.4) * 0.21;
      const envelope = 0.78 + 0.22 * Math.sin(phase * 14.3 + 0.8);
      data[index] = grit * envelope * 0.23;
    }
    return buffer;
  }

  function setAmbience(intensity) {
    if (!started || !ambienceGain || !context) return;
    const target = muted ? 0.0001 : Math.max(0.0001, Math.min(0.065, 0.006 + intensity * 0.076));
    ambienceGain.setTargetAtTime(target, context.currentTime, 0.72);
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master && context) master.gain.setTargetAtTime(muted ? 0 : 0.34, context.currentTime, 0.08);
  }

  function close() {
    if (context && context.state !== 'closed') context.close();
    context = null;
    master = null;
    ambienceSource = null;
    ambienceGain = null;
    started = false;
  }

  return { start, play, setAmbience, setMuted, close, get started() { return started; } };
}
