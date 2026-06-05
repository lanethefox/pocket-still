import { useEffect, useRef, useState } from "react";
import { audioEngine } from "./audio/AudioEngine";
import { useAudio } from "./state/useAudio";
import { useDoc, serializeSong } from "./state/doc";
import { useStore, activeConfig, instrumentStrings, Mode } from "./state/store";
import { Curriculum, loadCurriculum } from "./model/curriculum";
import { TabSong, presetsForStrings } from "./model/tabsong";
import { loadLibrarySong, LIBRARY } from "./model/library";
import { TabSheet } from "./components/common";
import { TabControlBar } from "./components/TabControlBar";
import { PlayPanel } from "./components/PlayMode";
import { EditPanel, EditHelpBar } from "./components/EditMode";
import { NeckMode } from "./components/NeckMode";
import { TheoryMode } from "./components/TheoryMode";
import { QuestMode, PracticeLaunch } from "./components/QuestMode";
import { PracticePlayer } from "./components/PracticePlayer";
import { TabCanvas } from "./components/TabCanvas";

const MODES: { key: Mode; label: string }[] = [
  { key: "quest", label: "Quest" },
  { key: "play", label: "Play" },
  { key: "edit", label: "Edit" },
  { key: "neck", label: "Neck" },
  { key: "theory", label: "Theory" },
];

