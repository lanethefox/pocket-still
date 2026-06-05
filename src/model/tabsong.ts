// Port of TabSong.swift — the .tabsong model, plus banjo/tenor tunings.

export interface TuningString {
  n: number; // string number, 1 = highest/first string
  note: string; // e.g. "D4"
  midi: number; // open-string MIDI pitch
}

export interface SongTuning {
  name: string;
  strings: TuningString[];
}

export interface TabNote {
  str: number;
  fret: number;
  midi: number;
  lh?: number | null; // left-hand fretting finger: 1..4
  rh?: string | null; // right-hand picking finger: "T","I","M"
}

export interface TabEvent {
  d: number; // duration in eighth-note units (1 = eighth, 2 = quarter, 4 = half)
  notes: TabNote[];
  tech?: string | null; // H hammer, Po pull-off, Sl slide, T thumb
}

export interface Lyric {
  t: number; // start position in eighth-note units
  text: string;
}

export interface TabPart {
  name: string;
  events: TabEvent[];
  lyrics?: Lyric[];
}

export interface TabSong {
  format: string;
  version: number;
  title: string;
  artist?: string;
  credit?: string;
  note?: string;
  instrument?: string;
  tuning: SongTuning;
  timeSignature: number[];
  tempo: number;
  swing: number;
  durationUnit: string;
  events: TabEvent[];

  // optional — curriculum arrangement metadata
  id?: string;
  songId?: string;
  part?: string;
  level?: number;
  subtitle?: string;

  // format v2: multiple playable parts + lyrics
  parts?: TabPart[];
  lyrics?: Lyric[];
}

export function partNames(s: TabSong): string[] {
  return s.parts?.map((p) => p.name) ?? [];
}
export function beatsPerMeasure(s: TabSong): number {
  return s.timeSignature[0] ?? 4;
}
export function beatUnit(s: TabSong): number {
  return s.timeSignature.length > 1 ? s.timeSignature[1] : 4;
}
// eighth-note slots per measure (9/8 → 9, 2/4 → 4, 4/4 → 8)
export function eighthsPerMeasure(s: TabSong): number {
  return Math.max(1, Math.floor((beatsPerMeasure(s) * 8) / beatUnit(s)));
}
export function totalEighths(s: TabSong): number {
  return s.events.reduce((acc, e) => acc + Math.max(1, e.d), 0);
}

// A part-resolved copy: collapse the first/selected part into top-level events.
export function resolvePart(s: TabSong, index = 0): TabSong {
  const parts = s.parts;
  if (!parts || parts.length === 0) return { ...s };
  const p = parts[Math.max(0, Math.min(index, parts.length - 1))];
  return { ...s, events: p.events, lyrics: p.lyrics ?? s.lyrics };
}

// MARK: - Tunings

export interface Tuning {
  name: string;
  open: number[]; // open-string MIDI pitches, index 0 = string 1 (highest)
}

const PC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export function midiName(m: number): string {
  return `${PC_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}
export function pcName(pc: number): string {
  return PC_NAMES[((pc % 12) + 12) % 12];
}

export const banjo5: Tuning[] = [
  { name: "Open G (gDGBD)", open: [62, 59, 55, 50, 67] },
  { name: "Sawmill / Mtn Min (gDGCD)", open: [62, 60, 55, 50, 67] },
  { name: "Double C (gCGCD)", open: [62, 60, 55, 48, 67] },
  { name: "Standard C (gCGBD)", open: [62, 59, 55, 48, 67] },
  { name: "D / Old-time D (aDF#AD)", open: [62, 57, 54, 50, 69] },
  { name: "Drop C / minstrel (cGCFG)", open: [55, 53, 48, 43, 60] },
];

export const tenor4: Tuning[] = [
  { name: "Irish tenor (GDAE)", open: [64, 57, 50, 43] },
  { name: "Standard tenor (CGDA)", open: [69, 62, 55, 48] },
  { name: "Chicago (DGBE)", open: [64, 59, 55, 50] },
];

export const allPresets: Tuning[] = [...banjo5, ...tenor4];

export function presetsForStrings(strings: number): Tuning[] {
  return strings === 4 ? tenor4 : banjo5;
}

// Adopt a song's tuning, snapping to a matching preset if one exists.
export function tuningForSong(s: TabSong): Tuning {
  const opens = [...s.tuning.strings].sort((a, b) => a.n - b.n).map((t) => t.midi);
  const match = allPresets.find((p) => p.open.length === opens.length && p.open.every((v, i) => v === opens[i]));
  return match ?? { name: s.tuning.name, open: opens };
}
