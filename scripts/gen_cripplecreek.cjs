// Generate Cripple Creek: the 3-part .tabsong + curriculum arrangements + quest,
// patched into public/arrangements.json. Idempotent (strips old cc-* entries
// first). All fingerings + MIDI are derived from pitch, so they're correct on both
// Open G (5-string) and Irish tenor (4-string). Run from the repo root:
//   node scripts/gen_cripplecreek.cjs
// To use a different transcription, edit the A/B measure arrays + chord progression.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const ARR_PATHS = [`${ROOT}/public/arrangements.json`];
const TABSONG_PATHS = [`${ROOT}/public/CrippleCreek.tabsong`];

// ---- tunings ----
const OPENG = [62, 59, 55, 50, 67];        // str1..5  D4 B3 G3 D3 g4(drone)
const TENOR = [64, 57, 50, 43];            // str1..4  E4 A3 D3 G2  (Irish GDAE)
const openGTuning = {
  name: "Open G (gDGBD)",
  strings: [
    { n: 1, note: "D4", midi: 62 }, { n: 2, note: "B3", midi: 59 },
    { n: 3, note: "G3", midi: 55 }, { n: 4, note: "D3", midi: 50 }, { n: 5, note: "G4", midi: 67 },
  ],
};
const tenorTuning = {
  name: "Irish tenor (GDAE)",
  strings: [
    { n: 1, note: "E4", midi: 64 }, { n: 2, note: "A3", midi: 57 },
    { n: 3, note: "D3", midi: 50 }, { n: 4, note: "G2", midi: 43 },
  ],
};

// Finger a pitch on the lowest fret (tie → highest-pitched string).
function finger(midi, opens, strings) {
  let best = null;
  for (const s of strings) {
    const fret = midi - opens[s - 1];
    if (fret >= 0 && fret <= 14) {
      if (!best || fret < best.fret || (fret === best.fret && s < best.str)) best = { str: s, fret };
    }
  }
  if (!best) for (const s of strings) {
    const fret = Math.max(0, midi - opens[s - 1]);
    if (!best || fret < best.fret) best = { str: s, fret };
  }
  return { str: best.str, fret: best.fret, midi: opens[best.str - 1] + best.fret };
}

// ---- the tune, authored by pitch (midi) per measure; 4/4, 8 eighths/measure ----
// [midi, dur(eighths), tech?]
const A = [
  [[59,1],[59,1],[57,1,"Sl"],[55,1],[52,2],[55,2]],   // A1
  [[55,2],[50,2],[55,4]],                              // A2
  [[59,1],[59,1],[57,1],[55,1],[52,2],[50,2]],         // A3
  [[55,2],[55,2,"H"],[55,4]],                          // A4
];
const B = [
  [[62,1],[64,1,"H"],[62,1],[59,1],[62,2],[59,2]],     // B1
  [[55,2],[59,2],[62,4]],                              // B2
  [[60,1],[64,1],[62,1],[60,1],[59,2],[55,2]],         // B3
  [[57,2],[55,2],[55,4]],                              // B4
];

// ---- chord progression (backup), per measure ----
const PROG_A = ["G", "G", "G", "D"];
const PROG_B = ["G", "G", "C", "D"];
const CHORDS = {                 // explicit Open-G voicings: [str,fret] (+ str5 drone where listed)
  G: [[1,0],[2,0],[3,0],[4,0],[5,0]],
  C: [[1,2],[2,1],[3,0],[4,2]],
  D: [[1,4],[2,3],[3,2],[4,0],[5,0]],
};

