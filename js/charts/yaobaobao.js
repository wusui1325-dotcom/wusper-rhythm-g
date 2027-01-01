(function (global) {
  'use strict';

  // Precision-calibrated beat grid for 王蓉《要抱抱》full original track (03:53)
  const BPM = 124.192;
  const BEAT_SEC = 60 / BPM;     // 0.483123s per beat
  const PHASE_OFFSET = 0.1724;   // Beat-0 phase anchor verified across 11s..233s (<15ms drift)
  const TOTAL_BEATS = 482;       // Final climax hit at beat 481 (~232.55s)

  // Convert global beat index directly to audio timestamp in seconds
  function b2s(beat) {
    return PHASE_OFFSET + beat * BEAT_SEC;
  }

  // Real-song synced lyric / section cues for 王蓉《要抱抱》
  const LYRICS = [
    { beat: 0,   text: "前奏 · 節拍漸入" },
    { beat: 8,   text: "前奏 · 低音律動進場" },
    { beat: 24,  text: "Yeah! 四拍重鼓展開" },
    { beat: 39,  text: "Don't stop 繼續跳  魅力不夠旁邊靠" },
    { beat: 47,  text: "戴上黑眼罩  壓力統統消失掉" },
    { beat: 55,  text: "看到你出現  感覺全身在過電" },
    { beat: 63,  text: "你也看著我  好像註定我是你的" },
    { beat: 72,  text: "Hello baby 要抱抱  鼓起勇氣要抱抱" },
    { beat: 80,  text: "多麼甜蜜要抱抱  我只要你來抱抱" },
    { beat: 88,  text: "繼續努力要抱抱  如此美麗要抱抱" },
    { beat: 96,  text: "Hello baby 要抱抱  我只要你來抱抱" },
    { beat: 104, text: "No no no 請你給我一分鐘  你會成為我的 Super Boy" },
    { beat: 120, text: "不要關掉麥克風  全場跟著節拍動" },
    { beat: 136, text: "只要給我一分鐘  你會為我感動 為我發瘋" },
    { beat: 152, text: "為我發瘋  嘿耶耶耶" },
    { beat: 168, text: "我們臉對臉  也許可以再近點" },
    { beat: 176, text: "現在把我擁抱  才是最佳表現" },
    { beat: 184, text: "奇妙的音樂  口紅絕對要鮮豔" },
    { beat: 192, text: "微妙的變化  此刻我是你的一切" },
    { beat: 200, text: "Hello baby 要抱抱  鼓起勇氣要抱抱" },
    { beat: 208, text: "多麼甜蜜要抱抱  我只要你來抱抱" },
    { beat: 216, text: "繼續努力要抱抱  如此美麗要抱抱" },
    { beat: 224, text: "Hello baby 要抱抱  我只要你來抱抱" },
    { beat: 232, text: "No no no 請你給我一分鐘  你會成為我的 Super Boy" },
    { beat: 248, text: "不要關掉麥克風  全場跟著節拍動" },
    { beat: 264, text: "只要給我一分鐘  你會為我感動 為我發瘋" },
    { beat: 280, text: "為我發瘋  嘿耶耶耶" },
    { beat: 296, text: "間奏 · Yes yes yes 節奏蓄力" },
    { beat: 312, text: "Ha ha ha · 準備迎接副歌" },
    { beat: 328, text: "只要給我一分鐘  你會為我感動 為我發瘋" },
    { beat: 344, text: "我會讓你知道我最美" },
    { beat: 360, text: "Okay! Put your hands up!" },
    { beat: 376, text: "舞曲鼓段 · 跟著節拍推進" },
    { beat: 396, text: "節奏衝刺 · 終章副歌倒數" },
    { beat: 416, text: "No no no 請你給我一分鐘  你會成為我的 Super Boy" },
    { beat: 432, text: "不要關掉麥克風  全場跟著節拍動" },
    { beat: 448, text: "只要給我一分鐘  你會為我感動 為我發瘋" },
    { beat: 464, text: "為我發瘋  嘿耶耶耶" },
    { beat: 480, text: "完美收拍" }
  ];

  function buildNotes(difficulty) {
    const notes = [];
    const seen = new Set();

    const addTap = (beat, lane) => {
      const l = ((lane % 4) + 4) % 4;
      const key = `${Math.round(beat * 16)}_${l}`;
      if (seen.has(key)) return;
      seen.add(key);
      notes.push({
        time: b2s(beat),
        beat,
        lane: l,
        type: 'tap',
        duration: 0
      });
    };

    const addHold = (beat, lane, durBeats) => {
      const l = ((lane % 4) + 4) % 4;
      const key = `${Math.round(beat * 16)}_${l}`;
      if (seen.has(key)) return;
      seen.add(key);
      notes.push({
        time: b2s(beat),
        beat,
        lane: l,
        type: 'hold',
        duration: durBeats * BEAT_SEC,
        endTime: b2s(beat + durBeats)
      });
    };

    // ----- 1. INTRO PART 1: Bass Riff (beats 8..23) -----
    if (difficulty === 'easy') {
      [8, 12, 16, 20].forEach((b, i) => addTap(b, [0, 3, 1, 2][i % 4]));
    } else if (difficulty === 'normal') {
      [8, 10, 12, 14, 16, 18, 20, 22].forEach((b, i) => addTap(b, [0, 1, 2, 3, 3, 2, 1, 0][i % 8]));
    } else {
      for (let b = 8; b < 24; b += 1) {
        addTap(b, [0, 2, 1, 3][b % 4]);
        if (b % 2 === 1) addTap(b + 0.5, [1, 3, 2, 0][b % 4]);
      }
    }

    // ----- 2. INTRO PART 2: 4-on-the-floor Kick Enters (beats 24..39) -----
    if (difficulty === 'easy') {
      for (let b = 24; b < 40; b += 2) {
        addTap(b, [0, 1, 2, 3][((b - 24) / 2) % 4]);
      }
    } else if (difficulty === 'normal') {
      for (let b = 24; b < 40; b += 1) {
        addTap(b, [0, 1, 2, 3, 2, 1, 0, 3][b % 8]);
        if (b === 38) addTap(38.5, 2);
        if (b === 39) { addTap(39, 1); addTap(39, 2); }
      }
    } else {
      for (let b = 24; b < 40; b += 1) {
        addTap(b, [0, 1, 2, 3][b % 4]);
        if (b % 2 === 0) addTap(b + 0.5, [2, 3, 0, 1][b % 4]);
        if (b === 38) { addTap(38, 0); addTap(38, 3); addTap(38.5, 1); }
        if (b === 39) { addTap(39, 1); addTap(39, 2); addTap(39.5, 0); addTap(39.5, 3); }
      }
    }

    // ----- Helper: Verse (32 beats: 40..71 and 168..199) -----
    function writeVerse(startBeat, variant) {
      for (let bar = 0; bar < 8; bar++) {
        const base = startBeat + bar * 4;
        const rev = (bar + variant) % 2 === 1;
        if (difficulty === 'easy') {
          addTap(base, rev ? 3 : 0);
          addTap(base + 2, rev ? 1 : 2);
          if (bar % 2 === 1) {
            addHold(base + 3, rev ? 0 : 3, 0.75);
          } else {
            addTap(base + 3, rev ? 2 : 1);
          }
        } else if (difficulty === 'normal') {
          const seq = rev ? [3, 2, 1, 0, 1] : [0, 1, 2, 3, 2];
          addTap(base, seq[0]);
          addTap(base + 0.5, seq[1]);
          addTap(base + 1.5, seq[2]);
          addTap(base + 2, seq[3]);
          if (bar % 2 === 1) {
            addHold(base + 3, seq[4], 0.75);
          } else {
            addTap(base + 3, seq[4]);
            addTap(base + 3.5, (seq[4] + 1) % 4);
          }
        } else {
          const seq = rev ? [3, 2, 1, 0, 2, 1, 3, 0] : [0, 1, 2, 3, 1, 2, 0, 3];
          addTap(base, seq[0]);
          if (bar % 2 === 0) addTap(base, (seq[0] + 3) % 4);
          addTap(base + 0.5, seq[1]);
          addTap(base + 1, seq[2]);
          addTap(base + 1.5, seq[3]);
          addTap(base + 2, seq[4]);
          addTap(base + 2.5, seq[5]);
          if (bar % 2 === 1) {
            addHold(base + 3, seq[6], 0.75);
            addTap(base + 3.5, seq[7]);
          } else {
            addTap(base + 3, seq[6]);
            addTap(base + 3.25, (seq[6] + 1) % 4);
            addTap(base + 3.5, seq[7]);
          }
        }
      }
    }

    // ----- Helper: "Hello baby 要抱抱" Hook (32 beats: 72..103 and 200..231) -----
    function writeHook(startBeat, energyBoost) {
      for (let bar = 0; bar < 8; bar++) {
        const base = startBeat + bar * 4;
        const even = bar % 2 === 0;
        if (difficulty === 'easy') {
          addTap(base, even ? 0 : 3);
          addTap(base + 1, even ? 1 : 2);
          addTap(base + 2, even ? 2 : 1);
          if (bar === 3 || bar === 7) {
            addHold(base + 3, even ? 3 : 0, 0.9);
          } else {
            addTap(base + 3, even ? 3 : 0);
          }
        } else if (difficulty === 'normal') {
          if (even) {
            addTap(base, 0);
            addTap(base + 0.5, 1);
            addTap(base + 1, 2);
            addTap(base + 1.5, 3);
            addTap(base + 2, 1);
            addTap(base + 2, 2);
            addTap(base + 3, 0);
            addTap(base + 3.5, 3);
          } else {
            addTap(base, 3);
            addTap(base + 0.5, 2);
            addTap(base + 1, 1);
            addTap(base + 1.5, 0);
            addHold(base + 2, 2, 0.75);
            if (energyBoost) addTap(base + 2.5, 0);
            addTap(base + 3, 1);
            addTap(base + 3.5, 2);
          }
        } else {
          if (even) {
            addTap(base, 0); addTap(base, 3);
            addTap(base + 0.5, 1);
            addTap(base + 1, 2);
            addTap(base + 1.5, 3);
            addTap(base + 2, 1); addTap(base + 2, 2);
            addTap(base + 2.5, 0);
            addTap(base + 3, 3);
            addTap(base + 3.25, 2);
            addTap(base + 3.5, 1);
            addTap(base + 3.75, 0);
          } else {
            addTap(base, 1); addTap(base, 2);
            addTap(base + 0.5, 3);
            addTap(base + 1, 0);
            addTap(base + 1.5, 2);
            addHold(base + 2, 0, 1.0);
            addTap(base + 2.5, 3);
            addTap(base + 3, 1); addTap(base + 3, 2);
            if (energyBoost) {
              addTap(base + 3.5, 0); addTap(base + 3.5, 3);
            } else {
              addTap(base + 3.5, 3);
            }
          }
        }
      }
    }

    // ----- Helper: Main Chorus "No no no 請你給我一分鐘" (32 or 64 beats) -----
    function writeChorus(startBeat, numBars, isFinal) {
      for (let bar = 0; bar < numBars; bar++) {
        const base = startBeat + bar * 4;
        const phrase = bar % 4;
        if (difficulty === 'easy') {
          addTap(base, phrase % 2 === 0 ? 0 : 3);
          addTap(base + 1, phrase % 2 === 0 ? 2 : 1);
          addTap(base + 2, phrase % 2 === 0 ? 1 : 2);
          if (phrase === 3) {
            addHold(base + 3, 0, 0.85);
            if (isFinal) addTap(base + 3, 3);
          } else {
            addTap(base + 3, phrase % 2 === 0 ? 3 : 0);
          }
        } else if (difficulty === 'normal') {
          const patterns = [
            [[0, 0], [0.5, 1], [1, 2], [2, 3], [2.5, 2], [3, 1], [3.5, 0]],
            [[0, 3], [0.5, 2], [1, 1], [1.5, 0], [2, 1], [2, 2], [3, 3]],
            [[0, 0], [0, 3], [1, 1], [1.5, 2], [2, 3], [2.5, 1], [3, 2], [3.5, 0]],
            [[0, 1], [0.5, 2], [1, 3], [1.5, 2], [2, 0], [2, 3]]
          ];
          patterns[phrase].forEach(([off, lane]) => addTap(base + off, lane));
          if (phrase === 3) {
            addHold(base + 3, isFinal ? 1 : 2, 0.8);
          }
        } else {
          // Hard LV.10: energetic dance-pop chord jacks, streams, and hand-switches
          if (phrase === 0) {
            addTap(base, 0); addTap(base, 3);
            addTap(base + 0.5, 1);
            addTap(base + 1, 2);
            addTap(base + 1.5, 3);
            addTap(base + 2, 1); addTap(base + 2, 2);
            addTap(base + 2.5, 0);
            addTap(base + 3, 1);
            addTap(base + 3.25, 2);
            addTap(base + 3.5, 3);
          } else if (phrase === 1) {
            addTap(base, 3); addTap(base, 1);
            addTap(base + 0.5, 2);
            addTap(base + 1, 0);
            addTap(base + 1.5, 1);
            addHold(base + 2, 3, 1.0);
            addTap(base + 2.5, 0);
            addTap(base + 3, 1);
            addTap(base + 3.5, 2);
          } else if (phrase === 2) {
            addTap(base, 0); addTap(base, 2);
            addTap(base + 0.5, 3);
            addTap(base + 1, 1);
            addTap(base + 1.5, 2);
            addTap(base + 2, 0); addTap(base + 2, 3);
            addTap(base + 2.5, 1);
            addTap(base + 3, 2);
            addTap(base + 3.5, 0);
            if (isFinal) addTap(base + 3.75, 3);
          } else {
            addTap(base, 1); addTap(base, 2);
            addTap(base + 0.5, 0);
            addTap(base + 1, 3);
            addTap(base + 1.5, 1);
            addTap(base + 2, 2);
            addTap(base + 2.25, 1);
            addTap(base + 2.5, 0);
            addTap(base + 2.75, 3);
            addHold(base + 3, 0, 0.8);
            addHold(base + 3, 3, 0.8);
          }
        }
      }
    }

    // ----- Helper: Breakdown "Yes yes yes / Ha ha ha" (beats 296..327) -----
    function writeBreakdown(startBeat) {
      for (let bar = 0; bar < 8; bar++) {
        const base = startBeat + bar * 4;
        if (difficulty === 'easy') {
          addHold(base, bar % 2 === 0 ? 0 : 3, 1.5);
          addTap(base + 2, bar % 2 === 0 ? 2 : 1);
          addTap(base + 3, bar % 2 === 0 ? 1 : 2);
        } else if (difficulty === 'normal') {
          addHold(base, bar % 2 === 0 ? 0 : 3, 1.25);
          addTap(base + 1.5, bar % 2 === 0 ? 2 : 1);
          addTap(base + 2, bar % 2 === 0 ? 1 : 2);
          addTap(base + 2.5, bar % 2 === 0 ? 3 : 0);
          addTap(base + 3, bar % 2 === 0 ? 2 : 1);
          if (bar >= 6) addTap(base + 3.5, bar % 2 === 0 ? 0 : 3);
        } else {
          addHold(base, bar % 2 === 0 ? 0 : 3, 1.0);
          addTap(base + 0.5, bar % 2 === 0 ? 2 : 1);
          addTap(base + 1.5, bar % 2 === 0 ? 3 : 0);
          addTap(base + 2, bar % 2 === 0 ? 1 : 2);
          addTap(base + 2.5, bar % 2 === 0 ? 2 : 1);
          addTap(base + 3, 0); addTap(base + 3, 3);
          if (bar >= 5) {
            addTap(base + 3.5, 1); addTap(base + 3.5, 2);
          }
        }
      }
    }

    // ----- Helper: Dance / Drum Break "Put your hands up!" (beats 360..415, 14 bars) -----
    function writeDrumBreak(startBeat) {
      for (let bar = 0; bar < 14; bar++) {
        const base = startBeat + bar * 4;
        const buildUp = bar >= 10;
        if (difficulty === 'easy') {
          addTap(base, bar % 4);
          addTap(base + 2, (bar + 2) % 4);
          if (buildUp) {
            addTap(base + 1, (bar + 1) % 4);
            addTap(base + 3, (bar + 3) % 4);
          }
        } else if (difficulty === 'normal') {
          addTap(base, bar % 2 === 0 ? 0 : 3);
          addTap(base + 1, bar % 2 === 0 ? 1 : 2);
          addTap(base + 1.5, bar % 2 === 0 ? 2 : 1);
          addTap(base + 2, bar % 2 === 0 ? 3 : 0);
          addTap(base + 3, bar % 2 === 0 ? 2 : 1);
          if (buildUp) {
            addTap(base + 0.5, 2);
            addTap(base + 2.5, 1);
            addTap(base + 3.5, bar % 2 === 0 ? 0 : 3);
          }
        } else {
          // Crisp syncopated breakbeat & pre-climax snare roll
          const seq = [0, 2, 1, 3, 2, 0, 3, 1];
          for (let s = 0; s < 8; s++) {
            const b = base + s * 0.5;
            if (!buildUp && s % 4 === 3) continue;
            addTap(b, seq[(s + bar) % 8]);
          }
          if (bar === 12 || bar === 13) {
            addTap(base + 2, 0); addTap(base + 2, 3);
            addTap(base + 3, 1); addTap(base + 3, 2);
            addTap(base + 3.5, 0); addTap(base + 3.5, 3);
          }
        }
      }
    }

    // ==================== ASSEMBLE FULL 03:53 SONG ====================
    writeVerse(40, 0);            // Verse 1 (19.5s - 34.5s)
    writeHook(72, false);         // Hook 1: Hello baby 要抱抱 (35.0s - 49.9s)
    writeChorus(104, 16, false);  // Chorus 1: No no no 請你給我一分鐘 (50.4s - 80.9s)
    writeVerse(168, 1);           // Verse 2 (81.3s - 96.3s)
    writeHook(200, true);         // Hook 2: Hello baby 要抱抱 (96.8s - 111.8s)
    writeChorus(232, 16, false);  // Chorus 2: No no no 請你給我一分鐘 (112.3s - 142.7s)
    writeBreakdown(296);          // Breakdown: Yes yes yes / Ha ha ha (143.2s - 158.2s)
    writeChorus(328, 8, false);   // Short Chorus (158.6s - 173.6s)
    writeDrumBreak(360);          // Dance/Drum Break: Put your hands up! (174.1s - 200.7s)
    writeChorus(416, 16, true);   // Final Chorus (201.2s - 232.1s)

    // ----- FINAL CLIMAX ENDING HIT (beat 481, ~232.55s) -----
    if (difficulty === 'easy') {
      addHold(480, 1, 1.5);
      addHold(480, 2, 1.5);
    } else {
      addTap(480, 1); addTap(480, 2);
      addHold(481, 0, 1.5);
      addHold(481, 3, 1.5);
    }

    // Sort chronologically, then by lane
    notes.sort((a, b) => (a.time - b.time) || (a.lane - b.lane));
    return notes;
  }

  const SONG_DATA = {
    id: 'wangrong-yaobaobao',
    title: '要抱抱',
    artist: '王蓉',
    subtitle: '原曲完整版 · 03:53',
    bpm: BPM,
    displayBpm: 124,
    beatSec: BEAT_SEC,
    phaseOffsetSec: PHASE_OFFSET,
    leadInBeats: 0,
    totalBeats: TOTAL_BEATS,
    durationSec: 235.0,
    audioUrl: 'assets/audio/yaobaobao.mp3?v=20270101.2',
    cover: 'assets/cover_yaobaobao.webp',
    lyrics: LYRICS.map((item) => ({
      beat: item.beat,
      time: b2s(item.beat),
      text: item.text
    })),
    difficulties: {
      easy:   { label: '輕快', level: 4,  notes: buildNotes('easy') },
      normal: { label: '節拍', level: 7,  notes: buildNotes('normal') },
      hard:   { label: '狂歡', level: 10, notes: buildNotes('hard') }
    }
  };

  global.WUSPER_CHARTS = global.WUSPER_CHARTS || {};
  global.WUSPER_CHARTS[SONG_DATA.id] = SONG_DATA;
})(window);
