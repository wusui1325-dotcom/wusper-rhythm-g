(function (global) {
  'use strict';

  const JUDGE_WINDOWS = {
    PERFECT: 0.052, // +/- 52ms
    GREAT:   0.100, // +/- 100ms
    GOOD:    0.150, // +/- 150ms
    MISS:    0.185
  };

  const LANE_KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
  const KEY_LABELS = ['D', 'F', 'J', 'K'];

  class RhythmGameEngine {
    constructor(canvas, audioEngine, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.audio = audioEngine;
      this.cb = callbacks || {};

      this.assets = {};
      this.assetsReady = false;
      this._loadAssets();

      this.running = false;
      this.paused = false;
      this.autoPlay = false;
      this.rafId = null;

      this.song = null;
      this.difficulty = 'normal';
      this.notes = [];
      this.settings = {
        speed: 1.2,
        offsetMs: 0,
        hitSound: true,
        keyLabels: false
      };

      // Layout metrics (CSS pixels)
      this.w = 390;
      this.h = 844;
      this.dpr = 1;
      this.trackLeft = 16;
      this.trackWidth = 358;
      this.laneWidth = 89.5;
      this.judgeY = 680;

      // Runtime state
      this.lanePressed = [false, false, false, false];
      this.laneFlash = [0, 0, 0, 0];
      this.activePointers = new Map(); // pointerId -> lane
      this.bursts = [];
      this.judgePopup = null;
      this.lastLyricIdx = -1;

      this.stats = this._freshStats();

      this._bindInputs();
      this._handleResize = this.resize.bind(this);
      window.addEventListener('resize', this._handleResize);
    }

    _freshStats() {
      return {
        score: 0,
        combo: 0,
        maxCombo: 0,
        perfect: 0,
        great: 0,
        good: 0,
        miss: 0,
        totalWeight: 0,
        earnedWeight: 0
      };
    }

    _loadAssets() {
      const manifest = {
        bgStage: 'assets/bg_stage.webp',
        noteCoral: 'assets/note_coral.png',
        noteTeal: 'assets/note_teal.png',
        noteHold: 'assets/note_hold.png',
        receptorBar: 'assets/receptor_bar.png',
        hitBurst: 'assets/hit_burst.png'
      };
      const keys = Object.keys(manifest);
      let loaded = 0;
      keys.forEach((k) => {
        const img = new Image();
        img.onload = () => {
          loaded++;
          if (loaded === keys.length) this.assetsReady = true;
        };
        img.src = manifest[k];
        this.assets[k] = img;
      });
    }

    updateSettings(next) {
      this.settings = Object.assign({}, this.settings, next);
      this.audio.hitSoundEnabled = Boolean(this.settings.hitSound);
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.w = Math.max(300, rect.width);
      this.h = Math.max(480, rect.height);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);

      const sideMargin = Math.max(10, Math.round(this.w * 0.045));
      this.trackLeft = sideMargin;
      this.trackWidth = this.w - sideMargin * 2;
      this.laneWidth = this.trackWidth / 4;
      this.judgeY = Math.round(this.h * 0.815);
    }

    start(song, difficulty, autoPlay = false) {
      this.resize();
      this.song = song;
      this.difficulty = difficulty;
      this.autoPlay = autoPlay;
      this.paused = false;
      this.running = true;

      const rawNotes = song.difficulties[difficulty].notes;
      this.notes = rawNotes.map((n, idx) => ({
        id: idx,
        time: n.time,
        endTime: n.endTime || n.time,
        duration: n.duration || 0,
        lane: n.lane,
        type: n.type,
        state: 'pending', // pending | holding | done | missed
        holdTickAt: n.time
      }));

      this.stats = this._freshStats();
      this.bursts = [];
      this.judgePopup = null;
      this.lastLyricIdx = -1;
      this.lanePressed = [false, false, false, false];
      this.laneFlash = [0, 0, 0, 0];
      this.activePointers.clear();

      this.audio.hitSoundEnabled = Boolean(this.settings.hitSound);
      this.audio.start(song, 0);

      if (this.cb.onHudUpdate) this.cb.onHudUpdate(this.stats, 0, '');
      this._loop();
    }

    pause() {
      if (!this.running || this.paused) return;
      this.paused = true;
      this.audio.pause();
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    resume() {
      if (!this.running || !this.paused) return;
      this.paused = false;
      this.audio.resume();
      this._loop();
    }

    stop() {
      this.running = false;
      this.paused = false;
      this.audio.stop();
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.activePointers.clear();
      this.lanePressed = [false, false, false, false];
    }

    // ==================== INPUT HANDLING (MULTI-TOUCH + KEYBOARD) ====================
    _bindInputs() {
      const getLaneFromClientX = (clientX) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = clientX - rect.left;
        const rel = (x - this.trackLeft) / this.trackWidth;
        if (rel < 0) return 0;
        if (rel >= 1) return 3;
        return Math.floor(rel * 4);
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.running || this.paused || this.autoPlay) return;
        e.preventDefault();
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        const lane = getLaneFromClientX(e.clientX);
        this.activePointers.set(e.pointerId, lane);
        this._pressLane(lane);
      }, { passive: false });

      this.canvas.addEventListener('pointerup', (e) => {
        if (!this.activePointers.has(e.pointerId)) return;
        const lane = this.activePointers.get(e.pointerId);
        this.activePointers.delete(e.pointerId);
        if (!this._isLaneStillHeldByOtherPointer(lane)) {
          this._releaseLane(lane);
        }
      });

      this.canvas.addEventListener('pointercancel', (e) => {
        if (!this.activePointers.has(e.pointerId)) return;
        const lane = this.activePointers.get(e.pointerId);
        this.activePointers.delete(e.pointerId);
        if (!this._isLaneStillHeldByOtherPointer(lane)) {
          this._releaseLane(lane);
        }
      });

      window.addEventListener('keydown', (e) => {
        if (!this.running || this.paused || this.autoPlay || e.repeat) return;
        const idx = LANE_KEYS.indexOf(e.code);
        if (idx !== -1) {
          e.preventDefault();
          this._pressLane(idx);
        }
      });

      window.addEventListener('keyup', (e) => {
        const idx = LANE_KEYS.indexOf(e.code);
        if (idx !== -1) {
          this._releaseLane(idx);
        }
      });
    }

    _isLaneStillHeldByOtherPointer(lane) {
      for (const l of this.activePointers.values()) {
        if (l === lane) return true;
      }
      return false;
    }

    _getChartTime() {
      return this.audio.getSongTime() - (this.settings.offsetMs / 1000);
    }

    _pressLane(lane) {
      this.lanePressed[lane] = true;
      this.laneFlash[lane] = 1.0;

      const now = this._getChartTime();
      let bestNote = null;
      let bestAbs = Infinity;

      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        if (n.lane !== lane || n.state !== 'pending') continue;
        const diff = n.time - now;
        const abs = Math.abs(diff);
        if (abs <= JUDGE_WINDOWS.MISS && abs < bestAbs) {
          bestAbs = abs;
          bestNote = n;
        }
        if (diff > JUDGE_WINDOWS.MISS) break;
      }

      if (!bestNote) {
        this.audio.playHitSound('TAP', lane);
        return;
      }

      const delta = now - bestNote.time; // negative = early, positive = late
      let judgment = 'MISS';
      if (bestAbs <= JUDGE_WINDOWS.PERFECT) judgment = 'PERFECT';
      else if (bestAbs <= JUDGE_WINDOWS.GREAT) judgment = 'GREAT';
      else if (bestAbs <= JUDGE_WINDOWS.GOOD) judgment = 'GOOD';

      if (judgment === 'MISS') {
        bestNote.state = 'missed';
        this._recordJudgment('MISS', lane, delta);
        return;
      }

      this.audio.playHitSound(judgment, lane);
      if (bestNote.type === 'hold') {
        bestNote.state = 'holding';
        bestNote.holdTickAt = now;
        this._recordJudgment(judgment, lane, delta);
      } else {
        bestNote.state = 'done';
        this._recordJudgment(judgment, lane, delta);
      }
    }

    _releaseLane(lane) {
      this.lanePressed[lane] = false;
      const now = this._getChartTime();
      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        if (n.lane !== lane || n.state !== 'holding') continue;
        const remaining = n.endTime - now;
        if (remaining <= 0.14) {
          n.state = 'done';
          this._spawnBurst(lane, 'PERFECT');
        } else {
          n.state = 'missed';
          this._recordJudgment('MISS', lane, -remaining);
        }
      }
    }

    _recordJudgment(kind, lane, delta = 0) {
      const s = this.stats;
      s.totalWeight += 1;

      if (kind === 'PERFECT') {
        s.perfect++;
        s.combo++;
        s.earnedWeight += 1.0;
        s.score += 1000 + Math.min(s.combo, 100) * 6;
        this._spawnBurst(lane, 'PERFECT');
      } else if (kind === 'GREAT') {
        s.great++;
        s.combo++;
        s.earnedWeight += 0.75;
        s.score += 750 + Math.min(s.combo, 100) * 4;
        this._spawnBurst(lane, 'GREAT');
      } else if (kind === 'GOOD') {
        s.good++;
        s.combo++;
        s.earnedWeight += 0.45;
        s.score += 450;
        this._spawnBurst(lane, 'GOOD');
      } else {
        s.miss++;
        s.combo = 0;
      }

      if (s.combo > s.maxCombo) s.maxCombo = s.combo;

      const timingHint = (kind === 'GREAT' || kind === 'GOOD')
        ? (delta < 0 ? 'EARLY' : 'LATE')
        : '';

      this.judgePopup = {
        text: kind,
        hint: timingHint,
        born: performance.now()
      };
    }

    _spawnBurst(lane, kind) {
      this.bursts.push({
        lane,
        kind,
        born: performance.now(),
        duration: kind === 'PERFECT' ? 340 : 260
      });
    }

    // ==================== MAIN LOOP ====================
    _loop() {
      if (!this.running || this.paused) return;
      const nowPerf = performance.now();
      const songTime = this._getChartTime();
      const duration = this.audio.getDuration();

      this._update(songTime, nowPerf);
      this._render(songTime, nowPerf);

      // Update HUD
      const progress = Math.min(1, Math.max(0, songTime / duration));
      const lyricText = this._findCurrentLyric(songTime);
      if (this.cb.onHudUpdate) {
        this.cb.onHudUpdate(this.stats, progress, lyricText);
      }

      // Check song completion
      const lastNoteEnd = this.notes.length
        ? Math.max(...this.notes.map((n) => n.endTime))
        : duration;
      if (songTime >= Math.max(duration - 0.1, lastNoteEnd + 1.8)) {
        this.stop();
        if (this.cb.onFinish) {
          this.cb.onFinish(this._buildSummary());
        }
        return;
      }

      this.rafId = requestAnimationFrame(() => this._loop());
    }

    _findCurrentLyric(songTime) {
      if (!this.song || !this.song.lyrics) return '';
      let active = '';
      for (let i = 0; i < this.song.lyrics.length; i++) {
        if (songTime >= this.song.lyrics[i].time - 0.15) {
          active = this.song.lyrics[i].text;
        } else {
          break;
        }
      }
      return active;
    }

    _update(songTime, nowPerf) {
      // Decay lane flashes
      for (let l = 0; l < 4; l++) {
        if (!this.lanePressed[l] && this.laneFlash[l] > 0) {
          this.laneFlash[l] = Math.max(0, this.laneFlash[l] - 0.08);
        }
      }

      // Auto-play & miss detection
      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];

        if (this.autoPlay && n.state === 'pending' && songTime >= n.time) {
          this.laneFlash[n.lane] = 1.0;
          this.audio.playHitSound('PERFECT', n.lane);
          if (n.type === 'hold') {
            n.state = 'holding';
            this.lanePressed[n.lane] = true;
            this._recordJudgment('PERFECT', n.lane, 0);
          } else {
            n.state = 'done';
            this._recordJudgment('PERFECT', n.lane, 0);
          }
        }

        if (n.state === 'holding') {
          if (songTime - n.holdTickAt >= 0.18) {
            n.holdTickAt = songTime;
            this.stats.score += 120;
            this._spawnBurst(n.lane, 'GREAT');
          }
          if (songTime >= n.endTime) {
            n.state = 'done';
            if (this.autoPlay) this.lanePressed[n.lane] = false;
            this._spawnBurst(n.lane, 'PERFECT');
          }
        }

        if (n.state === 'pending' && songTime - n.time > JUDGE_WINDOWS.MISS) {
          n.state = 'missed';
          this._recordJudgment('MISS', n.lane, JUDGE_WINDOWS.MISS);
        }
      }

      // Prune finished bursts
      this.bursts = this.bursts.filter((b) => nowPerf - b.born < b.duration);
    }

    _render(songTime, nowPerf) {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. Acoustic stage background illustration
      if (this.assets.bgStage && this.assets.bgStage.complete) {
        this._drawCoverImage(ctx, this.assets.bgStage, 0, 0, this.w, this.h);
      } else {
        ctx.fillStyle = '#2B201A';
        ctx.fillRect(0, 0, this.w, this.h);
      }

      // Calm warm espresso veil over the 4-lane highway for crystal note contrast
      const highwayGrad = ctx.createLinearGradient(0, 0, 0, this.h);
      highwayGrad.addColorStop(0, 'rgba(30, 22, 18, 0.72)');
      highwayGrad.addColorStop(0.78, 'rgba(34, 24, 19, 0.58)');
      highwayGrad.addColorStop(1, 'rgba(26, 18, 14, 0.84)');
      ctx.fillStyle = highwayGrad;
      ctx.fillRect(this.trackLeft, 0, this.trackWidth, this.h);

      // Subtle warm parchment border & lane dividers
      ctx.strokeStyle = 'rgba(232, 206, 170, 0.24)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = Math.round(this.trackLeft + i * this.laneWidth) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.h);
        ctx.stroke();
      }

      // 2. Beat guide bars (subtle horizontal measure lines)
      const pxPerSec = (this.h * 0.66) * this.settings.speed;
      if (this.song) {
        const beatSec = this.song.beatSec;
        const phase = this.song.phaseOffsetSec || 0;
        const minBeat = Math.max(0, Math.floor((songTime - phase - 0.2) / beatSec));
        const maxBeat = Math.ceil((songTime - phase + (this.judgeY / pxPerSec) + 0.2) / beatSec);
        for (let b = minBeat; b <= maxBeat; b++) {
          const t = phase + b * beatSec;
          const y = this.judgeY - (t - songTime) * pxPerSec;
          if (y < 50 || y > this.judgeY) continue;
          const isBar = (b % 4 === 0);
          ctx.strokeStyle = isBar
            ? 'rgba(235, 210, 172, 0.22)'
            : 'rgba(235, 210, 172, 0.08)';
          ctx.lineWidth = isBar ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(this.trackLeft, y);
          ctx.lineTo(this.trackLeft + this.trackWidth, y);
          ctx.stroke();
        }
      }

      // 3. Tactile warm sunlight wash on pressed lanes (NOT neon!)
      for (let l = 0; l < 4; l++) {
        const intensity = this.lanePressed[l] ? 1.0 : this.laneFlash[l];
        if (intensity <= 0.01) continue;
        const lx = this.trackLeft + l * this.laneWidth;
        const grad = ctx.createLinearGradient(0, this.judgeY - 240, 0, this.judgeY + 26);
        const tint = (l === 0 || l === 3) ? '224, 134, 102' : '116, 176, 166';
        grad.addColorStop(0, `rgba(${tint}, 0)`);
        grad.addColorStop(1, `rgba(${tint}, ${(0.28 * intensity).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(lx + 1, this.judgeY - 240, this.laneWidth - 2, 266);
      }

      // 4. Judgment Bar (Antique Brass & Walnut generated asset)
      const barH = Math.max(24, Math.round(this.trackWidth / 10.5));
      if (this.assets.receptorBar && this.assets.receptorBar.complete) {
        ctx.drawImage(
          this.assets.receptorBar,
          this.trackLeft - 4,
          this.judgeY - barH * 0.5,
          this.trackWidth + 8,
          barH
        );
      } else {
        ctx.fillStyle = '#B8955A';
        ctx.fillRect(this.trackLeft, this.judgeY - 4, this.trackWidth, 8);
      }

      // 5. Falling Notes (Hold ribbons first, then ceramic note tiles)
      const notePadX = Math.max(4, this.laneWidth * 0.06);
      const noteW = this.laneWidth - notePadX * 2;
      const noteH = Math.max(20, Math.round(noteW * 0.27));

      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        if (n.state === 'done' || n.state === 'missed') continue;

        const headY = n.state === 'holding'
          ? this.judgeY
          : this.judgeY - (n.time - songTime) * pxPerSec;
        const tailY = this.judgeY - (n.endTime - songTime) * pxPerSec;

        if (tailY > this.h + 40) continue;
        if (headY < -60) break;

        const nx = this.trackLeft + n.lane * this.laneWidth + notePadX;

        if (n.type === 'hold') {
          const topY = Math.max(-20, tailY);
          const botY = Math.min(this.h + 20, headY);
          if (botY > topY) {
            const ribX = nx + noteW * 0.14;
            const ribW = noteW * 0.72;
            const ribGrad = ctx.createLinearGradient(ribX, 0, ribX + ribW, 0);
            ribGrad.addColorStop(0, 'rgba(198, 146, 62, 0.88)');
            ribGrad.addColorStop(0.5, 'rgba(244, 212, 142, 0.94)');
            ribGrad.addColorStop(1, 'rgba(182, 128, 48, 0.88)');
            ctx.fillStyle = ribGrad;
            this._roundRect(ctx, ribX, topY, ribW, botY - topY, 8);
            ctx.fill();

            ctx.strokeStyle = 'rgba(255, 245, 224, 0.55)';
            ctx.lineWidth = 1.2;
            this._roundRect(ctx, ribX, topY, ribW, botY - topY, 8);
            ctx.stroke();
          }
          const imgHold = this.assets.noteHold;
          if (imgHold && imgHold.complete) {
            ctx.drawImage(imgHold, nx, headY - noteH * 0.55, noteW, noteH * 1.1);
          } else {
            ctx.fillStyle = '#D89A3C';
            this._roundRect(ctx, nx, headY - noteH * 0.5, noteW, noteH, 8);
            ctx.fill();
          }
        } else {
          const imgTap = (n.lane === 0 || n.lane === 3) ? this.assets.noteCoral : this.assets.noteTeal;
          if (imgTap && imgTap.complete) {
            ctx.drawImage(imgTap, nx, headY - noteH * 0.5, noteW, noteH);
          } else {
            ctx.fillStyle = (n.lane === 0 || n.lane === 3) ? '#D2644B' : '#4E8279';
            this._roundRect(ctx, nx, headY - noteH * 0.5, noteW, noteH, 8);
            ctx.fill();
          }
        }
      }

      // 6. Gouache Watercolor Hit Bursts
      for (let i = 0; i < this.bursts.length; i++) {
        const b = this.bursts[i];
        const t = (nowPerf - b.born) / b.duration;
        if (t >= 1) continue;
        const cx = this.trackLeft + (b.lane + 0.5) * this.laneWidth;
        const scale = 0.55 + t * 0.85;
        const size = this.laneWidth * 1.55 * scale;
        ctx.save();
        ctx.globalAlpha = (1 - t) * (b.kind === 'PERFECT' ? 0.92 : 0.68);
        if (this.assets.hitBurst && this.assets.hitBurst.complete) {
          ctx.drawImage(this.assets.hitBurst, cx - size / 2, this.judgeY - size / 2, size, size);
        }
        ctx.restore();
      }

      // 7. Bottom Tactile Touch Pads (below judgment bar)
      const padTop = this.judgeY + barH * 0.5 + 8;
      const padH = Math.max(54, this.h - padTop - 14);
      for (let l = 0; l < 4; l++) {
        const px = this.trackLeft + l * this.laneWidth + 4;
        const pw = this.laneWidth - 8;
        const pressed = this.lanePressed[l];
        ctx.fillStyle = pressed
          ? 'rgba(244, 224, 194, 0.24)'
          : 'rgba(244, 224, 194, 0.08)';
        this._roundRect(ctx, px, padTop + (pressed ? 2 : 0), pw, padH - 4, 12);
        ctx.fill();
        ctx.strokeStyle = pressed
          ? 'rgba(244, 212, 162, 0.55)'
          : 'rgba(232, 206, 170, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (this.settings.keyLabels) {
          ctx.fillStyle = 'rgba(250, 240, 226, 0.65)';
          ctx.font = '600 14px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(KEY_LABELS[l], px + pw / 2, padTop + padH / 2);
        }
      }

      // 8. Center Combo & Judgment Typography
      const centerX = this.w / 2;
      if (this.stats.combo >= 2) {
        const comboY = this.h * 0.34;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 245, 230, 0.92)';
        ctx.font = '700 56px "Cormorant Garamond", Georgia, serif';
        ctx.fillText(String(this.stats.combo), centerX, comboY);

        ctx.fillStyle = 'rgba(235, 208, 170, 0.78)';
        ctx.font = '600 11px "Noto Sans TC", sans-serif';
        ctx.fillText('COMBO', centerX, comboY + 34);
      }

      if (this.judgePopup) {
        const age = nowPerf - this.judgePopup.born;
        if (age < 420) {
          const alpha = age < 260 ? 1 : 1 - (age - 260) / 160;
          const rise = Math.min(1, age / 90) * 6;
          const colorMap = {
            PERFECT: '#F4C97A',
            GREAT:   '#EE9379',
            GOOD:    '#8AC5BA',
            MISS:    '#B6A89E'
          };
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = colorMap[this.judgePopup.text] || '#FAF5EC';
          ctx.font = '700 22px "Cormorant Garamond", Georgia, serif';
          ctx.fillText(this.judgePopup.text, centerX, this.judgeY - 72 - rise);
          if (this.judgePopup.hint) {
            ctx.font = '600 10px "Noto Sans TC", sans-serif';
            ctx.fillStyle = 'rgba(250, 240, 226, 0.75)';
            ctx.fillText(this.judgePopup.hint, centerX, this.judgeY - 50 - rise);
          }
          ctx.restore();
        }
      }

      ctx.restore();
    }

    _drawCoverImage(ctx, img, x, y, w, h) {
      const ir = img.width / img.height;
      const cr = w / h;
      let dw = w, dh = h, dx = x, dy = y;
      if (ir > cr) {
        dh = h;
        dw = h * ir;
        dx = x - (dw - w) / 2;
      } else {
        dw = w;
        dh = w / ir;
        dy = y - (dh - h) / 2;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }

    _buildSummary() {
      const s = this.stats;
      const acc = s.totalWeight > 0 ? (s.earnedWeight / s.totalWeight) * 100 : 100;
      let rank = 'C';
      if (acc >= 98 && s.miss === 0) rank = 'S+';
      else if (acc >= 93) rank = 'S';
      else if (acc >= 85) rank = 'A';
      else if (acc >= 72) rank = 'B';

      const fullCombo = s.miss === 0 && s.totalWeight > 0;
      const allPerfect = fullCombo && s.great === 0 && s.good === 0;

      return {
        songId: this.song.id,
        songTitle: this.song.title,
        artist: this.song.artist,
        difficulty: this.difficulty,
        diffLabel: this.song.difficulties[this.difficulty].label,
        diffLevel: this.song.difficulties[this.difficulty].level,
        score: s.score,
        accuracy: acc,
        maxCombo: s.maxCombo,
        perfect: s.perfect,
        great: s.great,
        good: s.good,
        miss: s.miss,
        rank,
        fullCombo,
        allPerfect,
        autoPlay: this.autoPlay
      };
    }
  }

  global.RhythmGameEngine = RhythmGameEngine;
})(window);