// ---- builders ----
function melodyEvents(measures, opens, strings) {
  const out = [];
  for (const m of measures) for (const [midi, d, tech] of m) {
    const f = finger(midi, opens, strings);
    out.push(tech ? { d, notes: [f], tech } : { d, notes: [f] });
  }
  return out;
}
// clawhammer: add a 5th-string drone on the off-beat of each longer melody note
function clawEvents(measures) {
  const drone = { str: 5, fret: 0, midi: 67 };
  const out = [];
  for (const m of measures) for (const [midi, d, tech] of m) {
    const note = finger(midi, OPENG, [1, 2, 3, 4]);
    if (d === 1) { out.push(tech ? { d: 1, notes: [note], tech } : { d: 1, notes: [note] }); }
    else if (d === 2) { out.push(tech ? { d: 1, notes: [note], tech } : { d: 1, notes: [note] }); out.push({ d: 1, notes: [{ ...drone }] }); }
    else if (d === 4) { out.push(tech ? { d: 2, notes: [note], tech } : { d: 2, notes: [note] }); out.push({ d: 1, notes: [{ ...drone }] }); out.push({ d: 1, notes: [{ ...drone }] }); }
    else { out.push({ d, notes: [note] }); }
  }
  return out;
}
function chordNotes(name, opens, strings, droneOk) {
  const v = CHORDS[name];
  const notes = [];
  for (const [s, fret] of v) {
    if (s === 5) { if (droneOk && strings.includes(5)) notes.push({ str: 5, fret: 0, midi: 67 }); continue; }
    const midi = OPENG[s - 1] + fret;                 // pitch of this chord tone
    notes.push(finger(midi, opens, strings));          // re-finger onto target tuning
  }
  // de-dupe by string, keep order
  const seen = new Set(); const out = [];
  for (const n of notes) { if (!seen.has(n.str)) { seen.add(n.str); out.push(n); } }
  return out.sort((a, b) => a.str - b.str);
}
// backup: `hitsPerMeasure` strums per measure
function backupEvents(progMeasures, opens, strings, hitsPerMeasure) {
  const out = [];
  const droneStrings = strings.includes(5) ? strings : strings;
  for (const name of progMeasures) {
    const notes = chordNotes(name, opens, strings, strings.includes(5));
    if (hitsPerMeasure === 1) out.push({ d: 8, notes });
    else if (hitsPerMeasure === 2) { out.push({ d: 4, notes }); out.push({ d: 4, notes: notes.map(n => ({ ...n })) }); }
    else { // brush: steady bum-ditty — chord on each beat, drone on each off-beat (8 eighths)
      for (let beat = 0; beat < 4; beat++) {
        out.push({ d: 1, notes: notes.map(n => ({ ...n })) });
        if (strings.includes(5)) out.push({ d: 1, notes: [{ str: 5, fret: 0, midi: 67 }] });
        else out.push({ d: 1, notes: notes.map(n => ({ ...n })) });
      }
    }
  }
  return out;
}

// skeleton melody: collapse each measure to its strong-beat notes (longer durations)
function skeleton(measures, opens, strings) {
  const out = [];
  for (const m of measures) {
    // take first note of each beat-pair, as a quarter; pad to 8
    let acc = 0; const picks = [];
    for (const [midi, d] of m) { if (acc % 2 === 0) picks.push(midi); acc += d; }
    // emit as quarters, fill measure to 8 eighths
    const per = Math.max(1, Math.floor(8 / picks.length));
    let used = 0;
    picks.forEach((midi, i) => {
      const d = i === picks.length - 1 ? 8 - used : per;
      out.push({ d, notes: [finger(midi, opens, strings)] });
      used += d;
    });
  }
  return out;
}

const MEL = [...A, ...B];

// ---- assemble the playable .tabsong (3 parts) ----
function part(name, events) { return { name, events }; }
const clawPart = clawEvents([...A, ...A, ...B, ...B]);     // full AABB clawhammer
const melPart = melodyEvents(MEL, OPENG, [1, 2, 3, 4]);     // single-line melody
const backPart = backupEvents([...PROG_A, ...PROG_B, ...PROG_A, ...PROG_B], OPENG, [1, 2, 3, 4, 5], 3);

const tabsong = {
  format: "tabsong", version: 1, title: "Cripple Creek",
  artist: "Traditional · old-time", credit: "Clawhammer arrangement · Open G (gDGBD)",
  note: "Classic old-time banjo tune in G. Melody, full clawhammer (5th-string drone), and chord backup.",
  instrument: "banjo", tuning: openGTuning, timeSignature: [4, 4], tempo: 120, swing: 0,
  durationUnit: "eighth",
  events: clawPart, lyrics: [],
  parts: [part("Clawhammer", clawPart), part("Melody", melPart), part("Backup", backPart)],
};

// ---- curriculum arrangements ----
function arr(id, opts) {
  const fourString = id.endsWith("-4");
  const opens = fourString ? TENOR : OPENG;
  const strings = fourString ? [1, 2, 3, 4] : [1, 2, 3, 4, 5];
  return {
    format: "tabsong", version: 1, title: opts.title, artist: "Cripple Creek",
    credit: opts.credit, note: opts.note ?? "Loop slowly until clean.",
    instrument: "banjo", tuning: fourString ? tenorTuning : openGTuning,
    timeSignature: [4, 4], tempo: opts.tempo ?? 110, swing: 0, durationUnit: "eighth",
    events: opts.events(opens, strings), id, songId: "cripplecreek",
    part: opts.part, level: opts.level ?? 0, subtitle: opts.subtitle,
  };
}

