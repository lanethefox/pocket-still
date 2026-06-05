// Port of TabDrawView.swift — renders a tab to a <canvas> (screen + export) and
// supports selecting / dragging / keyboard-editing notes. The same layout that
// drives the screen also drives any PDF/print, so what you see is what you get.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TabSong } from "../model/tabsong";
import {
  buildLayout, TabLayout, LINE_SPACING, LEFT_MARGIN, STEM_LEN, PlacedNote,
} from "../model/layout";
import { ChordNamer } from "../model/chords";
import { Theory } from "../model/theory";
import { NoteRef, refEq, useDoc } from "../state/doc";

const PC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

interface Palette {
  bg: string; ink: string; faint: string; secondary: string; accent: string;
  blue: string; orange: string; purple: string; teal: string; box: string;
}
const DARK: Palette = {
  bg: "#16181d", ink: "#e9eaed", faint: "#5b5e66", secondary: "#9a9da5", accent: "#4f9cff",
  blue: "#5b9cff", orange: "#ff9f3c", purple: "#c07bff", teal: "#4fd0e0", box: "#1d2026",
};
const LIGHT: Palette = {
  bg: "#ffffff", ink: "#1c1c1e", faint: "#bcbcc2", secondary: "#6b6e76", accent: "#0a84ff",
  blue: "#1366d6", orange: "#c2650a", purple: "#8e3fd6", teal: "#0f93a8", box: "#ffffff",
};

export interface TabCanvasProps {
  song: TabSong;
  editable?: boolean;
  playheadEvent?: number | null;
  showNoteNames?: boolean;
  liveOpenMidi?: number[];
  colorEnabled?: boolean;
  noteColors?: string[]; // 12 hex strings
  showChords?: boolean;
  showHeader?: boolean;
  selection?: NoteRef | null;
  onSelect?: (r: NoteRef | null) => void;
  dark?: boolean;
}

interface DragState {
  ref: NoteRef;
  dragging: boolean;
  point: { x: number; y: number };
  target: { string: number; event: number } | null;
}

