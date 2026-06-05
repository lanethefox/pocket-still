// App state persisted to localStorage (replacing UserDefaults). Covers the two
// player profiles, each player's instrument/style config and quest progress, the
// editable note-colour palette, and the cross-tab UI toggles.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PlayStyleKey } from "../model/curriculum";

export type Instrument = "banjo5" | "tenor4";
export const instrumentName = (i: Instrument) => (i === "banjo5" ? "5-string banjo" : "4-string tenor");
export const instrumentShort = (i: Instrument) => (i === "banjo5" ? "5-string" : "4-string");
export const instrumentStrings = (i: Instrument) => (i === "banjo5" ? 5 : 4);

export type PlayStyle = PlayStyleKey; // "clawhammer" | "pick"
export const styleName = (s: PlayStyle) => (s === "clawhammer" ? "Clawhammer" : "Pick / strum");

export const PLAYER_COUNT = 2;

export type Mode = "quest" | "play" | "edit" | "neck" | "theory";

interface PlayerConfig {
  instrument: Instrument;
  style: PlayStyle;
}

const DEFAULT_HEX: string[] = Array.from({ length: 12 }, (_, i) => hsvToHex(i / 12, 0.62, 0.95));

interface AppState {
  // profiles
  activePlayer: number;
  names: string[];
  configs: PlayerConfig[];
  progress: string[][]; // per-player set of completed milestone ids

  // colour coding
  colorEnabled: boolean;
  colorHex: string[];

  // UI toggles (persisted)
  mode: Mode;
  showNoteNames: boolean;
  showLyrics: boolean;
  showChords: boolean;
  panelHeight: number;

  // actions
  setActivePlayer: (i: number) => void;
  setName: (i: number, name: string) => void;
  setInstrument: (i: Instrument) => void;
  setStyle: (s: PlayStyle) => void;
  toggleDone: (id: string) => void;
  setDone: (id: string, v: boolean) => void;
  isDone: (id: string) => boolean;
  resetCurrentPlayer: () => void;

  setColorEnabled: (v: boolean) => void;
  setColorHex: (i: number, hex: string) => void;
  resetColors: () => void;

  setMode: (m: Mode) => void;
  setShowNoteNames: (v: boolean) => void;
  setShowLyrics: (v: boolean) => void;
  setShowChords: (v: boolean) => void;
  setPanelHeight: (v: number) => void;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      activePlayer: 0,
      names: ["Player 1", "Player 2"],
      configs: [
        { instrument: "banjo5", style: "clawhammer" },
        { instrument: "banjo5", style: "clawhammer" },
      ],
      progress: [[], []],

      colorEnabled: false,
      colorHex: DEFAULT_HEX,

      mode: "quest",
      showNoteNames: false,
      showLyrics: false,
      showChords: false,
      panelHeight: 320,

      setActivePlayer: (i) => set({ activePlayer: Math.max(0, Math.min(PLAYER_COUNT - 1, i)) }),
      setName: (i, name) =>
        set((s) => {
          const names = [...s.names];
          names[i] = name;
          return { names };
        }),
      setInstrument: (instrument) =>
        set((s) => {
          const configs = s.configs.map((c, idx) => (idx === s.activePlayer ? { ...c, instrument } : c));
          return { configs };
        }),
      setStyle: (style) =>
        set((s) => {
          const configs = s.configs.map((c, idx) => (idx === s.activePlayer ? { ...c, style } : c));
          return { configs };
        }),
      toggleDone: (id) => get().setDone(id, !get().isDone(id)),
      setDone: (id, v) =>
        set((s) => {
          const cur = new Set(s.progress[s.activePlayer] ?? []);
          if (v) cur.add(id);
          else cur.delete(id);
          const progress = s.progress.map((p, idx) => (idx === s.activePlayer ? [...cur] : p));
          return { progress };
        }),
      isDone: (id) => (get().progress[get().activePlayer] ?? []).includes(id),
      resetCurrentPlayer: () =>
        set((s) => ({ progress: s.progress.map((p, idx) => (idx === s.activePlayer ? [] : p)) })),

      setColorEnabled: (colorEnabled) => set({ colorEnabled }),
      setColorHex: (i, hex) =>
        set((s) => {
          const colorHex = [...s.colorHex];
          colorHex[i] = hex;
          return { colorHex };
        }),
      resetColors: () => set({ colorHex: DEFAULT_HEX }),

      setMode: (mode) => set({ mode }),
      setShowNoteNames: (showNoteNames) => set({ showNoteNames }),
      setShowLyrics: (showLyrics) => set({ showLyrics }),
      setShowChords: (showChords) => set({ showChords }),
      setPanelHeight: (panelHeight) => set({ panelHeight: Math.min(640, Math.max(150, panelHeight)) }),
    }),
    { name: "tabplayer.v1" }
  )
);

// Convenience selectors
export function activeConfig(s: AppState): PlayerConfig {
  return s.configs[s.activePlayer] ?? { instrument: "banjo5", style: "clawhammer" };
}

// HSV → #RRRGGBB, matching the native default 12-colour wheel.
export function hsvToHex(h: number, sat: number, v: number): string {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - sat);
  const q = v * (1 - f * sat);
  const t = v * (1 - (1 - f) * sat);
  let r = 0, g = 0, b = 0;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  const hex = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}