const arrangements = [];
const exercises = [];

// melody levels 1..4 (1=skeleton A, 2=full A, 3=A+B simple, 4=full A+B)
const melLevels = [
  { lv: 1, src: A, sub: "A part skeleton", build: (o, s) => skeleton(A, o, s), tempo: 90 },
  { lv: 2, src: A, sub: "A part melody", build: (o, s) => melodyEvents(A, o, s), tempo: 100 },
  { lv: 3, src: MEL, sub: "Full tune (simple)", build: (o, s) => melodyEvents(MEL.map(m => m.map(([p, d]) => [p, d])), o, s), tempo: 110 },
  { lv: 4, src: MEL, sub: "Full tune", build: (o, s) => melodyEvents(MEL, o, s), tempo: 120 },
];
for (const { lv, sub, build, tempo } of melLevels) {
  for (const sfx of ["-5", "-4"]) {
    arrangements.push(arr(`cc-melody-${lv}${sfx}`, {
      title: "Cripple Creek", part: "Melody", level: lv, tempo,
      credit: `Melody L${lv} (G major, 4/4)`, subtitle: `${sub} · ${sfx === "-5" ? "5" : "4"}-string`,
      events: (o, s) => build(o, s),
    }));
  }
}
// rhythm/backup levels 1..3
const rhyLevels = [
  { lv: 1, hits: 1, sub: "One chord per measure", tempo: 90 },
  { lv: 2, hits: 2, sub: "Two strums per measure", tempo: 105 },
  { lv: 3, hits: 3, sub: "Clawhammer brush", tempo: 120 },
];
const FULLPROG = [...PROG_A, ...PROG_B];
for (const { lv, hits, sub, tempo } of rhyLevels) {
  for (const sfx of ["-5", "-4"]) {
    arrangements.push(arr(`cc-rhythm-${lv}${sfx}`, {
      title: "Cripple Creek — Backup", part: "Rhythm", level: lv, tempo,
      credit: `Backup L${lv} · G C D`, subtitle: `${sub} · ${sfx === "-5" ? "5" : "4"}-string`,
      events: (o, s) => backupEvents(FULLPROG, o, s, hits),
    }));
  }
}

// cc-specific drills (each needs ex-<key>-5 / -4 arrangements)
const G_SCALE = [55, 57, 59, 60, 62, 64, 66, 67]; // G A B C D E F# G
function defineExercise(key, meta, buildEvents) {
  exercises.push({
    key, title: meta.title, body: meta.body, style: meta.style, section: meta.section,
    song: "cripplecreek", tags: meta.tags, badge: meta.badge, arrangement: `ex-${key}-5`,
  });
  for (const sfx of ["-5", "-4"]) {
    arrangements.push(arr(`ex-${key}${sfx}`, {
      title: meta.title, part: "Exercise", level: 0, tempo: meta.tempo ?? 84,
      credit: meta.body.slice(0, 60), note: "Loop slowly until clean.", subtitle: meta.body.slice(0, 60),
      events: (o, s) => buildEvents(o, s),
    }));
  }
}
defineExercise("cscale", { title: "G major scale", body: "Cripple Creek is in G: G A B C D E F♯ G. Learn where each note sits.", style: "any", section: "melody", tags: ["Scales"], badge: "figure.stairs" },
  (o, s) => G_SCALE.map(p => ({ d: 2, notes: [finger(p, o, s)] })));
defineExercise("cclaw", { title: "Cripple Creek lick", body: "The signature A-part lick with the 5th-string drone — the heart of the tune.", style: "clawhammer", section: "melody", tags: ["Clawhammer"], badge: "hand.draw" },
  () => clawEvents(A));
defineExercise("cbrush", { title: "G–D brush", body: "Brush the G and D chords in steady clawhammer time — bum-ditty.", style: "clawhammer", section: "backup", tags: ["Clawhammer"], badge: "hand.draw" },
  (o, s) => backupEvents(["G", "D", "G", "D"], o, s, 3));
defineExercise("cchords", { title: "G C D changes", body: "The three chords of Cripple Creek. Clean changes beat fast changes.", style: "any", section: "backup", tags: ["Chords"], badge: "guitars" },
  (o, s) => backupEvents(["G", "C", "G", "D"], o, s, 2));

