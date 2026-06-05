import { useEffect, useMemo, useState } from "react";
import { audioEngine } from "../audio/AudioEngine";
import { useAudio } from "../state/useAudio";
import { useDoc } from "../state/doc";
import { Theory } from "../model/theory";
import { ChordNamer } from "../model/chords";
import { beatsPerMeasure } from "../model/tabsong";
import { TabSheet, Seg } from "./common";

export function TheoryMode() {
  const a = useAudio();
  const doc = useDoc();
  const [sub, setSub] = useState<"explain" | "nashville">("explain");
  const [root, setRoot] = useState(7);
  const [minor, setMinor] = useState(false);
  const [keyInit, setKeyInit] = useState(false);

  // guess the key from the song once
  useEffect(() => {
    if (keyInit || !doc.song) return;
    setKeyInit(true);
    const s = doc.song;
    const third = s.tuning.strings.find((t) => t.n === 3);
    if (third) setRoot(((third.midi % 12) + 12) % 12);
    const credit = (s.credit ?? "") + s.tuning.name + (s.note ?? "");
    if (credit.toLowerCase().includes("sawmill") || credit.toLowerCase().includes("minor")) setMinor(true);
  }, [doc.song, keyInit]);

  if (!doc.song) return <div className="mode-body" style={{ padding: 18 }} />;

  return (
    <div className="mode-body" style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ height: 200, overflow: "auto", borderBottom: "1px solid var(--border)" }}>
        <TabSheet
          song={doc.song}
          playheadEvent={a.isPlaying ? a.playheadEvent : null}
          liveOpenMidi={a.liveTuning.open}
          selection={doc.selection}
          onSelect={(r) => doc.setSelection(r)}
        />
      </div>
      <div className="control-bar">
        <Seg value={sub} options={[{ label: "Explainer", value: "explain" }, { label: "Nashville Numbers", value: "nashville" }]} onChange={setSub} />
        <span className="spacer" />
        <span className="muted">Key</span>
        <select value={root} onChange={(e) => setRoot(Number(e.target.value))}>
          {ChordNamer.names.map((n, i) => <option key={i} value={i}>{n}</option>)}
        </select>
        <select value={minor ? "min" : "maj"} onChange={(e) => setMinor(e.target.value === "min")}>
          <option value="maj">major</option>
          <option value="min">minor</option>
        </select>
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: 18 }}>
        {sub === "explain" ? <ExplainPanel root={root} minor={minor} /> : <NashvillePanel root={root} minor={minor} />}
      </div>
    </div>
  );
}

function ExplainPanel({ root, minor }: { root: number; minor: boolean }) {
  const doc = useDoc();
  const sel = doc.selection;
  const song = doc.song;
  const valid = sel && song && sel.event < song.events.length && sel.note < song.events[sel.event].notes.length;

  return (
    <div className="col" style={{ gap: 16 }}>
      {valid ? <SelectedCard root={root} minor={minor} /> : (
        <p className="muted" style={{ fontSize: 18 }}>Click any fret number in the tab above to learn about it.</p>
      )}
      <hr style={{ border: "none", borderTop: "1px solid var(--border)", width: "100%" }} />
      <Glossary />
    </div>
  );
}