export function TabCanvas(props: TabCanvasProps) {
  const {
    song, editable = false, playheadEvent = null, showNoteNames = false, liveOpenMidi,
    colorEnabled = false, noteColors = [], showChords = false, showHeader = true,
    selection = null, onSelect, dark = true,
  } = props;

  const doc = useDoc();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<NoteRef | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [, forceRedraw] = useState(0);
  const fretBuffer = useRef("");
  const lastDigit = useRef(0);

  const displayStrings = liveOpenMidi?.length;
  const layout = useMemo(() => buildLayout(song, width, displayStrings), [song, width, displayStrings]);
  const pal = dark ? DARK : LIGHT;

  // track container width (responsive)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0].contentRect.width;
      if (w > 1) setWidth(w);
    });
    ro.observe(el);
    setWidth(el.clientWidth || 800);
    return () => ro.disconnect();
  }, []);

  // ----- geometry helpers -----
  const openMidiFor = useCallback(
    (i: number): number | null => {
      if (liveOpenMidi && i >= 0 && i < liveOpenMidi.length) return liveOpenMidi[i];
      if (i >= 0 && i < layout.openMidi.length) return layout.openMidi[i];
      return null;
    },
    [liveOpenMidi, layout]
  );

  const colorForPC = useCallback(
    (pc: number): string | null => {
      if (!colorEnabled || noteColors.length !== 12) return null;
      return noteColors[((pc % 12) + 12) % 12];
    },
    [colorEnabled, noteColors]
  );

  const noteAt = useCallback(
    (p: { x: number; y: number }): NoteRef | null => {
      let hit: NoteRef | null = null;
      let best = Infinity;
      for (const n of layout.notes) {
        const r = n.rect;
        if (p.x >= r.x - 5 && p.x <= r.x + r.w + 5 && p.y >= r.y - 5 && p.y <= r.y + r.h + 5) {
          const d = Math.hypot(r.x + r.w / 2 - p.x, r.y + r.h / 2 - p.y);
          if (d < best) { best = d; hit = { event: n.eventIndex, note: n.noteIndex }; }
        }
      }
      return hit;
    },
    [layout]
  );

  const systemAt = useCallback(
    (y: number): number => {
      let best = 0; let bd = Infinity;
      for (let s = 0; s < Math.max(1, layout.systemCount); s++) {
        const d = Math.abs(layout.systemTopY(s) + layout.staffHeight / 2 - y);
        if (d < bd) { bd = d; best = s; }
      }
      return best;
    },
    [layout]
  );
  const stringAt = useCallback(
    (p: { x: number; y: number }): number => {
      const s = systemAt(p.y);
      const i = Math.round((p.y - layout.systemTopY(s)) / LINE_SPACING);
      return Math.max(1, Math.min(layout.stringCount, i + 1));
    },
    [layout, systemAt]
  );
  const nearestColumnEvent = useCallback(
    (p: { x: number; y: number }): number | null => {
      const s = systemAt(p.y);
      const cols = layout.columns.filter((c) => c.system === s);
      if (cols.length === 0) return layout.columns[layout.columns.length - 1]?.eventIndex ?? null;
      return cols.reduce((a, b) => (Math.abs(a.x - p.x) < Math.abs(b.x - p.x) ? a : b)).eventIndex;
    },
    [layout, systemAt]
  );

  // ----- drawing -----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const h = layout.totalHeight + 16;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, width, selection, hover, playheadEvent, showNoteNames, colorEnabled, noteColors, showChords, dark, editable]);

  function line(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, w: number, color: string) {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(s, x, y);
  }
  function textCentered(ctx: CanvasRenderingContext2D, s: string, cx: number, cy: number, font: string, color: string) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s, cx, cy);
  }

  function draw(ctx: CanvasRenderingContext2D) {
    const L = layout;
    ctx.clearRect(0, 0, width, L.totalHeight + 16);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, L.totalHeight + 16);

    if (showHeader) {
      text(ctx, song.title, LEFT_MARGIN, 8, "bold 17px -apple-system, system-ui, sans-serif", pal.ink);
      if (song.artist) text(ctx, song.artist, LEFT_MARGIN, 30, "11px -apple-system, system-ui, sans-serif", pal.secondary);
    }

    // staff lines + string labels + barlines
    for (let s = 0; s < Math.max(1, L.systemCount); s++) {
      const left = LEFT_MARGIN, right = L.systemRight(s);
      for (let i = 0; i < L.stringCount; i++) {
        const y = L.stringY(s, i);
        line(ctx, left, y, right, y, 0.7, pal.faint);
        const m = openMidiFor(i);
        if (m != null) {
          const lbl = PC_NAMES[((m % 12) + 12) % 12];
          textCentered(ctx, lbl, 24, y, `${colorEnabled ? "bold" : "500"} 10px -apple-system, system-ui, sans-serif`, colorForPC(m) ?? pal.ink);
        }
      }
      const topY = L.stringY(s, 0), botY = L.stringY(s, L.stringCount - 1);
      line(ctx, left, topY, left, botY, 1.2, pal.faint);
      line(ctx, right, topY, right, botY, 1.2, pal.faint);
    }
    for (const b of L.barlines) {
      const topY = L.stringY(b.system, 0), botY = L.stringY(b.system, L.stringCount - 1);
      line(ctx, b.x, topY, b.x, botY, 1.4, pal.faint);
    }

    drawRhythm(ctx);

    // playhead highlight
    if (playheadEvent != null) {
      const col = L.columns.find((c) => c.eventIndex === playheadEvent);
      if (col) {
        ctx.fillStyle = hexA(pal.accent, 0.16);
        ctx.fillRect(col.x - 12, col.topY - 14, 24, col.botY - col.topY + 28);
      }
    }

    // drag-target affordance
    const drag = dragRef.current;
    if (drag?.dragging && drag.target) {
      const col = L.columns.find((c) => c.eventIndex === drag.target!.event);
      if (col) {
        const y = L.stringY(col.system, drag.target.string - 1);
        line(ctx, col.x - 12, y, col.x + 12, y, 2, hexA(pal.accent, 0.5));
      }
    }

    // notes
    const numFont = "600 13px ui-monospace, Menlo, monospace";
    for (const n of L.notes) {
      const ref = { event: n.eventIndex, note: n.noteIndex };
      if (drag?.dragging && refEq(drag.ref, ref)) continue;

      // white-ish box behind the number so the staff line doesn't cross it
      ctx.fillStyle = pal.bg;
      ctx.fillRect(n.rect.x - 1, n.rect.y + 1, n.rect.w + 2, n.rect.h - 2);

      if (editable && refEq(hover, ref) && !refEq(selection, ref)) {
        ctx.fillStyle = hexA(pal.accent, 0.1);
        roundRect(ctx, n.rect.x - 2, n.rect.y - 2, n.rect.w + 4, n.rect.h + 4, 4);
        ctx.fill();
      }
      const selected = refEq(selection, ref);
      if (selected) {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        roundRect(ctx, n.rect.x - 2, n.rect.y - 2, n.rect.w + 4, n.rect.h + 4, 4);
        ctx.stroke();
      }
      const label = noteLabel(n);
      const cx = n.rect.x + n.rect.w / 2, cy = n.rect.y + n.rect.h / 2;
      textCentered(ctx, label, cx, cy, numFont, selected ? pal.accent : (noteColorOf(n) ?? pal.ink));

      if (n.lh != null) {
        textCentered(ctx, `${n.lh}`, n.rect.x + n.rect.w / 2, n.rect.y - 10, "bold 9px -apple-system, system-ui, sans-serif", pal.blue);
      }
      if (n.rh != null) {
        const col = L.columns.find((c) => c.eventIndex === n.eventIndex);
        if (col) textCentered(ctx, n.rh, col.x, col.botY + STEM_LEN + 22, "bold 9px -apple-system, system-ui, sans-serif", pal.orange);
      }
    }

    // technique markers
    for (const col of L.columns) {
      if (col.tech) textCentered(ctx, col.tech, col.x, col.topY - 24, "600 9px -apple-system, system-ui, sans-serif", pal.purple);
    }

    // dragged ghost
    if (drag?.dragging) {
      const n = L.notes.find((x) => x.eventIndex === drag.ref.event && x.noteIndex === drag.ref.note);
      if (n) {
        const str = drag.target?.string ?? n.stringIdx + 1;
        const col = drag.target ? L.columns.find((c) => c.eventIndex === drag.target!.event) : undefined;
        const cx = col?.x ?? drag.point.x;
        const cy = L.stringY(col?.system ?? systemAt(drag.point.y), str - 1);
        ctx.fillStyle = hexA(pal.accent, 0.18);
        roundRect(ctx, cx - 9, cy - 9, 18, 18, 4);
        ctx.fill();
        textCentered(ctx, `${n.fret}`, cx, cy, numFont, pal.accent);
      }
    }

    if (showChords) drawChordAnnotations(ctx);
  }

  function drawRhythm(ctx: CanvasRenderingContext2D) {
    const L = layout;
    const c = pal.secondary;
    for (const col of L.columns) {
      if (col.dur > 2) continue;
      const topY = col.botY + 8, botY = topY + STEM_LEN;
      line(ctx, col.x, topY, col.x, botY, 1.0, c);
      if (col.dur === 1 && col.beamGroup < 0) line(ctx, col.x, botY, col.x + 7, botY - 8, 1.4, c);
    }
    const groups = new Map<number, typeof L.columns>();
    for (const col of L.columns) {
      if (col.beamGroup < 0) continue;
      const arr = groups.get(col.beamGroup) ?? [];
      arr.push(col);
      groups.set(col.beamGroup, arr);
    }
    for (const cols of groups.values()) {
      const f = cols.reduce((a, b) => (a.x < b.x ? a : b));
      const l = cols.reduce((a, b) => (a.x > b.x ? a : b));
      const y = f.botY + 8 + STEM_LEN;
      line(ctx, f.x, y, l.x, y, 2.4, c);
    }
  }

  function drawChordAnnotations(ctx: CanvasRenderingContext2D) {
    const L = layout;
    const byEvent = new Map<number, PlacedNote[]>();
    for (const n of L.notes) {
      const arr = byEvent.get(n.eventIndex) ?? [];
      arr.push(n);
      byEvent.set(n.eventIndex, arr);
    }
    const rootCount = new Map<number, number>();
    const labels: { col: (typeof L.columns)[number]; name: string; root: number }[] = [];
    for (const col of L.columns) {
      const ns = byEvent.get(col.eventIndex) ?? [];
      if (ns.length < 2) continue;
      const midis = ns.map((pn) => { const o = openMidiFor(pn.stringIdx); return o == null ? null : o + pn.fret; }).filter((x): x is number => x != null);
      const name = ChordNamer.name(midis);
      if (name.includes("(")) continue;
      const root = chordRootPC(name);
      if (root == null) continue;
      rootCount.set(root, (rootCount.get(root) ?? 0) + 1);
      labels.push({ col, name, root });
    }
    let tonic: number | null = null; let bestN = -1;
    for (const [r, n] of rootCount) if (n > bestN) { bestN = n; tonic = r; }
    for (const { col, name, root } of labels) {
      const display = name.split("/")[0];
      textCentered(ctx, display, col.x, col.topY - 18, "bold 11px -apple-system, system-ui, sans-serif", pal.teal);
      if (tonic != null) {
        const deg = Theory.degreeLabels[(((root - tonic) % 12) + 12) % 12];
        textCentered(ctx, deg, col.x, col.topY - 33, "600 9px -apple-system, system-ui, sans-serif", hexA(pal.teal, 0.75));
      }
    }
  }

  function chordRootPC(name: string): number | null {
    if (!name) return null;
    let s = name[0];
    if (name[1] === "#") s += "#";
    const i = PC_NAMES.indexOf(s);
    return i < 0 ? null : i;
  }
  function noteColorOf(n: PlacedNote): string | null {
    const open = openMidiFor(n.stringIdx);
    if (open == null) return null;
    return colorForPC(open + n.fret);
  }
  function noteLabel(n: PlacedNote): string {
    if (!showNoteNames) return `${n.fret}`;
    const open = openMidiFor(n.stringIdx);
    if (open == null) return `${n.fret}`;
    return PC_NAMES[(((open + n.fret) % 12) + 12) % 12];
  }

  // ----- pointer interaction -----
  function localPoint(e: React.PointerEvent): { x: number; y: number } {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  const onPointerDown = (e: React.PointerEvent) => {
    const p = localPoint(e);
    const hit = noteAt(p);
    canvasRef.current?.focus();

    if (editable && !hit && e.detail === 2) {
      const str = stringAt(p);
      const after = nearestColumnEvent(p) ?? (song.events.length - 1);
      const r = doc.addNoteAfter(after, str);
      if (r) { onSelect?.(r); }
      return;
    }
    onSelect?.(hit);
    if (editable && hit) {
      dragRef.current = { ref: hit, dragging: false, point: p, target: null };
      canvasRef.current?.setPointerCapture(e.pointerId);
    }
    fretBuffer.current = "";
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = localPoint(e);
    const drag = dragRef.current;
    if (editable && drag) {
      drag.dragging = true;
      drag.point = p;
      const str = stringAt(p);
      const ev = nearestColumnEvent(p) ?? drag.ref.event;
      drag.target = { string: str, event: ev };
      forceRedraw((x) => x + 1);
      return;
    }
    if (editable) {
      const h = noteAt(p);
      if (!refEq(h, hover)) setHover(h);
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (editable && drag?.dragging && drag.target) {
      doc.moveNote(drag.ref, drag.target.string, drag.target.event);
    }
    canvasRef.current?.releasePointerCapture?.(e.pointerId);
    forceRedraw((x) => x + 1);
  };

  // ----- keyboard editing -----
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!editable) return;
    const sel = selection;
    const key = e.key;
    if (key === "Backspace" || key === "Delete") {
      if (sel) { doc.deleteNote(sel); onSelect?.(null); }
      e.preventDefault(); return;
    }
    if (key === "ArrowDown") { if (sel) nudgeString(sel, +1); e.preventDefault(); return; }
    if (key === "ArrowUp") { if (sel) nudgeString(sel, -1); e.preventDefault(); return; }
    if (key === "ArrowLeft") { doc.selectStep(-1); onSelect?.(useDoc.getState().selection); e.preventDefault(); return; }
    if (key === "ArrowRight") { doc.selectStep(+1); onSelect?.(useDoc.getState().selection); e.preventDefault(); return; }
    if (!sel) return;
    if (key === "+" || key === "=") { doc.nudgeFret(sel, +1); e.preventDefault(); return; }
    if (key === "-" || key === "_") { doc.nudgeFret(sel, -1); e.preventDefault(); return; }
    if (/^[0-9]$/.test(key)) {
      const now = performance.now();
      fretBuffer.current = now - lastDigit.current < 800 ? fretBuffer.current + key : key;
      lastDigit.current = now;
      doc.setFret(sel, Math.min(24, parseInt(fretBuffer.current, 10)));
      e.preventDefault(); return;
    }
    const lk = key.toLowerCase();
    if (lk === "h") { doc.setTech(sel, "H"); e.preventDefault(); }
    else if (lk === "p") { doc.setTech(sel, "Po"); e.preventDefault(); }
    else if (lk === "l") { doc.setTech(sel, "Sl"); e.preventDefault(); }
    else if (lk === "t") { doc.setRH(sel, "T"); e.preventDefault(); }
    else if (lk === "i") { doc.setRH(sel, "I"); e.preventDefault(); }
    else if (lk === "m") { doc.setRH(sel, "M"); e.preventDefault(); }
  };

  function nudgeString(ref: NoteRef, d: number) {
    if (ref.event >= song.events.length || ref.note >= song.events[ref.event].notes.length) return;
    const cur = song.events[ref.event].notes[ref.note].str;
    const ns = Math.max(1, Math.min(layout.stringCount, cur + d));
    if (ns !== cur) {
      const r = doc.moveNote(ref, ns, ref.event);
      if (r) onSelect?.(r);
    }
  }

  return (
    <div ref={wrapRef} className="tabcanvas-wrap" style={{ background: pal.bg }}>
      <canvas
        ref={canvasRef}
        tabIndex={editable ? 0 : -1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        style={{ display: "block", outline: "none", cursor: editable ? (hover ? "grab" : "default") : "default", touchAction: editable ? "none" : "auto" }}
      />
    </div>
  );
}

// ----- canvas helpers -----
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function hexA(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
