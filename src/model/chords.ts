// Port of ChordNamer (FretboardView.swift).

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const ChordNamer = {
  names: NAMES,
  note(midi: number): string {
    return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
  },
  pcName(pc: number): string {
    return NAMES[((pc % 12) + 12) % 12];
  },
  name(midis: number[]): string {
    const pcs = new Set(midis.map((m) => ((m % 12) + 12) % 12));
    if (pcs.size === 0) return "—";
    if (pcs.size === 1) return ChordNamer.pcName([...pcs][0]);
    const bass = (Math.min(...midis) % 12 + 12) % 12;
    const templates: [string, Set<number>][] = [
      ["maj7", new Set([0, 4, 7, 11])],
      ["7", new Set([0, 4, 7, 10])],
      ["m(maj7)", new Set([0, 3, 7, 11])],
      ["m7", new Set([0, 3, 7, 10])],
      ["m7b5", new Set([0, 3, 6, 10])],
      ["dim7", new Set([0, 3, 6, 9])],
      ["6", new Set([0, 4, 7, 9])],
      ["m6", new Set([0, 3, 7, 9])],
      ["9", new Set([0, 2, 4, 7, 10])],
      ["", new Set([0, 4, 7])],
      ["m", new Set([0, 3, 7])],
      ["dim", new Set([0, 3, 6])],
      ["aug", new Set([0, 4, 8])],
      ["sus4", new Set([0, 5, 7])],
      ["sus2", new Set([0, 2, 7])],
      ["5", new Set([0, 7])],
    ];
    for (let root = 0; root < 12; root++) {
      const rel = new Set([...pcs].map((p) => ((p - root + 12) % 12)));
      for (const [suffix, t] of templates) {
        if (rel.size === t.size && [...rel].every((x) => t.has(x))) {
          const slash = ((bass - root + 12) % 12) !== 0 ? `/${ChordNamer.pcName(bass)}` : "";
          return ChordNamer.pcName(root) + suffix + slash;
        }
      }
    }
    return [...pcs].sort((a, b) => a - b).map((p) => ChordNamer.pcName(p)).join(" ");
  },
};

// chord quality -> intervals from the root (Neck mode chord picker)
export const QUALITIES: { label: string; key: string; ivals: number[] }[] = [
  { label: "Major", key: "", ivals: [0, 4, 7] },
  { label: "Minor", key: "m", ivals: [0, 3, 7] },
  { label: "7", key: "7", ivals: [0, 4, 7, 10] },
  { label: "maj7", key: "maj7", ivals: [0, 4, 7, 11] },
  { label: "m7", key: "m7", ivals: [0, 3, 7, 10] },
  { label: "6", key: "6", ivals: [0, 4, 7, 9] },
  { label: "m6", key: "m6", ivals: [0, 3, 7, 9] },
  { label: "dim", key: "dim", ivals: [0, 3, 6] },
  { label: "aug", key: "aug", ivals: [0, 4, 8] },
  { label: "sus2", key: "sus2", ivals: [0, 2, 7] },
  { label: "sus4", key: "sus4", ivals: [0, 5, 7] },
];
