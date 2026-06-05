import { useState } from "react";
import { audioEngine } from "../audio/AudioEngine";
import { useAudio } from "../state/useAudio";
import { useDoc } from "../state/doc";
import { LIBRARY, loadLibrarySong } from "../model/library";
import { presetsForStrings, midiName, Tuning, allPresets } from "../model/tabsong";
import { useStore, activeConfig, instrumentStrings } from "../state/store";
import { SliderField, Toggle } from "./common";

export function PlayPanel({ onOpenFile }: { onOpenFile: () => void }) {
  const a = useAudio();
  const doc = useDoc();
  const cfg = useStore(activeConfig);
  const [showCustom, setShowCustom] = useState(false);
  const strings = instrumentStrings(cfg.instrument);
  const presets = presetsForStrings(strings);

  async function pick(resource: string) {
    const s = await loadLibrarySong(resource);
    if (!s) return;
    doc.loadSong(s, `${resource}.tabsong`);
    audioEngine.load(useDoc.getState().song!);
  }

  const song = doc.song;

  return (
    <div className="col">
      {/* song selector */}
      <div className="gap8">
        <span className="label">🎵 Song</span>
        <select
          value=""
          onChange={(e) => {
            if (e.target.value === "__open") onOpenFile();
            else if (e.target.value) pick(e.target.value);
          }}
        >
          <option value="">{song?.title ?? "Choose a song"}</option>
          {LIBRARY.map((l) => (
            <option key={l.resource} value={l.resource}>{l.title}</option>
          ))}
          <option value="__open">Open file…</option>
        </select>
      </div>

      {song && (
        <div className="col" style={{ gap: 2 }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{song.title}</div>
          {song.artist && <div className="muted">{song.artist}</div>}
          {song.credit && <div className="muted tiny">{song.credit}</div>}
        </div>
      )}

      {/* transport */}
      <div className="col" style={{ gap: 8 }}>
        <div className="transport">
          <button title="Start" onClick={() => audioEngine.seekToStart()}>⏮</button>
          <button className="play" title="Play/Pause" onClick={() => audioEngine.togglePlay()}>
            {a.isPlaying ? "⏸" : "▶"}
          </button>
          <button title="Stop" onClick={() => audioEngine.stop()}>⏹</button>
        </div>
        <div className="progress">
          <div style={{ width: `${(a.positionEighth / Math.max(1, a.totalEighths)) * 100}%` }} />
        </div>
      </div>

      {/* instrument + tuning */}
      <div className="row">
        <InstrumentControl />
        <div className="field">
          <div className="label">🔧 Tuning</div>
          <select
            value={presets.some((p) => p.name === a.liveTuning.name) ? a.liveTuning.name : "__current"}
            onChange={(e) => {
              if (e.target.value === "__custom") setShowCustom(true);
              else {
                const t = presets.find((p) => p.name === e.target.value);
                if (t) audioEngine.setLiveTuning(t);
              }
            }}
          >
            {presets.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
            {!presets.some((p) => p.name === a.liveTuning.name) && (
              <option value="__current">{a.liveTuning.name} (current)</option>
            )}
            <option value="__custom">Custom…</option>
          </select>
          <div className="muted tiny">
            {a.liveTuning.open.map((m, i) => `${i + 1}:${midiName(m)}`).join("  ")}
          </div>
        </div>
      </div>

      {/* octave / tempo / swing */}
      <div className="row">
        <SliderField label="↕ Octave" value={a.octaveShift} min={-2} max={2} step={1}
          display={`${a.octaveShift >= 0 ? "+" : ""}${a.octaveShift}`} width={120}
          onChange={(v) => audioEngine.setOctaveShift(Math.round(v))} />
        <SliderField label="⏱ Tempo" value={a.tempo} min={40} max={220} step={1}
          display={`${Math.round(a.tempo)}`} width={160} onChange={(v) => audioEngine.setTempo(v)} />
        <SliderField label="🎶 Swing" value={a.swing} min={0} max={1} step={0.05}
          display={`${Math.round(a.swing * 100)}%`} width={140} onChange={(v) => audioEngine.setSwing(v)} />
      </div>

      {/* drums + loop */}
      <div className="gap12">
        <Toggle checked={a.drumsOn} onChange={(v) => audioEngine.setDrumsOn(v)}>🥁 Standard drum beat</Toggle>
        {a.drumsOn && (
          <input type="range" min={0} max={1} step={0.05} value={a.drumVolume}
            style={{ width: 110 }} onChange={(e) => audioEngine.setDrumVolume(parseFloat(e.target.value))} />
        )}
        <Toggle checked={a.loopOn} onChange={(v) => audioEngine.setLoopOn(v)}>🔁 Loop</Toggle>
      </div>

      <div className="muted tiny">〜 {a.soundSource}</div>

      {showCustom && (
        <CustomTuning
          initial={a.liveTuning.open}
          onApply={(open) => { audioEngine.setLiveTuning({ name: "Custom", open }); setShowCustom(false); }}
          onCancel={() => setShowCustom(false)}
        />
      )}
    </div>
  );
}

function InstrumentControl() {
  const cfg = useStore(activeConfig);
  const setInstrument = useStore((s) => s.setInstrument);
  const a = useAudio();
  return (
    <div className="field">
      <div className="label">🪕 Instrument</div>
      <div className="seg">
        {(["banjo5", "tenor4"] as const).map((inst) => (
          <button
            key={inst}
            className={cfg.instrument === inst ? "active" : ""}
            onClick={() => {
              setInstrument(inst);
              const strings = inst === "banjo5" ? 5 : 4;
              if (a.liveTuning.open.length !== strings) {
                audioEngine.setLiveTuning(presetsForStrings(strings)[0] ?? a.liveTuning);
              }
            }}
          >
            {inst === "banjo5" ? "5-string" : "4-string"}
          </button>
        ))}
      </div>
    </div>
  );
}

function CustomTuning(props: { initial: number[]; onApply: (open: number[]) => void; onCancel: () => void }) {
  const [working, setWorking] = useState<number[]>(props.initial);
  const set = (i: number, v: number) => setWorking((w) => w.map((x, idx) => (idx === i ? Math.max(24, Math.min(96, v)) : x)));
  return (
    <div className="scrim" onClick={props.onCancel}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 340 }}>
        <h3>Custom Tuning</h3>
        <p className="muted tiny">Set the open pitch of each string (1 = highest).</p>
        <div className="col" style={{ gap: 8, margin: "10px 0" }}>
          {working.map((m, i) => (
            <div key={i} className="gap8">
              <span style={{ width: 70 }}>String {i + 1}</span>
              <button className="btn small" onClick={() => set(i, m - 1)}>–</button>
              <span style={{ width: 56, fontFamily: "ui-monospace, monospace" }}>{midiName(m)}</span>
              <button className="btn small" onClick={() => set(i, m + 1)}>+</button>
            </div>
          ))}
        </div>
        <div className="gap8">
          <button className="btn small" onClick={() => setWorking((w) => [...w, w[w.length - 1] ?? 55])}>Add string</button>
          <button className="btn small" onClick={() => setWorking((w) => (w.length > 1 ? w.slice(0, -1) : w))}>Remove</button>
          <span className="spacer" />
          <button className="btn small" onClick={props.onCancel}>Cancel</button>
          <button className="btn small primary" onClick={() => props.onApply(working)}>Apply</button>
        </div>
      </div>
    </div>
  );
}

export const _presets = allPresets as Tuning[];
