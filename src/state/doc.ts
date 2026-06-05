// Port of SongDocument.swift — the currently-loaded song, the selection, and
// every in-place edit operation used by Edit mode, the Neck chord-adder, and
// part switching. Mutations notify the audio engine so playback stays in sync.

import { create } from "zustand";
import { TabSong, TabNote, TabEvent, partNames, resolvePart } from "../model/tabsong";
import { audioEngine } from "../audio/AudioEngine";

export interface NoteRef {
  event: number;
  note: number;
}
export const refEq = (a: NoteRef | null, b: NoteRef | null) =>
  a === b || (!!a && !!b && a.event === b.event && a.note === b.note);

interface DocState {
  song: TabSong | null;
  filename: string | null; // suggested download name
  selection: NoteRef | null;
  dirty: boolean;
  activePart: number;

  // derived helpers
  partNames: () => string[];
  hasParts: () => boolean;
  selectedNote: () => TabNote | null;

  loadSong: (s: TabSong, filename?: string | null) => void;
  selectPart: (i: number) => void;
  setSelection: (r: NoteRef | null) => void;

  mutate: (block: (s: TabSong) => void) => void;
  updateSelectedNote: (block: (n: TabNote) => void) => void;
  updateSelectedEvent: (block: (e: TabEvent) => void) => void;
  deleteSelectedNote: () => void;
  insertEvent: () => void;
  addNoteToSelectedEvent: () => void;

  setFret: (ref: NoteRef, fret: number) => void;
  nudgeFret: (ref: NoteRef, by: number) => void;
  deleteNote: (ref: NoteRef) => void;
  moveNote: (ref: NoteRef, toString: number, toEvent: number) => NoteRef | null;
  addChordEvent: (stops: { str: number; fret: number }[], openMidis: number[], dur: number) => void;
  addNoteAfter: (eventIdx: number, str: number, fret?: number, dur?: number) => NoteRef | null;
  selectStep: (delta: number) => void;
  setTech: (ref: NoteRef, t: string) => void;
  setRH: (ref: NoteRef, r: string) => void;
}

function clone(s: TabSong): TabSong {
  return JSON.parse(JSON.stringify(s));
}
function openMidiOf(s: TabSong, str: number): number | undefined {
  return s.tuning.strings.find((t) => t.n === str)?.midi;
}

