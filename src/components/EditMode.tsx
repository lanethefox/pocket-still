import { useDoc } from "../state/doc";
import { midiName } from "../model/tabsong";

export function EditHelpBar() {
  return (
    <div className="control-bar" style={{ fontSize: 11 }}>
      <span>✍️</span>
      <span className="muted tiny">
        Drag a note to move it · type digits to set fret · ↑↓ change string · ←→ select · +/− nudge ·
        Delete removes · double-click empty staff to add · h/p/l = hammer/pull/slide · t/i/m = picking finger
      </span>
    </div>
  );
}

export function EditPanel() {
  const doc = useDoc();
  const song = doc.song;
  const sel = doc.selection;
  const note = doc.selectedNote();

  return (
    <div className="col">
      <div className="gap8" style={{ justifyContent: "space-between" }}>
        <h3>Edit</h3>
        <div className="gap8">
          <button className="btn small" onClick={() => doc.insertEvent()}>＋ Add note</button>
          <button className="btn small" disabled={!sel} onClick={() => doc.addNoteToSelectedEvent()}>
            ＋ Add chord tone
          </button>
        </div>
      </div>

      {sel && note && song ? (
        <NoteEditor />
      ) : (
        <p className="muted">Click a fret number in the tab above to select and edit a note. Use <b>Add note</b> to append a new one.</p>
      )}

      <hr style={{ border: "none", borderTop: "1px solid var(--border)", width: "100%" }} />
      <p className="muted tiny">
        Tip: edits play back live and are kept in the song. Use ⬇ in the toolbar to download the edited .tabsong.
      </p>
    </div>
  );
}

function NoteEditor() {
  const doc = useDoc();
  const song = doc.song!;
  const sel = doc.selection!;
  const note = doc.selectedNote()!;
  const strings = [...song.tuning.strings].sort((a, b) => a.n - b.n);
  const ev = song.events[sel.event];

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row" style={{ gap: 20 }}>
        <div className="field">
          <span className="muted tiny">String</span>
          <select value={note.str} onChange={(e) => doc.updateSelectedNote((n) => { n.str = Number(e.target.value); })}>
            {strings.map((s) => <option key={s.n} value={s.n}>{s.n} ({midiName(s.midi)})</option>)}
          </select>
        </div>
        <div className="field">
          <span className="muted tiny">Fret</span>
          <div className="gap8">
            <button className="btn small" onClick={() => doc.updateSelectedNote((n) => { n.fret = Math.max(0, n.fret - 1); })}>–</button>
            <span style={{ width: 24, textAlign: "center", fontFamily: "ui-monospace, monospace" }}>{note.fret}</span>
            <button className="btn small" onClick={() => doc.updateSelectedNote((n) => { n.fret = Math.min(24, n.fret + 1); })}>+</button>
          </div>
        </div>
        <div className="field">
          <span className="muted tiny">Duration</span>
          <select value={ev.d} onChange={(e) => doc.updateSelectedEvent((x) => { x.d = Number(e.target.value); })}>
            <option value={1}>Eighth</option>
            <option value={2}>Quarter</option>
            <option value={3}>Dotted Q</option>
            <option value={4}>Half</option>
          </select>
        </div>
      </div>
      <div className="row" style={{ gap: 20 }}>
        <div className="field">
          <span className="muted tiny">Right hand</span>
          <select value={note.rh ?? ""} onChange={(e) => doc.updateSelectedNote((n) => { n.rh = e.target.value || null; })}>
            <option value="">—</option>
            <option value="T">T thumb</option>
            <option value="I">I index</option>
            <option value="M">M middle</option>
          </select>
        </div>
        <div className="field">
          <span className="muted tiny">Left hand</span>
          <select value={note.lh ?? 0} onChange={(e) => doc.updateSelectedNote((n) => { const v = Number(e.target.value); n.lh = v === 0 ? null : v; })}>
            <option value={0}>—</option>
            {[1, 2, 3, 4].map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div className="field">
          <span className="muted tiny">Technique</span>
          <select value={ev.tech ?? ""} onChange={(e) => doc.updateSelectedEvent((x) => { x.tech = e.target.value || null; })}>
            <option value="">—</option>
            <option value="H">H hammer</option>
            <option value="Po">Po pull-off</option>
            <option value="Sl">Sl slide</option>
          </select>
        </div>
        <div className="field" style={{ justifyContent: "flex-end" }}>
          <button className="btn small danger" onClick={() => doc.deleteSelectedNote()}>🗑 Delete</button>
        </div>
      </div>
    </div>
  );
}