// ---- the quest (mirrors the rrtd 5-stage shape) ----
const quest = {
  id: "cripplecreek", title: "Cripple Creek", badge: "drop.fill",
  intro: "Learn Cripple Creek, the first tune every old-time banjo player learns. Skill drills adapt to your instrument & style (set in Overview), then play-alongs build it level by level.",
  stages: [
    { title: "Melody — Skills", badge: "hand.draw", kind: "skills",
      skills: { clawhammer: ["cscale", "cclaw", "fingers"], pick: ["cscale", "pickalt", "fingers"] } },
    { title: "Melody — Play", badge: "music.note", kind: "play", milestones: [
      { id: "m_cc_m1", title: "Melody — Level 1", subtitle: "A part skeleton", badge: "1.circle", xp: 20, type: "play", arrangement: "cc-melody-1" },
      { id: "m_cc_m2", title: "Melody — Level 2", subtitle: "A part melody", badge: "2.circle", xp: 20, type: "play", arrangement: "cc-melody-2" },
      { id: "m_cc_m3", title: "Melody — Level 3", subtitle: "Full tune (simple)", badge: "3.circle", xp: 25, type: "play", arrangement: "cc-melody-3" },
      { id: "m_cc_m4", title: "Melody — Level 4", subtitle: "Full tune", badge: "4.circle", xp: 30, type: "play", arrangement: "cc-melody-4" },
    ] },
    { title: "Backup — Skills", badge: "hand.draw", kind: "skills",
      skills: { clawhammer: ["cbrush", "cchords", "clawbasic"], pick: ["cchords", "strumbasic"] } },
    { title: "Backup — Play", badge: "guitars", kind: "play", milestones: [
      { id: "m_cc_r1", title: "Backup — Level 1", subtitle: "One chord per measure", badge: "1.circle", xp: 20, type: "play", arrangement: "cc-rhythm-1" },
      { id: "m_cc_r2", title: "Backup — Level 2", subtitle: "Two strums per measure", badge: "2.circle", xp: 20, type: "play", arrangement: "cc-rhythm-2" },
      { id: "m_cc_r3", title: "Backup — Level 3", subtitle: "Clawhammer brush", badge: "3.circle", xp: 25, type: "play", arrangement: "cc-rhythm-3" },
    ] },
    { title: "Master It", badge: "crown.fill", kind: "play", milestones: [
      { id: "m_cc_both", title: "Trade off", subtitle: "Melody then backup", badge: "arrow.triangle.2.circlepath", xp: 25, type: "lesson", body: "Play the melody once through, then the backup — switch parts with the toggle above the tab." },
      { id: "m_cc_done", title: "Up to speed", subtitle: "Bring it to tempo", badge: "checkmark.seal.fill", xp: 40, type: "lesson", body: "Loop the full tune and nudge the tempo up to 120+. When it's clean and steady, you've got Cripple Creek." },
    ] },
  ],
};

// ---- validate measure sums (4/4 → multiples of 8) ----
function checkMeasures(events, label) {
  const total = events.reduce((a, e) => a + Math.max(1, e.d), 0);
  if (total % 8 !== 0) console.warn(`  ! ${label}: total eighths ${total} not a multiple of 8`);
}
checkMeasures(clawPart, "Clawhammer"); checkMeasures(melPart, "Melody"); checkMeasures(backPart, "Backup");
for (const a of arrangements) checkMeasures(a.events, a.id);

// ---- write the .tabsong ----
for (const p of TABSONG_PATHS) fs.writeFileSync(p, JSON.stringify(tabsong, null, 2));

// ---- splice into arrangements.json (both copies), idempotently ----
for (const p of ARR_PATHS) {
  const c = JSON.parse(fs.readFileSync(p, "utf8"));
  // Remove only the entries this generator owns (idempotent re-runs).
  const myIds = new Set(arrangements.map(a => a.id));
  c.arrangements = c.arrangements.filter(a => !myIds.has(a.id) && !/^cc-/.test(a.id || ""));
  c.arrangements.push(...arrangements);
  const myKeys = new Set(exercises.map(e => e.key));
  c.exercises = c.exercises.filter(e => !myKeys.has(e.key));
  c.exercises.push(...exercises);
  c.quests = c.quests.filter(q => q.id !== "cripplecreek");
  // insert cripplecreek before the warmup quest so it lists with the songs
  const wi = c.quests.findIndex(q => q.id === "warmup");
  if (wi >= 0) c.quests.splice(wi, 0, quest); else c.quests.push(quest);
  fs.writeFileSync(p, JSON.stringify(c, null, 1));
  console.log(`patched ${p}: +${arrangements.length} arrangements, +${exercises.length} exercises, quest cripplecreek`);
}
console.log("wrote CrippleCreek.tabsong:", clawPart.length, "claw /", melPart.length, "mel /", backPart.length, "backup events");
console.log("arrangement ids:", arrangements.map(a => a.id).join(" "));
