(function () {
  'use strict';

  const STORAGE_SETTINGS_KEY = 'wusper_rhythm_g_settings_v1';
  const STORAGE_SCORES_KEY = 'wusper_rhythm_g_scores_v1';

  const song = window.WUSPER_CHARTS['wangrong-yaobaobao'];
  let selectedDiff = 'normal';
  let lastAutoPlay = false;
  let isStarting = false;

  // DOM references
  const screens = {
    home: document.getElementById('screen-home'),
    play: document.getElementById('screen-play'),
    result: document.getElementById('screen-result')
  };

  const elBestScore = document.getElementById('best-score-display');
  const elNotesChip = document.getElementById('song-notes-chip');
  const diffButtons = Array.from(document.querySelectorAll('.diff-btn'));
  const elAudioDot = document.getElementById('audio-source-dot');
  const elAudioLabel = document.getElementById('audio-source-label');
  const elAudioInput = document.getElementById('custom-audio-input');
  const btnClearAudio = document.getElementById('btn-clear-audio');

  const btnPlay = document.getElementById('btn-play');
  const btnPlaySpan = btnPlay.querySelector('span');
  const btnAutoplay = document.getElementById('btn-autoplay');
  const btnOpenSettings = document.getElementById('btn-open-settings');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const overlaySettings = document.getElementById('overlay-settings');

  const optSpeed = document.getElementById('opt-speed');
  const optSpeedVal = document.getElementById('opt-speed-val');
  const optOffset = document.getElementById('opt-offset');
  const optOffsetVal = document.getElementById('opt-offset-val');
  const optHitSound = document.getElementById('opt-hitsound');
  const optKeyLabels = document.getElementById('opt-keylabels');

  const hudSongName = document.getElementById('hud-song-name');
  const hudDiffTag = document.getElementById('hud-diff-tag');
  const hudProgress = document.getElementById('hud-progress-fill');
  const hudScore = document.getElementById('hud-score');
  const hudAcc = document.getElementById('hud-acc');
  const hudLyric = document.getElementById('hud-lyric-banner');

  const btnPause = document.getElementById('btn-pause');
  const overlayPause = document.getElementById('overlay-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestart = document.getElementById('btn-restart');
  const btnQuit = document.getElementById('btn-quit');

  const resSongTitle = document.getElementById('res-song-title');
  const resSongSub = document.getElementById('res-song-sub');
  const resRank = document.getElementById('res-rank');
  const resScore = document.getElementById('res-score');
  const resAcc = document.getElementById('res-acc');
  const resCombo = document.getElementById('res-combo');
  const resPerfect = document.getElementById('res-perfect');
  const resGreat = document.getElementById('res-great');
  const resGood = document.getElementById('res-good');
  const resMiss = document.getElementById('res-miss');
  const resBadgeNote = document.getElementById('res-badge-note');
  const btnRetryResult = document.getElementById('btn-retry-result');
  const btnHomeResult = document.getElementById('btn-home-result');

  // Engines
  const audioEngine = new window.RhythmAudioEngine();
  const gameEngine = new window.RhythmGameEngine(
    document.getElementById('game-canvas'),
    audioEngine,
    {
      onHudUpdate(stats, progress, lyricText) {
        hudScore.textContent = String(stats.score).padStart(6, '0');
        const acc = stats.totalWeight > 0 ? (stats.earnedWeight / stats.totalWeight) * 100 : 100;
        hudAcc.textContent = `${acc.toFixed(1)}%`;
        hudProgress.style.width = `${(progress * 100).toFixed(2)}%`;
        if (hudLyric.textContent !== lyricText) {
          hudLyric.textContent = lyricText;
        }
      },
      onFinish(summary) {
        showResult(summary);
      }
    }
  );

  // Prefetch original song MP3 immediately on load
  let defaultTrackLoaded = false;
  if (song.audioUrl) {
    elAudioLabel.textContent = '原曲音軌預載中…';
    audioEngine.prefetchTrack(song.audioUrl).then((ok) => {
      defaultTrackLoaded = ok;
      elAudioDot.classList.remove('loading');
      if (!audioEngine.hasCustomAudio()) {
        elAudioLabel.textContent = ok
          ? `原曲完整音軌（${song.displayBpm || Math.round(song.bpm)} BPM 已就緒）`
          : '原曲載入失敗，將使用備援節拍音源';
      }
    });
  }

  // ==================== STORAGE ====================
  function loadSettings() {
    const defaults = { speed: 1.2, offsetMs: 0, hitSound: true, keyLabels: false };
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      return raw ? Object.assign(defaults, JSON.parse(raw)) : defaults;
    } catch (_) {
      return defaults;
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(s));
    } catch (_) {}
  }

  function loadScores() {
    try {
      const raw = localStorage.getItem(STORAGE_SCORES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveBestScore(summary) {
    if (summary.autoPlay) return;
    const all = loadScores();
    const key = `${summary.songId}_${summary.difficulty}`;
    const prev = all[key];
    if (!prev || summary.score > prev.score) {
      all[key] = {
        score: summary.score,
        rank: summary.rank,
        accuracy: Number(summary.accuracy.toFixed(1))
      };
      try {
        localStorage.setItem(STORAGE_SCORES_KEY, JSON.stringify(all));
      } catch (_) {}
    }
  }

  function refreshBestScoreUI() {
    const all = loadScores();
    const key = `${song.id}_${selectedDiff}`;
    const rec = all[key];
    elBestScore.textContent = rec ? `${rec.rank} · ${rec.score}` : '--';
    if (elNotesChip && song.difficulties[selectedDiff]) {
      elNotesChip.textContent = `${song.difficulties[selectedDiff].notes.length} NOTES`;
    }
  }

  // ==================== SCREEN ROUTING ====================
  function switchScreen(name) {
    Object.keys(screens).forEach((k) => {
      screens[k].classList.toggle('active', k === name);
    });
  }

  async function startGameplay(autoPlay) {
    if (isStarting) return;
    isStarting = true;
    lastAutoPlay = autoPlay;

    // Unlock AudioContext synchronously within the user tap/click gesture
    audioEngine.ensureContext();

    if (!audioEngine.hasCustomAudio() && !audioEngine.hasTrackBuffer() && song.audioUrl) {
      btnPlay.disabled = true;
      btnAutoplay.disabled = true;
      if (btnPlaySpan) btnPlaySpan.textContent = '載入原曲中…';
      await audioEngine.ensureTrackReady(song.audioUrl);
      if (btnPlaySpan) btnPlaySpan.textContent = '開始演奏';
      btnPlay.disabled = false;
      btnAutoplay.disabled = false;
    }

    isStarting = false;

    const diffMeta = song.difficulties[selectedDiff];
    hudSongName.textContent = song.title;
    hudDiffTag.textContent = autoPlay
      ? `演示 · ${diffMeta.label}`
      : `${diffMeta.label} LV.${diffMeta.level}`;
    overlayPause.classList.add('hidden');
    switchScreen('play');
    gameEngine.start(song, selectedDiff, autoPlay);
  }

  function showResult(summary) {
    saveBestScore(summary);
    refreshBestScoreUI();

    resSongTitle.textContent = summary.songTitle;
    resSongSub.textContent = `${summary.artist} · ${summary.diffLabel} LV.${summary.diffLevel}${summary.autoPlay ? '（自動演示）' : ''}`;
    resRank.textContent = summary.rank;
    resScore.textContent = String(summary.score).padStart(6, '0');
    resAcc.textContent = `${summary.accuracy.toFixed(1)}%`;
    resCombo.textContent = String(summary.maxCombo);
    resPerfect.textContent = String(summary.perfect);
    resGreat.textContent = String(summary.great);
    resGood.textContent = String(summary.good);
    resMiss.textContent = String(summary.miss);

    if (summary.allPerfect) {
      resBadgeNote.textContent = 'ALL PERFECT';
      resBadgeNote.classList.remove('hidden');
    } else if (summary.fullCombo) {
      resBadgeNote.textContent = 'FULL COMBO';
      resBadgeNote.classList.remove('hidden');
    } else {
      resBadgeNote.classList.add('hidden');
    }

    switchScreen('result');
  }

  // ==================== SETTINGS BINDING ====================
  const currentSettings = loadSettings();
  function applySettingsToUI(s) {
    optSpeed.value = String(s.speed);
    optSpeedVal.textContent = `${Number(s.speed).toFixed(1)}x`;
    optOffset.value = String(s.offsetMs);
    optOffsetVal.textContent = `${s.offsetMs > 0 ? '+' : ''}${s.offsetMs} ms`;
    optHitSound.checked = Boolean(s.hitSound);
    optKeyLabels.checked = Boolean(s.keyLabels);
    gameEngine.updateSettings(s);
  }
  applySettingsToUI(currentSettings);

  function syncSettingsFromInputs() {
    const next = {
      speed: parseFloat(optSpeed.value),
      offsetMs: parseInt(optOffset.value, 10),
      hitSound: optHitSound.checked,
      keyLabels: optKeyLabels.checked
    };
    applySettingsToUI(next);
    saveSettings(next);
  }

  optSpeed.addEventListener('input', syncSettingsFromInputs);
  optOffset.addEventListener('input', syncSettingsFromInputs);
  optHitSound.addEventListener('change', syncSettingsFromInputs);
  optKeyLabels.addEventListener('change', syncSettingsFromInputs);

  btnOpenSettings.addEventListener('click', () => overlaySettings.classList.remove('hidden'));
  btnCloseSettings.addEventListener('click', () => overlaySettings.classList.add('hidden'));
  overlaySettings.addEventListener('click', (e) => {
    if (e.target === overlaySettings) overlaySettings.classList.add('hidden');
  });

  // ==================== DIFFICULTY & AUDIO UPLOAD ====================
  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDiff = btn.dataset.diff;
      diffButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      refreshBestScoreUI();
    });
  });

  elAudioInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    elAudioLabel.textContent = '正在解碼自備音檔…';
    try {
      const info = await audioEngine.loadCustomAudioFile(file);
      elAudioDot.classList.add('custom');
      elAudioLabel.textContent = `自備音檔：${info.name}`;
      btnClearAudio.classList.remove('hidden');
    } catch (err) {
      elAudioDot.classList.remove('custom');
      elAudioLabel.textContent = '音檔解碼失敗，已維持原曲音軌';
      btnClearAudio.classList.add('hidden');
    }
    elAudioInput.value = '';
  });

  btnClearAudio.addEventListener('click', () => {
    audioEngine.clearCustomAudio();
    elAudioDot.classList.remove('custom');
    elAudioLabel.textContent = defaultTrackLoaded
      ? `原曲完整音軌（${song.displayBpm || Math.round(song.bpm)} BPM 已就緒）`
      : '原曲完整音軌';
    btnClearAudio.classList.add('hidden');
  });

  // ==================== NAVIGATION & CONTROLS ====================
  btnPlay.addEventListener('click', () => startGameplay(false));
  btnAutoplay.addEventListener('click', () => startGameplay(true));

  btnPause.addEventListener('click', () => {
    gameEngine.pause();
    overlayPause.classList.remove('hidden');
  });

  btnResume.addEventListener('click', () => {
    overlayPause.classList.add('hidden');
    gameEngine.resume();
  });

  btnRestart.addEventListener('click', () => {
    overlayPause.classList.add('hidden');
    gameEngine.stop();
    startGameplay(lastAutoPlay);
  });

  btnQuit.addEventListener('click', () => {
    overlayPause.classList.add('hidden');
    gameEngine.stop();
    switchScreen('home');
  });

  btnRetryResult.addEventListener('click', () => startGameplay(lastAutoPlay));
  btnHomeResult.addEventListener('click', () => switchScreen('home'));

  // Auto-pause when tab goes background on mobile
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameEngine.running && !gameEngine.paused) {
      gameEngine.pause();
      overlayPause.classList.remove('hidden');
    }
  });

  refreshBestScoreUI();
})();
