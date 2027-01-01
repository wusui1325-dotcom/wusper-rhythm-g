(function (global) {
  'use strict';

  const BPM = 128;
  const BEAT_SEC = 60 / BPM; // 0.46875s per beat
  const LEAD_IN_BEATS = 4;   // 4-beat count-in before bar 1

  // Helper: convert beat index (0-based from bar 1 beat 1) to seconds
  function b2s(beat) {
    return (beat + LEAD_IN_BEATS) * BEAT_SEC;
  }

  // Synced lyric / section cues for 王蓉《要抱抱》 (128 BPM)
  const LYRICS = [
    { beat: 0,   text: "前奏 · 暖身起拍" },
    { beat: 16,  text: "Don't stop 繼續跳  魅力不夠旁邊靠" },
    { beat: 24,  text: "戴上黑眼罩  壓力統統消失掉" },
    { beat: 32,  text: "看到你出現  感覺全身在過電" },
    { beat: 40,  text: "你也看著我  好像註定我是你的" },
    { beat: 48,  text: "Hello baby 要抱抱  鼓起勇氣要抱抱" },
    { beat: 56,  text: "多麼甜蜜要抱抱  我只要你來抱抱" },
    { beat: 64,  text: "繼續努力要抱抱  如此美麗要抱抱" },
    { beat: 72,  text: "Hello baby 要抱抱  此刻我是你的一切" },
    { beat: 80,  text: "間奏 · 舞步推進" },
    { beat: 96,  text: "我們臉對臉  也許可以再近點" },
    { beat: 104, text: "現在把我擁抱  才是最佳表現" },
    { beat: 112, text: "奇妙的音樂  口紅絕對要鮮豔" },
    { beat: 120, text: "微妙的變化  此刻我是你的一切" },
    { beat: 128, text: "Hello baby 要抱抱  鼓起勇氣要抱抱" },
    { beat: 136, text: "多麼甜蜜要抱抱  我只要你來抱抱" },
    { beat: 144, text: "繼續努力要抱抱  如此美麗要抱抱" },
    { beat: 152, text: "Hello baby 要抱抱  全場節拍一起跳" },
    { beat: 160, text: "尾聲 · 完美收拍" }
  ];

  // Section descriptors used by both audio synth and chart builder
  // Total 176 beats (~84.4 seconds including lead-in & outro tail)
  const TOTAL_BEATS = 176;

  function buildNotes(difficulty) {
    const notes = [];
    const addTap = (beat, lane) => {
      notes.push({
        time: b2s(beat),
        beat,
        lane: lane % 4,
        type: 'tap',
        duration: 0
      });
    };
    const addHold = (beat, lane, durBeats) => {
      notes.push({
        time: b2s(beat),
        beat,
        lane: lane % 4,
        type: 'hold',
        duration: durBeats * BEAT_SEC,
        endTime: b2s(beat + durBeats)
      });
    };

    // ----- 1. INTRO (beats 0..15) -----
    if (difficulty === 'easy') {
      [0, 2, 4, 6, 8, 10, 12, 14].forEach((b, i) => addTap(b, [0, 3, 1, 2][i % 4]));
    } else if (difficulty === 'normal') {
      for (let b = 0; b < 16; b += 1) {
        if (b % 4 === 3) addTap(b + 0.5, (b + 1) % 4);
        addTap(b, [0, 1, 2, 3, 3, 2, 1, 0][b % 8]);
      }
    } else {
      for (let b = 0; b < 16; b += 1) {
        addTap(b, [0, 2, 1, 3][b % 4]);
        if (b % 2 === 1) addTap(b + 0.5, [1, 3, 2, 0][b % 4]);
        if (b === 14) { addTap(14, 0); addTap(14, 3); }
        if (b === 15) { addTap(15, 1); addTap(15, 2); addTap(15.5, 0); addTap(15.5, 3); }
      }
    }

    // Helper for Verse sections (32 beats each: 16..47 and 96..127)
    function writeVerse(startBeat, variant) {
      for (let bar = 0; bar < 8; bar++) {
        const base = startBeat + bar * 4;
        const rev = (bar + variant) % 2 === 1;
        if (difficulty === 'easy') {
          addTap(base, rev ? 3 : 0);
          addTap(base + 1, rev ? 2 : 1);
          addTap(base + 2, rev ? 1 : 2);
          if (bar % 2 === 1) {
            addHold(base + 3, rev ? 0 : 3, 0.75);
          } else {
            addTap(base + 3, rev ? 0 : 3);
          }
        } else if (difficulty === 'normal') {
          // Bouncy pop vocal phrasing: 1, 1.5, 2, 3, 3.5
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
          // Hard: lively 8th + 16th pop vocal syncopation & mini-chords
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

    // Helper for Chorus sections ("Hello baby 要抱抱" — 32 beats: 48..79 and 128..159)
    function writeChorus(startBeat, intensity) {
      for (let bar = 0; bar < 8; bar++) {
        const base = startBeat + bar * 4;
        const flip = bar % 2 === 1;
        if (difficulty === 'easy') {
          // Iconic hook: "He-llo ba-by 要-抱-抱"
          addTap(base, flip ? 3 : 0);
          addTap(base + 1, flip ? 2 : 1);
          addTap(base + 2, flip ? 1 : 2);
          addHold(base + 3, flip ? 0 : 3, 0.75);
        } else if (difficulty === 'normal') {
          // Energetic chorus with double-taps on "要抱抱"
          const p = flip ? [3, 2, 1, 2, 0, 3] : [0, 1, 2, 1, 3, 0];
          addTap(base, p[0]);
          addTap(base + 0.5, p[1]);
          addTap(base + 1, p[2]);
          addTap(base + 1.5, p[3]);
          // "要-抱-抱" punch!
          addTap(base + 2, 1);
          addTap(base + 2, 2);
          addTap(base + 2.5, p[4]);
          if (bar === 3 || bar === 7) {
            addHold(base + 3, 0, 0.75);
            addHold(base + 3, 3, 0.75);
          } else {
            addTap(base + 3, p[5]);
            addTap(base + 3.5, (p[5] + 1) % 4);
          }
        } else {
          // Hard: full dance-pop chorus streams + dual chords + hold crossovers
          const run = flip ? [3, 2, 1, 0] : [0, 1, 2, 3];
          addTap(base, run[0]);
          addTap(base, run[3]);
          addTap(base + 0.5, run[1]);
          addTap(base + 0.75, run[2]);
          addTap(base + 1, run[3]);
          addTap(base + 1.5, run[2]);
          // "要-抱-抱!"
          addTap(base + 2, 0);
          addTap(base + 2, 3);
          addTap(base + 2.5, 1);
          addTap(base + 2.5, 2);
          if (intensity > 0 && (bar === 3 || bar === 7)) {
            // Climax 16th stair roll
            addTap(base + 3, 0);
            addTap(base + 3.25, 1);
            addTap(base + 3.5, 2);
            addTap(base + 3.75, 3);
          } else {
            addHold(base + 3, run[0], 0.75);
            addTap(base + 3.5, run[2]);
          }
        }
      }
    }

    // Helper for Dance Break (beats 80..95)
    function writeDanceBreak(startBeat) {
      for (let bar = 0; bar < 4; bar++) {
        const base = startBeat + bar * 4;
        if (difficulty === 'easy') {
          addHold(base, bar % 2 === 0 ? 0 : 3, 1.5);
          addHold(base + 2, bar % 2 === 0 ? 2 : 1, 1.5);
        } else if (difficulty === 'normal') {
          addHold(base, bar % 2 === 0 ? 0 : 3, 1.5);
          addTap(base + 1, bar % 2 === 0 ? 2 : 1);
          addHold(base + 2, bar % 2 === 0 ? 3 : 0, 1.5);
          addTap(base + 3, bar % 2 === 0 ? 1 : 2);
        } else {
          // Hold + alternating 8th-note taps
          addHold(base, bar % 2 === 0 ? 0 : 3, 1.5);
          addTap(base + 0.5, 1);
          addTap(base + 1, 2);
          addTap(base + 1.5, 1);
          addHold(base + 2, bar % 2 === 0 ? 3 : 0, 1.5);
          addTap(base + 2.5, 2);
          addTap(base + 3, 1);
          addTap(base + 3.5, 2);
        }
      }
    }

    // Helper for Outro (beats 160..171)
    function writeOutro(startBeat) {
      if (difficulty === 'easy') {
        addTap(startBeat, 0);
        addTap(startBeat + 2, 3);
        addTap(startBeat + 4, 1);
        addTap(startBeat + 6, 2);
        addHold(startBeat + 8, 1, 2.5);
        addHold(startBeat + 8, 2, 2.5);
      } else if (difficulty === 'normal') {
        [0, 1, 2, 3, 2, 1, 0, 3].forEach((lane, i) => addTap(startBeat + i, lane));
        addHold(startBeat + 8, 0, 2.5);
        addHold(startBeat + 8, 3, 2.5);
      } else {
        for (let i = 0; i < 8; i++) {
          addTap(startBeat + i, i % 4);
          addTap(startBeat + i + 0.5, (3 - (i % 4)));
        }
        addHold(startBeat + 8, 0, 2.5);
        addHold(startBeat + 8, 1, 2.5);
        addHold(startBeat + 8, 2, 2.5);
        addHold(startBeat + 8, 3, 2.5);
      }
    }

    writeVerse(16, 0);
    writeChorus(48, 0);
    writeDanceBreak(80);
    writeVerse(96, 1);
    writeChorus(128, 1);
    writeOutro(160);

    // Deduplicate identical (beat, lane) pairs and sort chronologically
    const seen = new Set();
    const cleaned = [];
    for (const n of notes) {
      const key = `${Math.round(n.beat * 100)}_${n.lane}`;
      if (!seen.has(key)) {
        seen.add(key);
        cleaned.push(n);
      }
    }
    cleaned.sort((a, b) => a.time - b.time || a.lane - b.lane);
    return cleaned;
  }

  const SONG_YAOBAOBAO = {
    id: 'wangrong-yaobaobao',
    title: '要抱抱',
    artist: '王蓉',
    subtitle: '2009 舞曲流行編曲版',
    bpm: BPM,
    beatSec: BEAT_SEC,
    leadInBeats: LEAD_IN_BEATS,
    totalBeats: TOTAL_BEATS,
    durationSec: (TOTAL_BEATS + LEAD_IN_BEATS + 2) * BEAT_SEC,
    cover: 'assets/cover_yaobaobao.webp',
    lyrics: LYRICS.map((l) => ({ time: b2s(l.beat), text: l.text })),
    difficulties: {
      easy:   { label: '輕快', level: 4,  notes: buildNotes('easy') },
      normal: { label: '節拍', level: 7,  notes: buildNotes('normal') },
      hard:   { label: '狂歡', level: 10, notes: buildNotes('hard') }
    }
  };

  global.WUSPER_CHARTS = global.WUSPER_CHARTS || {};
  global.WUSPER_CHARTS['wangrong-yaobaobao'] = SONG_YAOBAOBAO;
})(window);
