import { useState } from "react";
import { useDoc } from "../state/doc";
import { useStore } from "../state/store";
import { Seg, Toggle } from "./common";
import { ColorPalette } from "./ColorPalette";

export function TabControlBar() {
  const doc = useDoc();
  const showNoteNames = useStore((s) => s.showNoteNames);
  const setShowNoteNames = useStore((s) => s.setShowNoteNames);
  const showLyrics = useStore((s) => s.showLyrics);
  const setShowLyrics = useStore((s) => s.setShowLyrics);
  const showChords = useStore((s) => s.showChords);
  const setShowChords = useStore((s) => s.setShowChords);
  const colorEnabled = useStore((s) => s.colorEnabled);
  const setColorEnabled = useStore((s) => s.setColorEnabled);
  const [showPalette, setShowPalette] = useState(false);

  const names = doc.partNames();
  const hasParts = doc.hasParts();
  const hasLyrics = (doc.song?.lyrics?.length ?? 0) > 0;

  return (
    <div className="control-bar">
      {hasParts && (
        <Seg
          value={doc.activePart}
          options={names.map((n, i) => ({ label: n, value: i }))}
          onChange={(i) => doc.selectPart(i)}
        />
      )}
      <Seg
        value={showNoteNames}
        options={[{ label: "123", value: false }, { label: "A♭C", value: true }]}
        onChange={setShowNoteNames}
      />
      {hasLyrics && (
        <button className={`btn small ${showLyrics ? "primary" : ""}`} onClick={() => setShowLyrics(!showLyrics)}>
          ❝ Lyrics
        </button>
      )}
      <button className={`btn small ${showChords ? "primary" : ""}`} onClick={() => setShowChords(!showChords)}>
        # Chords
      </button>
      <div className="gap8" style={{ gap: 6 }}>
        <Toggle checked={colorEnabled} onChange={setColorEnabled}><span className="tiny">🎨 Color</span></Toggle>
        <button className="btn small" onClick={() => setShowPalette(true)}>Edit…</button>
      </div>
      {showPalette && <ColorPalette onClose={() => setShowPalette(false)} />}
    </div>
  );
}