function SelectedCard({ root, minor }: { root: number; minor: boolean }) {
  const doc = useDoc();
  const song = doc.song!;
  const sel = doc.selection!;
  const ev = song.events[sel.event];
  const note = ev.notes[sel.note];
  const open = song.tuning.strings.find((t) => t.n === note.str)?.midi ?? 55;
  const midi = open + note.fret;
  const pc = ((midi % 12) + 12) % 12;

  const Row = (p: { title: string; value: string; note: string }) => (
    <div className="gap12" style={{ alignItems: "flex-start" }}>
      <span className="label" style={{ width: 130 }}>{p.title}</span>
      <div className="col" style={{ gap: 1 }}>
        <span>{p.value}</span>
        <span className="muted tiny">{p.note}</span>
      </div>
    </div>
  );

  return (
    <div className="card col" style={{ gap: 12 }}>
      <div className="gap12" style={{ alignItems: "flex-start" }}>
        <span style={{ fontSize: 34, fontWeight: 700, color: "var(--accent)" }}>{ChordNamer.note(midi)}</span>
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <b>string {note.str}, fret {note.fret}{note.fret === 0 ? " (open)" : ""}</b>
          <span className="muted tiny">open string: {ChordNamer.note(open)} · MIDI {midi}</span>
        </div>
        <button className="btn small" onClick={() => audioEngine.playNote(midi)}>🔊 Hear</button>
      </div>
      <Row title="Scale degree" value={`${Theory.degree(pc, root)}  in ${Theory.pcName(root)} ${minor ? "minor" : "major"}`} note="Its Nashville number — where this note sits relative to the key's root." />
      <Row title="Interval from root" value={cap(Theory.interval(pc, root))} note={`Distance from ${Theory.pcName(root)} up to this note.`} />
      <Row title="Duration" value={Theory.durName(ev.d)} note="How long this beat lasts." />
      {ev.tech && <Row title={Theory.techExplain(ev.tech)[0]} value={ev.tech} note={Theory.techExplain(ev.tech)[1]} />}
      {note.lh != null && <Row title="Left hand" value={Theory.lhExplain(note.lh)} note="Which fretting finger plays it." />}
      {note.rh != null && <Row title="Right hand" value={Theory.rhExplain(note.rh)} note="Which picking finger strikes it." />}
    </div>
  );
}

function Glossary() {
  const G = (t: string, b: string) => (
    <div className="gap8" style={{ alignItems: "flex-start" }}>
      <b className="tiny" style={{ width: 110 }}>{t}</b>
      <span className="muted tiny" style={{ flex: 1 }}>{b}</span>
    </div>
  );
  return (
    <div className="col" style={{ gap: 8 }}>
      <h3>Reading the tab</h3>
      {G("The 5 lines", "Each line is a string; the top line is the 1st string, bottom is the 5th. The letters at the left are the open-string pitches.")}
      {G("A number", "A fret to press on that string. 0 means play the string open.")}
      {G("Stems & beams", "Show rhythm: beamed pairs are eighth notes, an un-beamed note is a quarter note.")}
      {G("H / Po / Sl", "Hammer-on, pull-off, slide — see the explanations by selecting a note that uses them.")}
      {G("Colored marks", "Blue = left-hand finger, orange = right-hand picking finger, purple = technique.")}
    </div>
  );
}

function NashvillePanel({ root, minor }: { root: number; minor: boolean }) {
  const doc = useDoc();
  const chords = Theory.diatonic(root, minor);
  const measures = useMemo(() => {
    const s = doc.song;
    if (!s) return [];
    const perMeasure = Math.max(1, beatsPerMeasure(s)) * 2;
    const out: string[][] = [];
    let cur: string[] = [];
    let acc = 0;
    for (const ev of s.events) {
      const top = ev.notes.reduce((a, b) => (a.midi > b.midi ? a : b), ev.notes[0]);
      const pc = (((top?.midi ?? 0) % 12) + 12) % 12;
      cur.push(Theory.degree(pc, root));
      acc += Math.max(1, ev.d);
      if (acc >= perMeasure) { out.push(cur); cur = []; acc = 0; }
    }
    if (cur.length) out.push(cur);
    return out;
  }, [doc.song, root]);

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="col" style={{ gap: 6 }}>
        <h3>Nashville Number System</h3>
        <p className="muted">
          Instead of letter names, each chord/note is a number for its position in the key — so a song transposes to any key
          just by keeping the numbers. Key: {Theory.pcName(root)} {minor ? "minor" : "major"}.
        </p>
      </div>
      <h3>Numbers in this key</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8 }}>
        {chords.map((c, i) => (
          <div key={i} className="card" style={{ textAlign: "center", padding: 8 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "var(--accent)" }}>{c.num}</div>
            <div>{c.name}</div>
            <div className="muted" style={{ fontSize: 8 }}>{c.role}</div>
          </div>
        ))}
      </div>
      <hr style={{ border: "none", borderTop: "1px solid var(--border)", width: "100%" }} />
      <h3>This tune as numbers</h3>
      <p className="muted tiny">The melody (top note of each beat) written as Nashville numbers, grouped by measure.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10 }}>
        {measures.map((m, i) => (
          <div key={i} className="card gap8" style={{ padding: "5px 8px" }}>
            <span className="tiny muted" style={{ width: 16, textAlign: "right" }}>{i + 1}</span>
            <span style={{ fontFamily: "ui-monospace, monospace" }}>{m.join(" ")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