export function App() {
  const a = useAudio();
  const doc = useDoc();
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const cfg = useStore(activeConfig);
  const isDone = useStore((s) => s.isDone);
  const names = useStore((s) => s.names);
  const active = useStore((s) => s.activePlayer);

  const [curriculum, setCurriculum] = useState<Curriculum | null>(null);
  const [practice, setPractice] = useState<PracticeLaunch | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [printSong, setPrintSong] = useState<TabSong | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { loadCurriculum().then(setCurriculum); }, []);

  // Entering Play with nothing loaded → default to a library song.
  useEffect(() => {
    if (mode === "play" && !doc.song) {
      loadLibrarySong(LIBRARY[0].resource).then((s) => {
        if (s) { doc.loadSong(s, `${LIBRARY[0].resource}.tabsong`); audioEngine.load(useDoc.getState().song!); }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Instrument change → snap the live tuning to a matching one.
  useEffect(() => {
    const strings = instrumentStrings(cfg.instrument);
    if (a.liveTuning.open.length !== strings) {
      audioEngine.setLiveTuning(presetsForStrings(strings)[0] ?? a.liveTuning);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.instrument]);

  // Auto-show chord names on backup/rhythm parts.
  useEffect(() => {
    const n = doc.partNames()[doc.activePart]?.toLowerCase() ?? "";
    if (n.includes("back") || n.includes("rhythm") || n.includes("chord")) useStore.getState().setShowChords(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.activePart]);

  // Click a note while playing → jump to Theory.
  useEffect(() => {
    if (doc.selection && mode === "play") setMode("theory");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.selection]);

  // Print lifecycle.
  useEffect(() => {
    if (!printSong) return;
    const t = setTimeout(() => window.print(), 120);
    const after = () => setPrintSong(null);
    window.addEventListener("afterprint", after);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", after); };
  }, [printSong]);

  async function onFile(file: File) {
    try {
      const text = await file.text();
      const song = JSON.parse(text) as TabSong;
      doc.loadSong(song, file.name);
      audioEngine.load(useDoc.getState().song!);
    } catch {
      alert("Couldn't read that .tabsong file.");
    }
  }
  function openFile() { fileRef.current?.click(); }
  function download() {
    const s = doc.song;
    if (!s) return;
    const blob = new Blob([serializeSong(s)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a2 = document.createElement("a");
    a2.href = url;
    a2.download = doc.filename ?? `${s.title}.tabsong`;
    a2.click();
    URL.revokeObjectURL(url);
  }

  // ----- player chip XP -----
  const allMs = curriculum ? curriculum.quests.flatMap((q) => curriculum.resolvedStages(q, cfg.style).flatMap((st) => st.milestones)) : [];
  const xp = allMs.filter((m) => isDone(m.id)).reduce((acc, m) => acc + m.xp, 0);
  const level = 1 + Math.floor(xp / 100);
  const intoLevel = (xp % 100) / 100;

  const showActions = doc.song && (mode === "play" || mode === "edit" || mode === "theory");
  const panelHeight = useStore((s) => s.panelHeight);

  return (
    <div className="app">
      <input ref={fileRef} type="file" accept=".tabsong,application/json" style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />

      {/* Toolbar */}
      <div className="toolbar">
        <span className="brand">🪕</span>
        <div className="modebar">
          {MODES.map((m) => (
            <button key={m.key} className={mode === m.key ? "active" : ""} onClick={() => setMode(m.key)}>{m.label}</button>
          ))}
        </div>
        <span className="spacer" />
        <button className="player-chip" onClick={() => setMode("quest")} title={`${names[active]} · ${xp} XP`}>
          <span>👤</span>
          <span className="col" style={{ gap: 2, alignItems: "flex-start" }}>
            <span className="tiny"><b>{names[active]}</b> <span className="muted">Lv {level}</span></span>
            <span className="xpbar"><div style={{ width: `${intoLevel * 100}%` }} /></span>
          </span>
        </button>
        {showActions && (
          <>
            <button className="iconbtn" title="Download .tabsong" onClick={download}>⬇</button>
            <button className="iconbtn" title="Print / Export PDF" onClick={() => doc.song && setPrintSong(doc.song)}>🖨</button>
          </>
        )}
        <button className="iconbtn" title="Open file" onClick={openFile}>📂</button>
      </div>

      {/* Body */}
      {mode === "quest" && curriculum && (
        <QuestMode curriculum={curriculum} onPractice={setPractice} />
      )}
      {mode === "quest" && !curriculum && <div className="mode-body muted" style={{ padding: 24 }}>Loading curriculum…</div>}

      {mode === "neck" && doc.song && <NeckMode />}
      {mode === "theory" && doc.song && <TheoryMode />}

      {(mode === "play" || mode === "edit") && (doc.song ? (
        <div className="tab-area"
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}
        >
          <TabControlBar />
          {mode === "edit" && <EditHelpBar />}
          <div className="tab-scroll">
            <TabSheet
              song={doc.song}
              editable={mode === "edit"}
              playheadEvent={a.isPlaying ? a.playheadEvent : null}
              showNoteNames={useStore.getState().showNoteNames}
              liveOpenMidi={a.liveTuning.open}
              showChords={useStore.getState().showChords}
              selection={doc.selection}
              onSelect={(r) => doc.setSelection(r)}
            />
          </div>
          {useStore.getState().showLyrics && doc.song.lyrics && doc.song.lyrics.length > 0 && <LyricsStrip />}
          <PaneHandle />
          <div className="panel" style={{ height: panelHeight }}>
            {mode === "play" ? <PlayPanel onOpenFile={openFile} /> : <EditPanel />}
          </div>
        </div>
      ) : (
        <div className={`drop-zone ${dragOver ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}
        >
          <div style={{ fontSize: 48 }}>⬇</div>
          <div style={{ fontSize: 18 }}>Drop a .tabsong file here</div>
          <div className="muted">or use 📂 Open above, or pick a song in Play</div>
        </div>
      ))}

      {/* Soundfont loader */}
      {a.loading && (
        <div className="loader">
          <div>Loading banjo soundfont…</div>
          <div className="bar"><div style={{ width: `${Math.round(a.loadProgress * 100)}%` }} /></div>
          <div className="muted tiny">{Math.round(a.loadProgress * 32)} / 32 MB</div>
        </div>
      )}

      {/* Practice overlay */}
      {practice && (
        <PracticePlayer
          song={practice.song}
          milestone={practice.milestone}
          isExercise={practice.isExercise}
          onClose={() => { setPractice(null); audioEngine.stop(); if (doc.song) audioEngine.load(doc.song); }}
        />
      )}

      {/* Print area */}
      {printSong && (
        <div className="print-area">
          <TabCanvas song={printSong} dark={false} showChords={useStore.getState().showChords}
            showNoteNames={useStore.getState().showNoteNames} liveOpenMidi={a.liveTuning.open} />
        </div>
      )}
    </div>
  );
}

function PaneHandle() {
  const panelHeight = useStore((s) => s.panelHeight);
  const setPanelHeight = useStore((s) => s.setPanelHeight);
  const base = useRef<number | null>(null);
  const startY = useRef(0);
  return (
    <div className="pane-handle"
      onPointerDown={(e) => { base.current = panelHeight; startY.current = e.clientY; (e.target as Element).setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (base.current != null) setPanelHeight(base.current - (e.clientY - startY.current)); }}
      onPointerUp={() => { base.current = null; }}
    >
      <div className="grip" />
    </div>
  );
}

function LyricsStrip() {
  const a = useAudio();
  const doc = useDoc();
  const lyrics = doc.song?.lyrics ?? [];
  let cur = -1;
  lyrics.forEach((l, i) => { if (l.t <= a.positionEighth) cur = i; });
  return (
    <div className="lyrics">
      {lyrics.map((l, i) => (
        <div key={i} className={i === cur ? "cur" : ""}>{l.text}</div>
      ))}
    </div>
  );
}
