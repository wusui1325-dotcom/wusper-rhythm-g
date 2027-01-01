(function (global) {
  'use strict';

  // MIDI note number to Hz
  function m2f(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Precision Web Audio Engine:
   * - Built-in 128 BPM upbeat pop-dance arrangement for 王蓉《要抱抱》
   * - Optional user-uploaded audio buffer (FLAC/MP3/WAV) synced via AudioContext clock
   * - Zero-latency warm woodblock/marimba hit sound
   */
  class RhythmAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      this.customBuffer = null;
      this.customFileName = '';
      this.customSource = null;

      this.isPlaying = false;
      this.isPaused = false;
      this.startCtxTime = 0;
      this.pausedAt = 0;

      this.song = null;
      this.schedulerTimer = null;
      this.nextStepIndex = 0; // 16th-note step index
      this.hitSoundEnabled = true;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.72;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.55;
        this.sfxGain.connect(this.masterGain);

        // Pre-bake white noise buffer for snare/clap/hat
        const len = this.ctx.sampleRate * 0.5;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    async loadCustomAudioFile(file) {
      this.ensureContext();
      const arrayBuf = await file.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arrayBuf.slice(0));
      this.customBuffer = decoded;
      this.customFileName = file.name;
      return { name: file.name, duration: decoded.duration };
    }

    clearCustomAudio() {
      this.customBuffer = null;
      this.customFileName = '';
    }

    hasCustomAudio() {
      return Boolean(this.customBuffer);
    }

    start(song, offsetSec = 0) {
      this.ensureContext();
      this.stop();

      this.song = song;
      this.isPlaying = true;
      this.isPaused = false;
      this.pausedAt = offsetSec;
      this.startCtxTime = this.ctx.currentTime - offsetSec;

      if (this.customBuffer) {
        this._startCustomBuffer(offsetSec);
      } else {
        const stepDur = song.beatSec / 4; // 16th note
        this.nextStepIndex = Math.max(0, Math.floor(offsetSec / stepDur));
        this._scheduleLoop();
        this.schedulerTimer = setInterval(() => this._scheduleLoop(), 35);
      }
    }

    _startCustomBuffer(offsetSec) {
      if (!this.customBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.customBuffer;
      src.connect(this.musicGain);
      const startOffset = Math.max(0, offsetSec);
      if (startOffset < this.customBuffer.duration) {
        src.start(0, startOffset);
      }
      this.customSource = src;
    }

    pause() {
      if (!this.isPlaying || this.isPaused) return;
      this.pausedAt = this.getSongTime();
      this.isPaused = true;
      this.isPlaying = false;
      this._stopSources();
    }

    resume() {
      if (!this.isPaused || !this.song) return;
      this.start(this.song, this.pausedAt);
    }

    stop() {
      this.isPlaying = false;
      this.isPaused = false;
      this.pausedAt = 0;
      this._stopSources();
    }

    _stopSources() {
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      if (this.customSource) {
        try { this.customSource.stop(); } catch (_) {}
        try { this.customSource.disconnect(); } catch (_) {}
        this.customSource = null;
      }
    }

    getSongTime() {
      if (!this.ctx) return 0;
      if (this.isPaused) return this.pausedAt;
      if (!this.isPlaying) return 0;
      return Math.max(0, this.ctx.currentTime - this.startCtxTime);
    }

    getDuration() {
      if (this.customBuffer && this.song) {
        return Math.max(this.song.durationSec, this.customBuffer.duration);
      }
      return this.song ? this.song.durationSec : 85;
    }

    // Tactile warm woodblock + soft marimba hit feedback (non-fatiguing)
    playHitSound(judgment = 'PERFECT', lane = 0) {
      if (!this.hitSoundEnabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const pitchMap = [587.33, 659.25, 783.99, 880.0]; // D5, E5, G5, A5 warm pentatonic
      const baseFreq = judgment === 'MISS' ? 190 : pitchMap[lane % 4];
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 1.12, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.055);

      const peak = judgment === 'PERFECT' ? 0.34 : judgment === 'GREAT' ? 0.25 : 0.16;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    // ==================== BUILT-IN 128 BPM POP-DANCE SYNTH ====================
    _scheduleLoop() {
      if (!this.isPlaying || !this.song) return;
      const lookAhead = 0.16;
      const stepDur = this.song.beatSec / 4; // 16th-note resolution
      const totalSteps = (this.song.totalBeats + this.song.leadInBeats) * 4;

      while (this.nextStepIndex < totalSteps) {
        const stepTime = this.startCtxTime + this.nextStepIndex * stepDur;
        if (stepTime > this.ctx.currentTime + lookAhead) break;
        this._triggerStep(this.nextStepIndex, stepTime, stepDur);
        this.nextStepIndex++;
      }
    }

    _triggerStep(stepIdx, time, stepDur) {
      const leadSteps = this.song.leadInBeats * 4; // 16 steps
      // Count-in woodblock clicks on beats 0, 1, 2, 3
      if (stepIdx < leadSteps) {
        if (stepIdx % 4 === 0) {
          this._playClick(time, stepIdx === 0 ? 1180 : 880, 0.22);
        }
        return;
      }

      const musicStep = stepIdx - leadSteps;
      const beat = Math.floor(musicStep / 4);
      const sub = musicStep % 4; // 0, 1, 2, 3
      const bar = Math.floor(beat / 4);
      const beatInBar = beat % 4;

      // Chord progression in F# minor / A major feel (shifted to warm G major / E minor pop: Em - C - G - D)
      // Upbeat Chinese dance-pop 4-bar loop: vi - IV - I - V (E minor, C major, G major, D major)
      const chords = [
        { root: 40, notes: [64, 67, 71] }, // Em
        { root: 36, notes: [60, 64, 67] }, // C
        { root: 43, notes: [62, 67, 71] }, // G
        { root: 38, notes: [62, 66, 69] }  // D
      ];
      const chord = chords[bar % 4];

      // Determine song section
      const isIntro = beat < 16;
      const isVerse = (beat >= 16 && beat < 48) || (beat >= 96 && beat < 128);
      const isChorus = (beat >= 48 && beat < 80) || (beat >= 128 && beat < 160);
      const isBreak = beat >= 80 && beat < 96;
      const isOutro = beat >= 160;

      // 1. Kick drum (4-on-the-floor!)
      if (sub === 0 && !isOutro) {
        this._playKick(time, isChorus ? 0.62 : 0.48);
      } else if (isOutro && beat < 168 && sub === 0 && beatInBar % 2 === 0) {
        this._playKick(time, 0.42);
      }

      // 2. Clap / Snare on beats 2 & 4
      if ((beatInBar === 1 || beatInBar === 3) && sub === 0 && !isIntro && !isOutro) {
        this._playClap(time, isChorus ? 0.36 : 0.24);
      }

      // 3. Off-beat crisp hi-hat
      if (sub === 2 && !isOutro) {
        this._playHat(time, isChorus || isBreak ? 0.16 : 0.10, isChorus ? 0.08 : 0.045);
      } else if ((isChorus || isBreak) && (sub === 1 || sub === 3)) {
        this._playHat(time, 0.05, 0.025);
      }

      // 4. Bouncy octave bassline (sub 0 root, sub 2 octave up)
      if (!isOutro) {
        if (sub === 0) {
          this._playBass(time, m2f(chord.root), stepDur * 1.7, isChorus ? 0.32 : 0.24);
        } else if (sub === 2) {
          this._playBass(time, m2f(chord.root + 12), stepDur * 1.5, isChorus ? 0.28 : 0.20);
        }
      } else if (beat === 168 && sub === 0) {
        this._playBass(time, m2f(43), stepDur * 10, 0.28);
      }

      // 5. Warm Rhodes/Brass chord stabs
      if (isChorus && (sub === 0 || (beatInBar === 1 && sub === 2) || (beatInBar === 3 && sub === 2))) {
        this._playChord(time, chord.notes, stepDur * 2.4, 0.11);
      } else if ((isIntro || isVerse || isBreak) && beatInBar === 0 && sub === 0) {
        this._playChord(time, chord.notes, stepDur * 6, 0.09);
      } else if (isOutro && beat === 168 && sub === 0) {
        this._playChord(time, [67, 71, 74, 79], stepDur * 12, 0.13);
      }

      // 6. Catchy bright pop melody line (aligned to section energy)
      if (isIntro && sub === 0) {
        const arp = [71, 74, 76, 79, 76, 74, 71, 67];
        this._playLead(time, m2f(arp[beat % 8]), stepDur * 2.2, 0.16);
      } else if (isVerse) {
        // Syncopated catchy vocal-style riff
        const verseSteps = {
          0: 71, 2: 74, 6: 76, 8: 74, 12: 71, 14: 69
        };
        const barStep = beatInBar * 4 + sub;
        if (verseSteps[barStep] !== undefined) {
          const shift = (bar % 4 === 2) ? 2 : (bar % 4 === 3 ? -2 : 0);
          this._playLead(time, m2f(verseSteps[barStep] + shift), stepDur * 2.1, 0.18);
        }
      } else if (isChorus) {
        // Joyful upbeat "Hello baby 要抱抱" hook motif
        const hookSteps = {
          0: 76, 2: 79, 4: 81, 6: 79,
          8: 76, 10: 79, 12: 76, 14: 74
        };
        const barStep = beatInBar * 4 + sub;
        if (hookSteps[barStep] !== undefined) {
          const shift = (bar % 2 === 1) ? -2 : 0;
          this._playLead(time, m2f(hookSteps[barStep] + shift), stepDur * 2.2, 0.23);
        }
      } else if (isBreak) {
        // Funky dance break pluck
        const breakSteps = { 0: 79, 3: 76, 6: 74, 8: 79, 11: 81, 14: 76 };
        const barStep = beatInBar * 4 + sub;
        if (breakSteps[barStep] !== undefined) {
          this._playLead(time, m2f(breakSteps[barStep]), stepDur * 1.8, 0.20);
        }
      }
    }

    _playClick(time, freq, vol) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.05);
    }

    _playKick(time, vol) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(44, time + 0.11);
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.19);
    }

    _playClap(time, vol) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, time);
      filter.Q.setValueAtTime(1.1, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.12);
    }

    _playHat(time, vol, decay) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(7500, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + decay + 0.01);
    }

    _playBass(time, freq, dur, vol) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, time);
      filter.frequency.exponentialRampToValueAtTime(180, time + dur);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    _playChord(time, midiNotes, dur, vol) {
      midiNotes.forEach((m) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(m2f(m), time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(vol / midiNotes.length, time + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      });
    }

    _playLead(time, freq, dur, vol) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, time);
      filter.frequency.exponentialRampToValueAtTime(900, time + dur);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  global.RhythmAudioEngine = RhythmAudioEngine;
})(window);
