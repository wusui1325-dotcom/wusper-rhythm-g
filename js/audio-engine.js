(function (global) {
  'use strict';

  function m2f(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Precision Web Audio Engine:
   * - Preloads and decodes the song's real studio MP3 track into an AudioBuffer
   *   for zero-drift Web Audio clock synchronization
   * - Supports optional user-uploaded custom audio files
   * - Keeps a lightweight fallback click/synth only if network audio fails
   * - Zero-latency warm woodblock/marimba hit sound
   */
  class RhythmAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      // Built-in original track state
      this.trackUrl = '';
      this.trackRawArrayBuffer = null;
      this.trackBuffer = null;
      this.trackFetchPromise = null;
      this.trackDecodePromise = null;

      // Optional user-uploaded override
      this.customBuffer = null;
      this.customFileName = '';

      this.activeSource = null;

      this.isPlaying = false;
      this.isPaused = false;
      this.startCtxTime = 0;
      this.pausedAt = 0;

      this.song = null;
      this.schedulerTimer = null;
      this.nextStepIndex = 0;
      this.hitSoundEnabled = true;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.90;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.88;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.48;
        this.sfxGain.connect(this.masterGain);

        const len = Math.floor(this.ctx.sampleRate * 0.5);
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

    /**
     * Begin downloading the default song MP3 immediately on page load
     * without requiring a user gesture or AudioContext yet.
     */
    prefetchTrack(url) {
      if (!url) return Promise.resolve(false);
      if (this.trackUrl === url && (this.trackBuffer || this.trackRawArrayBuffer)) {
        return Promise.resolve(true);
      }
      if (this.trackUrl === url && this.trackFetchPromise) {
        return this.trackFetchPromise;
      }
      this.trackUrl = url;
      this.trackFetchPromise = fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((buf) => {
          this.trackRawArrayBuffer = buf;
          return true;
        })
        .catch(() => false);
      return this.trackFetchPromise;
    }

    /**
     * Ensure the default track is fetched AND decoded into an AudioBuffer.
     * Must be called from a user gesture (e.g. Play button click).
     */
    async ensureTrackReady(url) {
      this.ensureContext();
      if (this.customBuffer) return true;
      if (!url) return false;
      if (this.trackUrl === url && this.trackBuffer) return true;

      if (!this.trackRawArrayBuffer || this.trackUrl !== url) {
        const ok = await this.prefetchTrack(url);
        if (!ok || !this.trackRawArrayBuffer) return false;
      }

      if (this.trackDecodePromise) {
        return this.trackDecodePromise;
      }

      this.trackDecodePromise = this.ctx
        .decodeAudioData(this.trackRawArrayBuffer.slice(0))
        .then((decoded) => {
          this.trackBuffer = decoded;
          return true;
        })
        .catch(() => false)
        .finally(() => {
          this.trackDecodePromise = null;
        });

      return this.trackDecodePromise;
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

    hasTrackBuffer() {
      return Boolean(this.trackBuffer);
    }

    start(song, offsetSec = 0) {
      this.ensureContext();
      this.stop();

      this.song = song;
      this.isPlaying = true;
      this.isPaused = false;
      this.pausedAt = offsetSec;
      this.startCtxTime = this.ctx.currentTime - offsetSec;

      const bufferToPlay = this.customBuffer || this.trackBuffer;
      if (bufferToPlay) {
        this._startBuffer(bufferToPlay, offsetSec);
      } else {
        // Offline fallback synth if audio file failed to load
        const stepDur = song.beatSec / 4;
        this.nextStepIndex = Math.max(0, Math.floor(offsetSec / stepDur));
        this._scheduleLoop();
        this.schedulerTimer = setInterval(() => this._scheduleLoop(), 35);
      }
    }

    _startBuffer(buffer, offsetSec) {
      if (!buffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.musicGain);
      const startOffset = Math.max(0, offsetSec);
      if (startOffset < buffer.duration) {
        src.start(0, startOffset);
      }
      this.activeSource = src;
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
      if (this.activeSource) {
        try { this.activeSource.stop(); } catch (_) {}
        try { this.activeSource.disconnect(); } catch (_) {}
        this.activeSource = null;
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
      return this.song ? this.song.durationSec : 235;
    }

    // Tactile warm woodblock + soft marimba hit feedback
    playHitSound(judgment = 'PERFECT', lane = 0) {
      if (!this.hitSoundEnabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const pitchMap = [587.33, 659.25, 783.99, 880.0];
      const baseFreq = judgment === 'MISS' ? 190 : pitchMap[lane % 4];
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 1.12, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.055);

      const peak = judgment === 'PERFECT' ? 0.30 : judgment === 'GREAT' ? 0.22 : 0.14;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.072);
    }

    // ==================== FALLBACK SYNTH (ONLY IF MP3 UNAVAILABLE) ====================
    _scheduleLoop() {
      if (!this.isPlaying || !this.song) return;
      const lookAhead = 0.16;
      const stepDur = this.song.beatSec / 4;
      const phase = this.song.phaseOffsetSec || 0;
      const totalSteps = this.song.totalBeats * 4;

      while (this.nextStepIndex < totalSteps) {
        const stepTime = this.startCtxTime + phase + this.nextStepIndex * stepDur;
        if (stepTime > this.ctx.currentTime + lookAhead) break;
        this._triggerFallbackStep(this.nextStepIndex, stepTime, stepDur);
        this.nextStepIndex++;
      }
    }

    _triggerFallbackStep(stepIdx, time, stepDur) {
      const beat = Math.floor(stepIdx / 4);
      const sub = stepIdx % 4;
      const bar = Math.floor(beat / 4);
      const beatInBar = beat % 4;

      if (sub === 0) {
        this._playKick(time, 0.45);
      }
      if ((beatInBar === 1 || beatInBar === 3) && sub === 0) {
        this._playClap(time, 0.24);
      }
      if (sub === 2) {
        this._playHat(time, 0.10, 0.045);
      }
      if (sub === 0 && beatInBar === 0) {
        const roots = [40, 36, 43, 38];
        this._playBass(time, m2f(roots[bar % 4]), stepDur * 4, 0.22);
      }
    }

    _playKick(time, vol) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, time);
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
      filter.frequency.setValueAtTime(480, time);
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
  }

  global.RhythmAudioEngine = RhythmAudioEngine;
})(window);
