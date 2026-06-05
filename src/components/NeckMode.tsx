import { useEffect, useMemo, useRef, useState } from "react";
import { audioEngine } from "../audio/AudioEngine";
import { useAudio } from "../state/useAudio";
import { useDoc } from "../state/doc";
import { ChordNamer, QUALITIES } from "../model/chords";

const MAX_FRET = 12;

export function NeckMode() {
  const a = useAudio();
  const doc = useDoc();
  const open = a.liveTuning.open;
  const nStr = Math.max(1, open.length);
  const isBanjo5 = nStr === 5;
  const shortString = (s: number) => isBanjo5 && s === 5;

  const [frets, setFrets] = useState<Record<number, number>>({});
  const [muted, setMuted] = useState<Set<number>>(new Set());
  const [dur, setDur] = useState(2);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [chRoot, setChRoot] = useState(7);
  const [chQual, setChQual] = useState("");

  const played = useMemo(() => {
    const out: { str: number; fret: number; midi: number }[] = [];
    for (let s = 1; s <= nStr; s++) {
      if (muted.has(s)) continue;
      const f = frets[s] ?? 0;
      if (shortString(s) && f !== 0 && f < 5) continue;
      out.push({ str: s, fret: f, midi: open[s - 1] + f });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frets, muted, open, nStr]);

  const chordName = ChordNamer.name(played.map((p) => p.midi));

  function setChord() {
    const ivals = QUALITIES.find((q) => q.key === chQual)?.ivals ?? [0, 4, 7];
    const tones = new Set(ivals.map((v) => (((chRoot + v) % 12) + 12) % 12));
    const nf: Record<number, number> = {};
    const nm = new Set<number>();
    for (let s = 1; s <= nStr; s++) {
      const op = open[s - 1];
      if (shortString(s)) {
        if (tones.has(((op % 12) + 12) % 12)) nf[s] = 0;
        else nm.add(s);
        continue;
      }
      let found = -1;
      for (let f = 0; f <= 5; f++) if (tones.has((((op + f) % 12) + 12) % 12)) { found = f; break; }
      if (found >= 0) nf[s] = found;
      else nm.add(s);
    }
    setFrets(nf);
    setMuted(nm);
    setLastAdded(null);
    const midis: number[] = [];
    for (let s = 1; s <= nStr; s++) if (!nm.has(s)) midis.push(open[s - 1] + (nf[s] ?? 0));
    audioEngine.strum(midis, true);
  }

  return (
    <div className="mode-body" style={{ padding: 18 }}>
      <div className="col" style={{ maxWidth: 760 }}>
        {/* readout */}
        <div className="gap12" style={{ alignItems: "flex-start" }}>
          <span style={{ fontSize: 24, fontWeight: 700, color: "var(--accent)" }}>{chordName}</span>
          <div className="col" style={{ gap: 1 }}>
            <span className="muted">
              {played.length === 0 ? "all strings muted" : played.map((p) => `${p.str}:${ChordNamer.note(open[p.str - 1] + p.fret)}`).join("  ")}
            </span>
            <span className="muted tiny">Tuning: {a.liveTuning.name} — change it in the Play tab</span>
          </div>
        </div>

        {/* chord picker */}
        <div className="outline gap8">
          <span className="label">▦ Pick a chord</span>
          <select value={chRoot} onChange={(e) => setChRoot(Number(e.target.value))}>
            {ChordNamer.names.map((n, i) => <option key={i} value={i}>{n}</option>)}
          </select>
          <select value={chQual} onChange={(e) => setChQual(e.target.value)}>
            {QUALITIES.map((q) => <option key={q.key} value={q.key}>{q.label}</option>)}
          </select>
          <button className="btn small" onClick={setChord}>↓ Set on neck</button>
        </div>

        <Fretboard
          open={open}
          nStr={nStr}
          isBanjo5={isBanjo5}
          frets={frets}
          muted={muted}
          onTap={(s, f, mode) => {
            if (mode === "gutter") {
              const nm = new Set(muted);
              const nf = { ...frets };
              if (nm.has(s)) nm.delete(s);
              else if ((nf[s] ?? 0) !== 0) nf[s] = 0;
              else nm.add(s);
              setMuted(nm);
              setFrets(nf);
            } else {
              if (shortString(s) && f < 5) return;
              const nm = new Set(muted);
              nm.delete(s);
              const nf = { ...frets, [s]: (frets[s] === f ? 0 : f) };
              setMuted(nm);
              setFrets(nf);
              if (!nm.has(s)) audioEngine.playNote(open[s - 1] + (nf[s] ?? 0));
            }
            setLastAdded(null);
          }}
        />

        {/* controls */}
        <div className="col" style={{ gap: 12 }}>
          <div className="gap8">
            <button className="btn" onClick={() => audioEngine.strum(played.map((p) => p.midi), true)}>🪕 Strum</button>
            <button className="btn" onClick={() => audioEngine.strum(played.map((p) => p.midi), false)}>↑</button>
            <button className="btn" onClick={() => { setFrets({}); setMuted(new Set()); }}>All open</button>
            <button className="btn" onClick={() => setMuted(new Set(Array.from({ length: nStr }, (_, i) => i + 1)))}>Mute all</button>
          </div>
          <div className="gap8">
            <span className="muted">Add as</span>
            <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
              <option value={1}>Eighth</option>
              <option value={2}>Quarter</option>
              <option value={4}>Half</option>
            </select>
            <button
              className="btn"
              disabled={played.length === 0 || !doc.song}
              onClick={() => {
                doc.addChordEvent(played.map((p) => ({ str: p.str, fret: p.fret })), open, dur);
                setLastAdded(ChordNamer.name(played.map((p) => p.midi)));
              }}
            >
              ＋ Add chord to tab
            </button>
            {lastAdded && <span className="tiny" style={{ color: "var(--green)" }}>Added {lastAdded} →</span>}
          </div>
          <p className="muted tiny">
            Click a fret to stop a string · click the ○/✕ gutter to toggle open vs muted · the chord is added after
            the current tab selection (or at the end). {!doc.song && "Load a song in Play to enable adding."}
          </p>
        </div>
      </div>
    </div>
  );
}

function Fretboard(props: {
  open: number[];
  nStr: number;
  isBanjo5: boolean;
  frets: Record<number, number>;
  muted: Set<number>;
  onTap: (str: number, fret: number, mode: "gutter" | "fret") => void;
}) {
  const { open, nStr, isBanjo5, frets, muted } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 700, h: 0 });

  const labelW = 56, topPad = 12, botPad = 24;
  const height = nStr * 44 + topPad + botPad;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setSize({ w: entries[0].contentRect.width, h: height }));
    ro.observe(el);
    setSize({ w: el.clientWidth || 700, h: height });
    return () => ro.disconnect();
  }, [height]);

  const rowH = (height - topPad - botPad) / nStr;
  const xNut = labelW;
  const fretW = Math.max(18, (size.w - labelW - 14) / MAX_FRET);
  const stringY = (i: number) => topPad + rowH * (i + 0.5);
  const shortStr = (s: number) => isBanjo5 && s === 5;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, height);

    const line = "rgba(255,255,255,0.32)";
    const markers = new Set([3, 5, 7, 10, 12]);
    // inlay markers
    for (const f of markers) {
      const x = xNut + fretW * (f - 0.5);
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.beginPath();
      ctx.arc(x, stringY(0) - rowH * 0.5 + 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // strings
    for (let i = 0; i < nStr; i++) {
      const y = stringY(i);
      ctx.strokeStyle = line;
      ctx.lineWidth = shortStr(i + 1) ? 0.6 : 1;
      ctx.beginPath();
      ctx.moveTo(xNut, y);
      ctx.lineTo(size.w - 8, y);
      ctx.stroke();
    }
    if (isBanjo5) {
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(xNut, stringY(nStr - 1) - rowH * 0.45, fretW * 5, rowH * 0.9);
    }
    // nut + fret wires
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(xNut, stringY(0) - rowH * 0.5);
    ctx.lineTo(xNut, stringY(nStr - 1) + rowH * 0.5);
    ctx.stroke();
    ctx.font = "9px -apple-system, system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let f = 1; f <= MAX_FRET; f++) {
      const x = xNut + fretW * f;
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, stringY(0) - rowH * 0.5);
      ctx.lineTo(x, stringY(nStr - 1) + rowH * 0.5);
      ctx.stroke();
      ctx.fillText(`${f}`, x - fretW / 2, stringY(nStr - 1) + rowH * 0.5 + 12);
    }
    // gutter labels + dots
    for (let i = 0; i < nStr; i++) {
      const s = i + 1, y = stringY(i);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = "11px -apple-system, system-ui, sans-serif";
      ctx.fillText(ChordNamer.note(open[i]), 14, y);
      const isMuted = muted.has(s);
      const f = frets[s] ?? 0;
      const sym = isMuted ? "✕" : f === 0 ? "○" : "";
      if (sym) {
        ctx.fillStyle = isMuted ? "rgba(255,92,92,0.8)" : "#34c759";
        ctx.font = "14px -apple-system, system-ui, sans-serif";
        ctx.fillText(sym, 38, y);
      }
      if (!isMuted && f > 0) {
        const x = xNut + fretW * (f - 0.5);
        const r = Math.min(rowH, fretW) * 0.36;
        ctx.fillStyle = "#4f9cff";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 11px -apple-system, system-ui, sans-serif";
        ctx.fillText(`${f}`, x, y);
      }
    }
  }, [size, height, frets, muted, open, nStr, isBanjo5, rowH, fretW, xNut]);

  function onClick(e: React.MouseEvent) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const row = Math.floor((y - topPad) / rowH);
    if (row < 0 || row >= nStr) return;
    const s = row + 1;
    if (x < xNut) {
      props.onTap(s, 0, "gutter");
    } else {
      let f = Math.ceil((x - xNut) / fretW);
      f = Math.min(Math.max(1, f), MAX_FRET);
      props.onTap(s, f, "fret");
    }
  }

  return (
    <div ref={wrapRef} className="neck-wrap">
      <canvas ref={canvasRef} onClick={onClick} style={{ display: "block", cursor: "pointer" }} />
    </div>
  );
}
