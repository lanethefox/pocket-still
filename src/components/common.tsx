// Small shared UI primitives + the tab-sheet wrapper that wires the canvas to
// the document/audio/colour state.

import { ReactNode } from "react";
import { TabSong } from "../model/tabsong";
import { TabCanvas } from "./TabCanvas";
import { NoteRef } from "../state/doc";
import { useStore } from "../state/store";

export function Seg<T extends string | number | boolean>(props: {
  value: T;
  options: { label: ReactNode; value: T }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {props.options.map((o, i) => (
        <button
          key={i}
          className={o.value === props.value ? "active" : ""}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SliderField(props: {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  width?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="field">
      <div className="label">{props.label}</div>
      <div className="slider-row">
        <span className="val" style={{ minWidth: 38 }}>{props.display}</span>
        <input
          type="range"
          min={props.min}
          max={props.max}
          step={props.step}
          value={props.value}
          style={{ width: props.width ?? 150 }}
          onChange={(e) => props.onChange(parseFloat(e.target.value))}
        />
      </div>
    </div>
  );
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.children}
    </label>
  );
}

// The shared tab sheet — pulls colour-coding straight from the store so every
// surface (Play / Edit / Theory / Practice) shows notes the same way.
export function TabSheet(props: {
  song: TabSong;
  editable?: boolean;
  playheadEvent?: number | null;
  showNoteNames?: boolean;
  liveOpenMidi?: number[];
  showChords?: boolean;
  selection?: NoteRef | null;
  onSelect?: (r: NoteRef | null) => void;
  showHeader?: boolean;
}) {
  const colorEnabled = useStore((s) => s.colorEnabled);
  const colorHex = useStore((s) => s.colorHex);
  return (
    <TabCanvas
      {...props}
      colorEnabled={colorEnabled}
      noteColors={colorHex}
    />
  );
}