export const useDoc = create<DocState>()((set, get) => ({
  song: null,
  filename: null,
  selection: null,
  dirty: false,
  activePart: 0,

  partNames: () => (get().song ? partNames(get().song!) : []),
  hasParts: () => (get().song?.parts?.length ?? 0) > 1,
  selectedNote: () => {
    const { selection: sel, song } = get();
    if (!sel || !song) return null;
    if (sel.event >= song.events.length || sel.note >= song.events[sel.event].notes.length) return null;
    return song.events[sel.event].notes[sel.note];
  },

  loadSong: (s, filename = null) => {
    const resolved = resolvePart(s, 0);
    set({ song: resolved, filename, activePart: 0, selection: null, dirty: false });
  },

  selectPart: (i) => {
    const s = get().song;
    if (!s || !s.parts || i < 0 || i >= s.parts.length) return;
    const next = { ...s, events: s.parts[i].events, lyrics: s.parts[i].lyrics ?? s.lyrics };
    set({ song: next, activePart: i, selection: null });
    audioEngine.refresh(next);
  },

  setSelection: (r) => set({ selection: r }),

  mutate: (block) => {
    const s = get().song;
    if (!s) return;
    const next = clone(s);
    block(next);
    set({ song: next, dirty: true });
    audioEngine.refresh(next);
  },

  updateSelectedNote: (block) => {
    const sel = get().selection;
    if (!sel) return;
    get().mutate((s) => {
      if (sel.event >= s.events.length || sel.note >= s.events[sel.event].notes.length) return;
      block(s.events[sel.event].notes[sel.note]);
    });
  },
  updateSelectedEvent: (block) => {
    const sel = get().selection;
    if (!sel) return;
    get().mutate((s) => {
      if (sel.event >= s.events.length) return;
      block(s.events[sel.event]);
    });
  },

  deleteSelectedNote: () => {
    const sel = get().selection;
    if (!sel) return;
    get().mutate((s) => {
      if (sel.event >= s.events.length) return;
      s.events[sel.event].notes.splice(sel.note, 1);
      if (s.events[sel.event].notes.length === 0) s.events.splice(sel.event, 1);
    });
    set({ selection: null });
  },

  insertEvent: () => {
    const s = get().song;
    const open = s ? [...s.tuning.strings].sort((a, b) => a.n - b.n) : [];
    const mid = open[2] ?? open[0] ?? { n: 1, note: "G3", midi: 55 };
    const newNote: TabNote = { str: mid.n, fret: 0, midi: mid.midi };
    const sel = get().selection;
    get().mutate((song) => {
      const at = sel ? sel.event + 1 : song.events.length;
      song.events.splice(Math.min(at, song.events.length), 0, { d: 1, notes: [newNote] });
    });
    if (sel) set({ selection: { event: sel.event + 1, note: 0 } });
  },

  addNoteToSelectedEvent: () => {
    const sel = get().selection;
    const s = get().song;
    if (!sel || !s || sel.event >= s.events.length) return;
    const open = [...s.tuning.strings].sort((a, b) => a.n - b.n);
    const used = new Set(s.events[sel.event].notes.map((n) => n.str));
    const free = open.find((o) => !used.has(o.n)) ?? open[0];
    get().mutate((song) => {
      song.events[sel.event].notes.push({ str: free.n, fret: 0, midi: free.midi });
    });
    const count = get().song?.events[sel.event].notes.length ?? 1;
    set({ selection: { event: sel.event, note: count - 1 } });
  },

  setFret: (ref, fret) => {
    get().mutate((s) => {
      if (ref.event >= s.events.length || ref.note >= s.events[ref.event].notes.length) return;
      const f = Math.max(0, Math.min(24, fret));
      const note = s.events[ref.event].notes[ref.note];
      note.fret = f;
      const o = openMidiOf(s, note.str);
      if (o != null) note.midi = o + f;
    });
  },
  nudgeFret: (ref, by) => {
    const s = get().song;
    if (!s || ref.event >= s.events.length || ref.note >= s.events[ref.event].notes.length) return;
    get().setFret(ref, s.events[ref.event].notes[ref.note].fret + by);
  },

  deleteNote: (ref) => {
    get().mutate((s) => {
      if (ref.event >= s.events.length || ref.note >= s.events[ref.event].notes.length) return;
      s.events[ref.event].notes.splice(ref.note, 1);
      if (s.events[ref.event].notes.length === 0) s.events.splice(ref.event, 1);
    });
    set({ selection: null });
  },

  moveNote: (ref, newStr, newEvent) => {
    const s0 = get().song;
    if (!s0 || ref.event >= s0.events.length || ref.note >= s0.events[ref.event].notes.length) return null;
    let result: NoteRef | null = null;
    get().mutate((s) => {
      const note: TabNote = { ...s.events[ref.event].notes[ref.note] };
      note.str = newStr;
      const o = openMidiOf(s, newStr);
      if (o != null) note.midi = o + note.fret;

      if (newEvent === ref.event) {
        s.events[ref.event].notes[ref.note] = note;
        result = ref;
        return;
      }
      s.events[ref.event].notes.splice(ref.note, 1);
      let target = newEvent;
      if (s.events[ref.event].notes.length === 0) {
        s.events.splice(ref.event, 1);
        if (target > ref.event) target -= 1;
      }
      if (target < 0 || target >= s.events.length) {
        result = null;
        return;
      }
      const hit = s.events[target].notes.findIndex((n) => n.str === newStr);
      if (hit >= 0) {
        s.events[target].notes[hit] = note;
        result = { event: target, note: hit };
      } else {
        s.events[target].notes.push(note);
        result = { event: target, note: s.events[target].notes.length - 1 };
      }
    });
    set({ selection: result });
    return result;
  },

  addChordEvent: (stops, openMidis, dur) => {
    if (stops.length === 0) return;
    const sel = get().selection;
    get().mutate((s) => {
      const notes: TabNote[] = [...stops]
        .sort((a, b) => a.str - b.str)
        .map((sf) => {
          const idx = sf.str - 1;
          const mid = (idx >= 0 && idx < openMidis.length ? openMidis[idx] : 55) + sf.fret;
          return { str: sf.str, fret: sf.fret, midi: mid };
        });
      const at = sel ? sel.event + 1 : s.events.length;
      s.events.splice(Math.min(at, s.events.length), 0, { d: dur, notes });
    });
  },

  addNoteAfter: (eventIdx, str, fret = 0, dur = 1) => {
    const s0 = get().song;
    const mid = (s0 ? openMidiOf(s0, str) ?? 55 : 55) + fret;
    let newRef: NoteRef | null = null;
    get().mutate((s) => {
      const at = Math.min(Math.max(0, eventIdx + 1), s.events.length);
      s.events.splice(at, 0, { d: dur, notes: [{ str, fret, midi: mid }] });
      newRef = { event: at, note: 0 };
    });
    set({ selection: newRef });
    return newRef;
  },

  selectStep: (delta) => {
    const s = get().song;
    if (!s || s.events.length === 0) return;
    const cur = get().selection?.event ?? (delta > 0 ? -1 : s.events.length);
    const ne = Math.max(0, Math.min(s.events.length - 1, cur + delta));
    set({ selection: { event: ne, note: 0 } });
  },

  setTech: (ref, t) => {
    get().mutate((s) => {
      if (ref.event >= s.events.length) return;
      s.events[ref.event].tech = s.events[ref.event].tech === t ? null : t;
    });
  },
  setRH: (ref, r) => {
    get().mutate((s) => {
      if (ref.event >= s.events.length || ref.note >= s.events[ref.event].notes.length) return;
      const note = s.events[ref.event].notes[ref.note];
      note.rh = note.rh === r ? null : r;
    });
  },
}));

// Serialize the current song back to a .tabsong (download).
export function serializeSong(s: TabSong): string {
  return JSON.stringify(s, null, 2);
}
