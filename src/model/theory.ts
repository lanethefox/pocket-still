// Port of Theory.swift — music-theory helpers used by the Theory tab and the
// chord annotations.

import { ChordNamer } from "./chords";

export const degreeLabels = ["1", "♭2", "2", "♭3", "3", "4", "♯4", "5", "♭6", "6", "♭7", "7"];
const intervalNames = [
  "unison", "minor 2nd", "major 2nd", "minor 3rd", "major 3rd", "perfect 4th",
  "tritone", "perfect 5th", "minor 6th", "major 6th", "minor 7th", "major 7th",
];

export const Theory = {
  degreeLabels,
  semis(pc: number, root: number): number {
    return (((pc - root) % 12) + 12) % 12;
  },
  degree(pc: number, root: number): string {
    return degreeLabels[Theory.semis(pc, root)];
  },
  interval(pc: number, root: number): string {
    return intervalNames[Theory.semis(pc, root)];
  },
  pcName(pc: number): string {
    return ChordNamer.names[((pc % 12) + 12) % 12];
  },

  diatonic(root: number, minor: boolean): { num: string; name: string; role: string }[] {
    const majSteps = [0, 2, 4, 5, 7, 9, 11];
    const minSteps = [0, 2, 3, 5, 7, 8, 10];
    const majQual = ["", "m", "m", "", "", "m", "°"];
    const minNums = ["1m", "2°", "♭3", "4m", "5m", "♭6", "♭7"];
    const minQual = ["m", "°", "", "m", "m", "", ""];
    const roles = minor
      ? ["tonic", "supertonic", "mediant (rel. major)", "subdominant", "dominant", "submediant", "subtonic"]
      : ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "leading tone"];
    const steps = minor ? minSteps : majSteps;
    return Array.from({ length: 7 }, (_, i) => {
      const name = Theory.pcName(root + steps[i]) + (minor ? minQual[i] : majQual[i]);
      const num = minor ? minNums[i] : `${i + 1}${majQual[i]}`;
      return { num, name, role: roles[i] };
    });
  },

  techExplain(t: string): [string, string] {
    switch (t) {
      case "H":
        return ["Hammer-on", "Sound a higher note by hammering a fretting finger down onto the string — no new pick stroke. The pitch rises from the previous fretted note."];
      case "Po":
        return ["Pull-off", "Sound a lower note by pulling a fretting finger off the string, letting a lower fretted/open note ring — again without re-picking."];
      case "Sl":
        return ["Slide", "Pick a note, then slide the fretting finger along the string to another fret so the pitch glides up or down continuously."];
      case "T":
        return ["Thumb", "Clawhammer thumb stroke — usually the 5th-string drone, plucked by the thumb on the off-beat (the 'ditty' of bum-ditty)."];
      default:
        return ["Technique", t];
    }
  },
  lhExplain(n: number): string {
    return ["1: index", "2: middle", "3: ring", "4: pinky"][n - 1] ?? `fretting finger ${n}`;
  },
  rhExplain(s: string): string {
    switch (s) {
      case "T": return "Thumb (drone / off-beat)";
      case "I": return "Index finger strike";
      case "M": return "Middle finger strike";
      default: return s;
    }
  },
  durName(d: number): string {
    switch (d) {
      case 1: return "eighth note";
      case 2: return "quarter note";
      case 3: return "dotted quarter";
      case 4: return "half note";
      default: return `${d}×eighth`;
    }
  },
};
