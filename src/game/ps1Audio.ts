import { SpeakerId, WeaponId } from './types';

/**
 * Authentic PS1 Soundfont / ADPCM Codec Radio Dialogue & Weapon SFX Engine.
 * Synthesizes punchy Call-of-Duty-style gunplay sounds + low-bitrate radio
 * formant blips (Silent Hill / Resident Evil / MGS1 codec energy).
 */
class PS1AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private muted = false;
  private volume = 0.7;
  private dialogueTimer: number | null = null;
  private speakingCb: ((speaking: boolean, mouthOpen: number) => void) | null = null;
  private menuMusicTimer: number | null = null;
  private menuMusicStep = 0;
  private menuDroneGain: GainNode | null = null;
  private menuDroneOsc1: OscillatorNode | null = null;
  private menuDroneOsc2: OscillatorNode | null = null;
  private menuEchoBus: GainNode | null = null;
  private radioGritTimer: number | null = null;
  private speechFallbackTimer: number | null = null;
  private activeUtteranceId = 0;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Generate 2 seconds of white noise buffer for gunshots, rain, radio static
      const len = Math.floor(this.ctx.sampleRate * 2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      // Slight PS1 4-bit quantization grit in the noise source itself
      for (let i = 0; i < len; i++) {
        const raw = Math.random() * 2 - 1;
        data[i] = Math.round(raw * 12) / 12;
      }

      this.startAmbientWind();
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) {
      this.stopSpeechSynthesis();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.muted = this.volume <= 0.001;
    if (this.muted) {
      this.stopSpeechSynthesis();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * Suspenseful low-frequency mission title sting (deep D-minor bowed drone,
   * dissonant brass fifth swell, distant radar thump & wind wash).
   */
  public playMissionIntroSting(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Deep sub-bass heartbeat impact
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(68, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 1.4);
    subG.gain.setValueAtTime(0.001, now);
    subG.gain.linearRampToValueAtTime(0.45, now + 0.08);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 2.9);

    // 2. Suspenseful dark bowed minor chord (D2 + A2 + F3 + faint Eb3 tension)
    const freqs = [73.42, 110.0, 174.61, 155.56];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.996, now);
      osc.frequency.linearRampToValueAtTime(f, now + 2.4);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(idx === 3 ? 620 : 880, now + 1.5);
      filter.frequency.exponentialRampToValueAtTime(160, now + 4.3);

      const g = this.ctx.createGain();
      const peak = idx === 3 ? 0.065 : 0.13;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 1.15);
      g.gain.setValueAtTime(peak * 0.85, now + 2.4);
      g.gain.exponentialRampToValueAtTime(0.001, now + 4.5);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 4.6);
    });

    // 3. Eerie high metallic ping at peak
    const ping = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(587.33, now + 0.55);
    pg.gain.setValueAtTime(0.001, now + 0.55);
    pg.gain.linearRampToValueAtTime(0.06, now + 0.62);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 2.9);
    ping.connect(pg);
    pg.connect(this.masterGain);
    ping.start(now + 0.55);
    ping.stop(now + 3.0);
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.08;

    src.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    src.start();
  }

  public setAmbientTheme(theme: 'trench' | 'town' | 'bunker'): void {
    if (!this.ambientGain || !this.ctx) return;
    const target = theme === 'bunker' ? 0.05 : theme === 'town' ? 0.095 : 0.11;
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  public playGunshot(weapon: WeaponId, distant = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const volScale = distant ? 0.25 : 1.0;

    // Noise burst (muzzle blast)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const gain = this.ctx.createGain();

    // Low punch oscillator
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();

    if (weapon === 'shotgun') {
      filter.frequency.setValueAtTime(distant ? 420 : 950, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.28);
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.65 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
      oscGain.gain.setValueAtTime(0.55 * volScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    } else if (weapon === 'm4') {
      // Suppressed M4A1-SD carbine ("thwip-chck" silencer puff + bolt cycle)
      filter.frequency.setValueAtTime(distant ? 360 : 1120, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + 0.075);
      filter.Q.value = 1.8;
      gain.gain.setValueAtTime(0.26 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);
      oscGain.gain.setValueAtTime(0.2 * volScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    } else if (weapon === 'mp5') {
      filter.frequency.setValueAtTime(distant ? 780 : 2100, now);
      filter.frequency.exponentialRampToValueAtTime(360, now + 0.08);
      filter.Q.value = 1.2;
      gain.gain.setValueAtTime(0.32 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(230, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.065);
      oscGain.gain.setValueAtTime(0.22 * volScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    } else {
      // Suppressed M1911-SD pistol (tight iconic stealth "pfft-tck"!)
      filter.frequency.setValueAtTime(distant ? 420 : 1480, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.062);
      filter.Q.value = 2.6;
      gain.gain.setValueAtTime(0.22 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.048);
      oscGain.gain.setValueAtTime(0.18 * volScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    }

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + 0.36);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playReload(stage: 'start' | 'end'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    if (stage === 'start') {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.05);
    } else {
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.setValueAtTime(620, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
    }
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playHitMarker(headshot = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = headshot ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1950 : 1280, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 840 : 620, now + 0.045);
    g.gain.setValueAtTime(headshot ? 0.22 : 0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFootstep(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380 + Math.random() * 140;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.08);
  }

  public playDamage(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playObjectiveChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [440, 554.37, 659.25];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playRadioClick(open: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Short PS1 squelch burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = open ? 1850 : 1200;
    filter.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.08);

    const beep = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    beep.type = 'square';
    beep.frequency.setValueAtTime(open ? 980 : 620, now);
    bg.gain.setValueAtTime(0.06, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    beep.connect(bg);
    bg.connect(this.masterGain);
    beep.start(now);
    beep.stop(now + 0.05);
  }

  private stopSpeechSynthesis(): void {
    this.activeUtteranceId += 1;
    if (this.radioGritTimer !== null) {
      window.clearInterval(this.radioGritTimer);
      this.radioGritTimer = null;
    }
    if (this.speechFallbackTimer !== null) {
      window.clearTimeout(this.speechFallbackTimer);
      this.speechFallbackTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
  }

  private playRadioStaticTick(intensity = 0.035): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450 + Math.random() * 900;
    filter.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(intensity, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.036);
  }

  private pickVoiceForSpeaker(speaker: SpeakerId): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const en = voices.filter((v) => /^en/i.test(v.lang));
    const pool = en.length ? en : voices;
    if (speaker === 'sable') {
      return (
        pool.find((v) => /female|samantha|victoria|karen|zira|aria|jenny|ava|moira|tessa/i.test(v.name)) ??
        pool[0]
      );
    }
    if (speaker === 'murdoc') {
      return (
        voices.find((v) => /en-in|en-pk|rishi|prabhat|neerja|heera|ravi/i.test(`${v.lang} ${v.name}`)) ??
        pool.find((v) => /daniel|david|alex|fred|mark|guy|oliver/i.test(v.name)) ??
        pool[Math.min(1, pool.length - 1)]
      );
    }
    if (speaker === 'kowalski') {
      return (
        pool.find((v) => /alex|mark|tom|fred|bruce|ralph|guy|liam/i.test(v.name)) ??
        pool[Math.min(2, pool.length - 1)]
      );
    }
    if (speaker === 'enemy') {
      return (
        pool.find((v) => /ralph|fred|albert|bruce|david|daniel/i.test(v.name)) ??
        pool[pool.length - 1]
      );
    }
    return (
      pool.find((v) => /david|daniel|aaron|gordon|thomas|christopher|ryan/i.test(v.name)) ??
      pool[0]
    );
  }

  private speakFormantFallback(
    speaker: SpeakerId,
    text: string,
    utteranceId: number,
  ): void {
    const profile: Record<SpeakerId, { base: number; range: number; rateMs: number; wave: OscillatorType; formant: number }> = {
      vance: { base: 108, range: 36, rateMs: 68, wave: 'sawtooth', formant: 720 },
      kowalski: { base: 158, range: 48, rateMs: 58, wave: 'sawtooth', formant: 1040 },
      sable: { base: 242, range: 64, rateMs: 62, wave: 'triangle', formant: 1480 },
      murdoc: { base: 175, range: 52, rateMs: 52, wave: 'sawtooth', formant: 1260 },
      enemy: { base: 92, range: 28, rateMs: 74, wave: 'square', formant: 620 },
    };

    const p = profile[speaker];
    const chars = text.split('');
    let idx = 0;

    const step = () => {
      if (utteranceId !== this.activeUtteranceId) return;
      if (idx >= chars.length) {
        this.playRadioClick(false);
        this.speakingCb?.(false, 0);
        this.dialogueTimer = null;
        return;
      }

      const ch = chars[idx++];
      const isVowel = /[aeiouAEIOU]/.test(ch);
      const isPause = ch === '.' || ch === ',' || ch === '!' || ch === '?';
      const isSpace = ch === ' ';

      if (!isSpace && !isPause && this.ctx && this.masterGain && !this.muted) {
        const now = this.ctx.currentTime;
        const dur = (isVowel ? p.rateMs * 1.15 : p.rateMs * 0.75) / 1000;
        const pitchMod = ((ch.charCodeAt(0) * 17) % 100) / 100;
        const freq = p.base + pitchMod * p.range + (isVowel ? 14 : -10);
        const steppedFreq = Math.round(freq / 6) * 6;

        const osc = this.ctx.createOscillator();
        osc.type = p.wave;
        osc.frequency.setValueAtTime(steppedFreq, now);
        osc.frequency.linearRampToValueAtTime(steppedFreq * (isVowel ? 1.05 : 0.92), now + dur);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(
          p.formant * (isVowel ? 1.25 : 0.78) + (pitchMod - 0.5) * 260,
          now,
        );
        filter.Q.value = isVowel ? 4.2 : 2.6;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.16, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + dur + 0.015);

        this.speakingCb?.(true, isVowel ? 1 : 0.45);
      } else {
        this.speakingCb?.(true, 0.08);
      }

      const wait = isPause ? p.rateMs * 2.8 : isSpace ? p.rateMs * 0.7 : p.rateMs;
      this.dialogueTimer = window.setTimeout(step, wait);
    };

    this.dialogueTimer = window.setTimeout(step, 90);
  }

  /**
   * Speaks dialogue using real Web Speech API voices layered with pixelated
   * PS1 radio squelch & crackle grit ticks. Falls back to the quantized PS1
   * formant soundfont if Web Speech is unavailable or fails to start.
   */
  public speakDialogue(
    speaker: SpeakerId,
    text: string,
    onMouth?: (speaking: boolean, mouthOpen: number) => void,
  ): void {
    this.stopDialogue();
    this.speakingCb = onMouth ?? null;
    this.unlock();
    this.playRadioClick(true);

    const utteranceId = this.activeUtteranceId;

    if (this.muted) {
      return;
    }

    const canUseSpeech =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined';

    if (!canUseSpeech) {
      this.speakFormantFallback(speaker, text, utteranceId);
      return;
    }

    const speechProfile: Record<SpeakerId, { pitch: number; rate: number }> = {
      vance: { pitch: 0.72, rate: 0.98 },
      kowalski: { pitch: 0.96, rate: 1.06 },
      sable: { pitch: 1.18, rate: 1.04 },
      murdoc: { pitch: 1.08, rate: 1.12 },
      enemy: { pitch: 0.62, rate: 0.92 },
    };

    try {
      const sp = speechProfile[speaker];
      const utt = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoiceForSpeaker(speaker);
      if (voice) utt.voice = voice;
      utt.pitch = sp.pitch;
      utt.rate = sp.rate;
      utt.volume = Math.max(0.05, Math.min(1, this.volume));

      let started = false;
      let mouthTick = 0;

      const startGritAndMouth = () => {
        if (this.radioGritTimer !== null) return;
        this.radioGritTimer = window.setInterval(() => {
          if (utteranceId !== this.activeUtteranceId) {
            if (this.radioGritTimer !== null) {
              window.clearInterval(this.radioGritTimer);
              this.radioGritTimer = null;
            }
            return;
          }
          mouthTick += 1;
          const level = mouthTick % 3 === 0 ? 0.92 : mouthTick % 2 === 0 ? 0.52 : 0.25;
          this.speakingCb?.(true, level);
          // Subtle pixelated PS1 radio crackle pulses beneath real voice
          if (mouthTick % 2 === 0) {
            this.playRadioStaticTick(0.022);
          }
        }, 115);
      };

      utt.onstart = () => {
        if (utteranceId !== this.activeUtteranceId) return;
        started = true;
        if (this.speechFallbackTimer !== null) {
          window.clearTimeout(this.speechFallbackTimer);
          this.speechFallbackTimer = null;
        }
        startGritAndMouth();
      };

      utt.onboundary = () => {
        if (utteranceId !== this.activeUtteranceId) return;
        this.speakingCb?.(true, 1.0);
        this.playRadioStaticTick(0.032);
      };

      utt.onend = () => {
        if (utteranceId !== this.activeUtteranceId) return;
        if (this.radioGritTimer !== null) {
          window.clearInterval(this.radioGritTimer);
          this.radioGritTimer = null;
        }
        this.playRadioClick(false);
        this.speakingCb?.(false, 0);
      };

      utt.onerror = () => {
        if (utteranceId !== this.activeUtteranceId) return;
        if (this.radioGritTimer !== null) {
          window.clearInterval(this.radioGritTimer);
          this.radioGritTimer = null;
        }
        if (!started) {
          this.speakFormantFallback(speaker, text, utteranceId);
        } else {
          this.speakingCb?.(false, 0);
        }
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utt);

      // If browser blocks speechSynthesis silently, fall back to quantized PS1 blips
      this.speechFallbackTimer = window.setTimeout(() => {
        this.speechFallbackTimer = null;
        if (utteranceId === this.activeUtteranceId && !started) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore
          }
          this.speakFormantFallback(speaker, text, utteranceId);
        }
      }, 650);
    } catch {
      this.speakFormantFallback(speaker, text, utteranceId);
    }
  }

  public stopDialogue(): void {
    if (this.dialogueTimer !== null) {
      window.clearTimeout(this.dialogueTimer);
      this.dialogueTimer = null;
    }
    this.stopSpeechSynthesis();
    this.speakingCb?.(false, 0);
  }

  public playKeypadBeep(kind: 'press' | 'ok' | 'err' = 'press'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = kind === 'err' ? 'sawtooth' : 'square';
    if (kind === 'press') {
      osc.frequency.setValueAtTime(920, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (kind === 'ok') {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(990, now + 0.07);
      osc.frequency.setValueAtTime(1320, now + 0.14);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.setValueAtTime(140, now + 0.09);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    }
    osc.connect(g);
    g.connect(this.masterGain);
  }

  public playSecretFound(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playSobCue(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Soft eerie muffled sobbing breath cadence (two wavering low formant sighs)
    [0, 0.52].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + offset;
      const startF = i === 0 ? 235 : 210;
      osc.frequency.setValueAtTime(startF, t);
      osc.frequency.exponentialRampToValueAtTime(startF * 0.68, t + 0.38);
      filter.type = 'bandpass';
      filter.frequency.value = 540;
      filter.Q.value = 3.2;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playHeliMachineGun(): void {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620 + Math.random() * 140;
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.09);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);
    og.gain.setValueAtTime(0.11, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playMissileLaunch(): void {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.36);
    filter.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.45);
  }

  public playExplosion(): void {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.75);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    sg.gain.setValueAtTime(0.36, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.62);
  }

  public playRotorThump(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 145;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.1);
  }

  private playPianoNote(freq: number, velocity: number, duration: number, startTime: number): void {
    if (!this.ctx || !this.masterGain) return;
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, startTime);
    bus.gain.linearRampToValueAtTime(velocity, startTime + 0.012);
    bus.gain.exponentialRampToValueAtTime(velocity * 0.42, startTime + 0.24);
    bus.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3400, freq * 6.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.8), startTime + duration * 0.85);

    // Slight detuned dual-string acoustic piano body (fundamental + 2nd/3rd harmonics)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.0022, startTime);

    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2, startTime);
    const h2Gain = this.ctx.createGain();
    h2Gain.gain.value = 0.24;

    const osc4 = this.ctx.createOscillator();
    osc4.type = 'sine';
    osc4.frequency.setValueAtTime(freq * 3, startTime);
    const h3Gain = this.ctx.createGain();
    h3Gain.gain.value = 0.08;

    osc1.connect(filter);
    osc2.connect(filter);
    osc3.connect(h2Gain);
    h2Gain.connect(filter);
    osc4.connect(h3Gain);
    h3Gain.connect(filter);
    filter.connect(bus);

    // Dry piano + shared bombed-hall echo bus
    bus.connect(this.masterGain);
    if (this.menuEchoBus) {
      bus.connect(this.menuEchoBus);
    }

    // Subtle felt hammer strike click
    if (this.noiseBuffer) {
      const hammer = this.ctx.createBufferSource();
      hammer.buffer = this.noiseBuffer;
      const hFilt = this.ctx.createBiquadFilter();
      hFilt.type = 'bandpass';
      hFilt.frequency.value = Math.min(2400, Math.max(420, freq * 3));
      hFilt.Q.value = 1.6;
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(velocity * 0.22, startTime);
      hGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.022);
      hammer.connect(hFilt);
      hFilt.connect(hGain);
      hGain.connect(this.masterGain);
      hammer.start(startTime);
      hammer.stop(startTime + 0.028);
    }

    const end = startTime + duration + 0.08;
    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc4.start(startTime);
    osc1.stop(end);
    osc2.stop(end);
    osc3.stop(end);
    osc4.stop(end);
  }

  public startMenuMusic(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.menuMusicTimer !== null) return;

    // Shared bombed-hall echo taps so delay nodes are created once per menu session
    try {
      const echoBus = this.ctx.createGain();
      echoBus.gain.value = 1;
      [0.29, 0.61].forEach((delaySec, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const delay = this.ctx.createDelay(1.0);
        delay.delayTime.value = delaySec;
        const echoGain = this.ctx.createGain();
        echoGain.gain.value = idx === 0 ? 0.26 : 0.12;
        const echoFilter = this.ctx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.value = idx === 0 ? 1150 : 720;
        echoBus.connect(delay);
        delay.connect(echoFilter);
        echoFilter.connect(echoGain);
        echoGain.connect(this.masterGain);
      });
      this.menuEchoBus = echoBus;
    } catch {
      this.menuEchoBus = null;
    }

    // Quiet warm low string bed (D2 + A2) breathing underneath the war piano
    try {
      const dGain = this.ctx.createGain();
      dGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      dGain.gain.linearRampToValueAtTime(0.042, this.ctx.currentTime + 2.0);

      const dFilter = this.ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 210;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.value = 73.42; // D2

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 110.0; // A2

      osc1.connect(dFilter);
      osc2.connect(dFilter);
      dFilter.connect(dGain);
      dGain.connect(this.masterGain);
      osc1.start();
      osc2.start();

      this.menuDroneGain = dGain;
      this.menuDroneOsc1 = osc1;
      this.menuDroneOsc2 = osc2;
    } catch {
      // ignore audio init error
    }

    // 32-step haunting D-minor war piano score (~72 BPM, 420ms per eighth note)
    // Format: [bassFreqs[], melodyFreq, velocity, durSec]
    type Step = { bass?: number[]; mel?: number; vel?: number; dur?: number };
    const score: Step[] = [
      // Bar 1: Dm — solemn low octave strike
      { bass: [73.42, 110.0, 146.83], mel: 349.23, vel: 0.22, dur: 2.8 }, // D2 A2 D3 | F4
      {},
      { mel: 329.63, vel: 0.16, dur: 1.9 }, // E4
      {},
      { mel: 293.66, vel: 0.19, dur: 2.6 }, // D4
      {},
      { bass: [146.83, 174.61], mel: 220.0, vel: 0.14, dur: 2.0 }, // D3 F3 | A3
      {},
      // Bar 2: Bbmaj7 — tense longing
      { bass: [58.27, 116.54, 174.61], mel: 293.66, vel: 0.21, dur: 2.9 }, // Bb1 Bb2 F3 | D4
      {},
      { mel: 349.23, vel: 0.17, dur: 2.0 }, // F4
      {},
      { mel: 329.63, vel: 0.18, dur: 2.3 }, // E4
      {},
      { bass: [116.54], mel: 277.18, vel: 0.15, dur: 2.1 }, // Bb2 | C#4
      {},
      // Bar 3: Gm — heavy sorrowful weight
      { bass: [49.0, 98.0, 146.83], mel: 233.08, vel: 0.21, dur: 2.8 }, // G1 G2 D3 | Bb3
      {},
      { mel: 293.66, vel: 0.16, dur: 2.0 }, // D4
      {},
      { mel: 261.63, vel: 0.17, dur: 2.1 }, // C4
      {},
      { bass: [146.83, 196.0], mel: 220.0, vel: 0.15, dur: 2.2 }, // D3 G3 | A3
      {},
      // Bar 4: A7sus4 -> A — suspended war tension leading back to Dm
      { bass: [55.0, 110.0, 164.81], mel: 220.0, vel: 0.2, dur: 2.5 }, // A1 A2 E3 | A3
      {},
      { mel: 233.08, vel: 0.16, dur: 1.9 }, // Bb3
      {},
      { bass: [55.0, 138.59], mel: 196.0, vel: 0.19, dur: 2.4 }, // A1 C#3 | G3
      {},
      { mel: 220.0, vel: 0.17, dur: 2.8 }, // A3
      {},
    ];

    this.menuMusicStep = 0;

    const playStep = () => {
      if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = score[this.menuMusicStep % score.length];
      this.menuMusicStep += 1;

      if (step.bass) {
        step.bass.forEach((f, idx) => {
          // Slight natural rolling arpeggio (~22ms spread) like a human pianist
          this.playPianoNote(f, 0.15 - idx * 0.015, 3.2, now + idx * 0.022);
        });
      }
      if (step.mel) {
        this.playPianoNote(step.mel, step.vel ?? 0.17, step.dur ?? 2.2, now + 0.01);
      }
    };

    playStep();
    this.menuMusicTimer = window.setInterval(playStep, 480);
  }

  public stopMenuMusic(): void {
    if (this.menuMusicTimer !== null) {
      window.clearInterval(this.menuMusicTimer);
      this.menuMusicTimer = null;
    }
    if (this.menuDroneGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.menuDroneGain.gain.cancelScheduledValues(now);
        this.menuDroneGain.gain.setTargetAtTime(0.0001, now, 0.18);
      } catch {
        // ignore
      }
    }
    const osc1 = this.menuDroneOsc1;
    const osc2 = this.menuDroneOsc2;
    const echoBus = this.menuEchoBus;
    this.menuDroneOsc1 = null;
    this.menuDroneOsc2 = null;
    this.menuDroneGain = null;
    this.menuEchoBus = null;
    window.setTimeout(() => {
      try {
        osc1?.stop();
        osc2?.stop();
        echoBus?.disconnect();
      } catch {
        // ignore already stopped
      }
    }, 650);
  }
}

export const ps1Audio = new PS1AudioEngine();
