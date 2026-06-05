import { useStore } from "../state/store";

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function ColorPalette({ onClose }: { onClose: () => void }) {
  const colorHex = useStore((s) => s.colorHex);
  const setColorHex = useStore((s) => s.setColorHex);
  const resetColors = useStore((s) => s.resetColors);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 320 }}>
        <h3>Note colors</h3>
        <p className="muted tiny">Same note = same colour, on string labels and fret numbers.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, margin: "12px 0" }}>
          {NAMES.map((n, i) => (
            <label key={i} className="gap8" style={{ gap: 6 }}>
              <input
                type="color"
                value={colorHex[i]}
                onChange={(e) => setColorHex(i, e.target.value.toUpperCase())}
                style={{ width: 28, height: 24, border: "none", background: "none", padding: 0 }}
              />
              <span className="tiny" style={{ fontFamily: "ui-monospace, monospace" }}>{n}</span>
            </label>
          ))}
        </div>
        <div className="gap8" style={{ justifyContent: "space-between" }}>
          <button className="btn small" onClick={resetColors}>Reset to defaults</button>
          <button className="btn small primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
