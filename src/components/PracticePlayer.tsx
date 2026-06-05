import { useEffect, useState } from "react";
import { audioEngine } from "../audio/AudioEngine";
import { useAudio } from "../state/useAudio";
import { useStore } from "../state/store";
import { TabSong } from "../model/tabsong";
import { Milestone } from "../model/curriculum";
import { NoteRef } from "../state/doc";
import { TabCanvas } from "./TabCanvas";
import { Seg, Toggle } from "./common";
import { ColorPalette } from "./ColorPalette";

export function PracticePlayer({ song, milestone, isExercise, onClose }: {
  song: TabSong; milestone: Milestone; isExercise: boolean; onClose: () => void;
}) {
  const a = useAudio();
  const [selection, setSelection] = useState<NoteRef | null>(null);
  const [showNoteNames, setShowNoteNames] = useState(false);
  const [showChords, setShowChords] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const colorEnabled = useStore((s) => s.colorEnabled);
  const colorHex = useStore((s) => s.colorHex);
  const setDone = useStore((s) => s.setDone);

  // start once
  useEffect(() => {
    audioEngine.stop();
    audioEngine.load(song);
    audioEngine.setLoopOn(isExercise);
    setShowChords(song.events.some((e) => e.notes.length >= 2));
    return () => audioEngine.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="overlay">
      <div className="gap12" style={{ padding: "10px 16px" }}>
        <span style={{ fontSize: 26 }}>{isExercise ? "🔁" : "▶"}</span>
        <div className="col" style={{ gap: 1, flex: 1 }}>
          <b>{milestone.title}</b>
          <span className="muted tiny">{isExercise ? "Practice drill — loops until you stop" : "Play-along"}</span>
        </div>
        <button className="iconbtn" title="Back to Quest" onClick={() => { audioEngine.stop(); onClose(); }}>✕</button>
      </div>
      <div className="control-bar">
        <button className="iconbtn" onClick={() => audioEngine.seekToStart()}>⏮</button>
        <button className="iconbtn" style={{ fontSize: 28 }} onClick={() => audioEngine.togglePlay()}>{a.isPlaying ? "⏸" : "▶"}</button>
        <button className="iconbtn" onClick={() => audioEngine.stop()}>⏹</button>
        <Toggle checked={a.loopOn} onChange={(v) => audioEngine.setLoopOn(v)}>🔁 Loop</Toggle>
        <span style={{ width: 1, height: 22, background: "var(--border)" }} />
        <span>⏱</span>
        <input type="range" min={40} max={220} step={1} value={a.tempo} style={{ width: 130 }} onChange={(e) => audioEngine.setTempo(parseFloat(e.target.value))} />
        <span style={{ width: 30 }}>{Math.round(a.tempo)}</span>
        <Seg value={showNoteNames} options={[{ label: "123", value: false }, { label: "A♭C", value: true }]} onChange={setShowNoteNames} />
        <button className={`btn small ${showChords ? "primary" : ""}`} onClick={() => setShowChords(!showChords)}># Chords</button>
        <div className="gap8" style={{ gap: 6 }}>
          <Toggle checked={colorEnabled} onChange={(v) => useStore.getState().setColorEnabled(v)}><span className="tiny">🎨</span></Toggle>
          <button className="btn small" onClick={() => setShowPalette(true)}>Edit…</button>
        </div>
      </div>
      <div className="tab-scroll">
        <TabCanvas
          song={song}
          playheadEvent={a.isPlaying ? a.playheadEvent : null}
          showNoteNames={showNoteNames}
          liveOpenMidi={a.liveTuning.open}
          colorEnabled={colorEnabled}
          noteColors={colorHex}
          showChords={showChords}
          selection={selection}
          onSelect={setSelection}
        />
      </div>
      <div className="gap12" style={{ padding: "10px 16px", borderTop: "1px solid var(--border)" }}>
        {milestone.body && <span className="muted tiny" style={{ flex: 1 }}>{milestone.body}</span>}
        <span className="spacer" />
        <button className="btn small" onClick={() => { audioEngine.stop(); onClose(); }}>Back</button>
        <button className="btn small primary" onClick={() => { setDone(milestone.id, true); audioEngine.stop(); onClose(); }}>
          ✓ Finish — back to Quest
        </button>
      </div>
      {showPalette && <ColorPalette onClose={() => setShowPalette(false)} />}
    </div>
  );
}
