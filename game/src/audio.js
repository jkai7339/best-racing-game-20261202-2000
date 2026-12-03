// Sound, synthesised live with WebAudio — no audio files. An engine hum that
// follows the speed, a skid hiss, countdown beeps, a lap chime and a finish
// fanfare. Everything is guarded: no gesture yet means no context yet, and a
// browser without WebAudio simply stays silent.
export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);

      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      // Looping noise for skids, through a band-pass so it reads as tyres.
      const noiseLength = context.sampleRate;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidFilter.Q.value = 0.8;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noise.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      noise.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function beep(frequency, at, duration, volume) {
    if (!ensure()) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, context.currentTime + at);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + at + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(context.currentTime + at);
    osc.stop(context.currentTime + at + duration + 0.05);
  }

  return {
    resume,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    /** Called every frame while racing: engine pitch and skid loudness. */
    update(speedRatio, drifting, offTrack, racing) {
      if (!context || !engineOsc) return;
      const now = context.currentTime;
      const target = racing ? 0.05 + speedRatio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, now, 0.08);
      const pitch = 55 + speedRatio * 165 + (offTrack ? 12 : 0);
      engineOsc.frequency.setTargetAtTime(pitch, now, 0.05);
      engineOsc2.frequency.setTargetAtTime(pitch * 1.5 + 3, now, 0.05);
      skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, now, 0.06);
    },
    countBeep(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.35);
    },
    lapChime() {
      beep(660, 0, 0.12, 0.3);
      beep(880, 0.1, 0.2, 0.3);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((frequency, i) => beep(frequency, i * 0.13, 0.35, 0.3));
    },
    thud() {
      beep(90, 0, 0.15, 0.4);
    },
  };
}
