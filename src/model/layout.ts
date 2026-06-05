// Port of TabLayout.swift — pure geometry turning a TabSong into positioned
// glyphs, stems, beams, barlines and system (row) breaks. Shared by the canvas
// renderer and any export. Y grows downward (like the AppKit "flipped" view).

import { TabSong, eighthsPerMeasure } from "./tabsong";

export interface PlacedNote {
  eventIndex: number;
  noteIndex: number;
  stringIdx: number; // 0 = top line (string 1)
  fret: number;
  lh?: number | null;
  rh?: string | null;
  rect: { x: number; y: number; w: number; h: number };
}

export interface PlacedColumn {
  eventIndex: number;
  system: number;
  x: number; // center x of the column
  dur: number; // eighth units
  tech?: string | null;
  topY: number;
  botY: number;
  beamGroup: number; // shared beam id (>=0); -1 = none
}

export interface TabBarline {
  system: number;
  x: number;
}

// visual constants (match TabLayout.swift)
export const LINE_SPACING = 16;
export const LEFT_MARGIN = 46;
export const RIGHT_MARGIN = 24;
export const TOP_MARGIN = 40;
export const PX_PER_EIGHTH = 30;
export const BARLINE_GAP = 14;
export const STEM_LEN = 26;
export const TOP_HEADROOM = 52;
export const STEM_AREA = 46;
export const SYSTEM_GAP = 30;

export class TabLayout {
  notes: PlacedNote[] = [];
  columns: PlacedColumn[] = [];
  barlines: TabBarline[] = [];
  systemCount = 0;
  stringCount = 5;
  contentWidth = 800;
  openNames: string[] = [];
  openMidi: number[] = [];
  measureWidth = 120;
  measuresPerSystem = 1;
  totalMeasures = 1;

  get staffHeight(): number {
    return (this.stringCount - 1) * LINE_SPACING;
  }
  get systemHeight(): number {
    return this.staffHeight + TOP_HEADROOM + STEM_AREA + SYSTEM_GAP;
  }
  get totalHeight(): number {
    return TOP_MARGIN + this.systemCount * this.systemHeight;
  }
  systemTopY(s: number): number {
    return TOP_MARGIN + s * this.systemHeight + TOP_HEADROOM;
  }
  stringY(system: number, stringIdx: number): number {
    return this.systemTopY(system) + stringIdx * LINE_SPACING;
  }
  measuresInSystem(s: number): number {
    return Math.max(0, Math.min(this.measuresPerSystem, this.totalMeasures - s * this.measuresPerSystem));
  }
  systemRight(s: number): number {
    return LEFT_MARGIN + this.measuresInSystem(s) * this.measureWidth;
  }
}

function stripOctave(s: string): string {
  return s.replace(/[0-9]/g, "");
}

// A note is "hooked" to the next when it slides/hammers/pulls into it.
export function isHook(tech?: string | null): boolean {
  if (!tech) return false;
  return tech.includes("Sl") || tech.includes("H") || tech.includes("Po");
}

export function buildLayout(song: TabSong, width: number, displayStrings?: number): TabLayout {
  const L = new TabLayout();
  L.contentWidth = width;
  const songStrings = Math.max(1, song.tuning.strings.length);
  L.stringCount = displayStrings != null ? Math.max(1, Math.min(displayStrings, songStrings)) : songStrings;
  const sorted = [...song.tuning.strings].sort((a, b) => a.n - b.n);
  L.openNames = sorted.slice(0, L.stringCount).map((s) => stripOctave(s.note));
  L.openMidi = sorted.slice(0, L.stringCount).map((s) => s.midi);

  const epm = Math.max(1, eighthsPerMeasure(song));
  const mw = epm * PX_PER_EIGHTH + BARLINE_GAP;
  L.measureWidth = mw;
  const avail = width - LEFT_MARGIN - RIGHT_MARGIN;
  const mps = Math.max(1, Math.floor(avail / mw));
  L.measuresPerSystem = mps;
  const notePad = BARLINE_GAP * 0.6;
  const noteArea = mw - BARLINE_GAP;
  const hookWeight = 0.45;

  // pass 1: measure index + beat per event
  let absPos = 0;
  const evMeasure: number[] = [];
  const evBeat: number[] = [];
  for (const ev of song.events) {
    evMeasure.push(Math.floor(absPos / epm));
    evBeat.push(Math.floor(absPos / 2));
    absPos += Math.max(1, ev.d);
  }
  L.totalMeasures = Math.max(1, Math.floor((absPos + epm - 1) / epm));
  L.systemCount = Math.max(1, Math.floor((L.totalMeasures + mps - 1) / mps));

  const grouped: number[][] = Array.from({ length: L.totalMeasures }, () => []);
  evMeasure.forEach((m, i) => {
    if (m < grouped.length) grouped[m].push(i);
  });

  // pass 2: position each measure's notes by cumulative weight
  const xForEvent = new Array<number>(song.events.length).fill(LEFT_MARGIN);
  const sysForEvent = new Array<number>(song.events.length).fill(0);
  for (let m = 0; m < L.totalMeasures; m++) {
    const idxs = grouped[m];
    if (idxs.length === 0) continue;
    const system = Math.floor(m / mps);
    const col = m % mps;
    const measureX = LEFT_MARGIN + col * mw;
    const weights = idxs.map((i) => (isHook(song.events[i].tech) ? hookWeight : Math.max(1, song.events[i].d)));
    const total = Math.max(0.001, weights.reduce((a, b) => a + b, 0));
    let cum = 0;
    idxs.forEach((i, j) => {
      xForEvent[i] = measureX + notePad + (cum / total) * noteArea;
      sysForEvent[i] = system;
      cum += weights[j];
    });
  }

  const beats: number[] = [];
  song.events.forEach((ev, i) => {
    const system = sysForEvent[i];
    const x = xForEvent[i];
    const topY = L.stringY(system, 0);
    const botY = L.stringY(system, L.stringCount - 1);
    L.columns.push({ eventIndex: i, system, x, dur: ev.d, tech: ev.tech, topY, botY, beamGroup: -1 });
    beats.push(evBeat[i]);
    ev.notes.forEach((n, ni) => {
      const si = n.str - 1;
      if (si < 0 || si >= L.stringCount) return; // hidden string (e.g. 5th on a 4-string)
      const y = L.stringY(system, si);
      L.notes.push({
        eventIndex: i,
        noteIndex: ni,
        stringIdx: si,
        fret: n.fret,
        lh: n.lh,
        rh: n.rh,
        rect: { x: x - 8, y: y - 8, w: 16, h: 16 },
      });
    });
  });

  for (let s = 0; s < L.systemCount; s++) {
    const m = L.measuresInSystem(s);
    if (m > 1) for (let k = 1; k < m; k++) L.barlines.push({ system: s, x: LEFT_MARGIN + k * mw });
  }

  // beam runs of consecutive eighth columns sharing a system + beat
  let group = 0;
  let k = 0;
  while (k < L.columns.length) {
    if (L.columns[k].dur === 1) {
      let j = k;
      while (
        j + 1 < L.columns.length &&
        L.columns[j + 1].dur === 1 &&
        L.columns[j + 1].system === L.columns[k].system &&
        beats[j + 1] === beats[k]
      )
        j += 1;
      if (j > k) {
        group += 1;
        for (let m = k; m <= j; m++) L.columns[m].beamGroup = group;
      }
      k = j + 1;
    } else {
      k += 1;
    }
  }
  return L;
}
