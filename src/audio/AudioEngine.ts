// Port of AudioEngine.swift to the Web Audio API + spessasynth (a full SF2
// synthesizer running in an AudioWorklet). We load the bundled GeneralUser-GS
// soundfont, pick the GM "Banjo" program (105) on channel 0 and percussion on
// channel 9, and run our own eighth-note grid scheduler (with live tempo, swing,
// octave shift, loop and a generic backbeat) just like the native player.

import { WorkletSynthesizer } from "spessasynth_lib";
import { TabSong, TabNote, TabEvent, Tuning, allPresets, eighthsPerMeasure, totalEighths } from "../model/tabsong";

const BANJO_CHANNEL = 0;
const DRUM_CHANNEL = 9;
const BANJO_PROGRAM = 105;

export interface AudioState {
  ready: boolean;
  soundSource: string;
  loading: boolean;
  loadProgress: number; // 0..1 for the soundfont download
  isPlaying: boolean;
  positionEighth: number;
  totalEighths: number;
  playheadEvent: number | null;
  tempo: number;
  swing: number;
  octaveShift: number;
  drumsOn: boolean;
  loopOn: boolean;
  drumVolume: number;
  liveTuning: Tuning;
}

type Listener = () => void;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private synth: WorkletSynthesizer | null = null;
  private song: TabSong | null = null;

  private state: AudioState = {
    ready: false,
    soundSource: "—",
    loading: false,
    loadProgress: 0,
    isPlaying: false,
    positionEighth: 0,
    totalEighths: 0,
    playheadEvent: null,
    tempo: 108,
    swing: 0,
    octaveShift: 0,
    drumsOn: false,
    loopOn: false,
    drumVolume: 0.6,
    liveTuning: allPresets[1],
  };

  private listeners = new Set<Listener>();
  private timer: number | null = null;
  private activeNotes = new Set<number>(); // banjo notes currently ringing
  private noteOffTimers: number[] = [];
  private initPromise: Promise<void> | null = null;

  // MARK: - Reactivity (useSyncExternalStore-friendly)

  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = (): AudioState => this.state;

  private set(patch: Partial<AudioState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  // MARK: - Setup (must be triggered from a user gesture for audio to start)

  async init(): Promise<void> {
    if (this.synth) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    this.set({ loading: true });
    const ctx = new AudioContext();
    this.ctx = ctx;
    await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}spessasynth_processor.min.js`);
    const buffer = await this.fetchSoundfont();
    const synth = new WorkletSynthesizer(ctx);
    synth.connect(ctx.destination);
    await synth.soundBankManager.addSoundBank(buffer, "main");
    await synth.isReady;
    synth.programChange(BANJO_CHANNEL, BANJO_PROGRAM);
    this.synth = synth;
    this.set({ ready: true, loading: false, loadProgress: 1, soundSource: "GeneralUser GS — Banjo" });
  }

  private async fetchSoundfont(): Promise<ArrayBuffer> {
    const url = `${import.meta.env.BASE_URL}GeneralUser-GS.sf2`;
    const res = await fetch(url);
    if (!res.ok || !res.body) return res.arrayBuffer();
    const total = Number(res.headers.get("Content-Length")) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        if (total) this.set({ loadProgress: received / total });
      }
    }
    const out = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out.buffer;
  }

  resumeContext() {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  // MARK: - Loading songs

  load(song: TabSong) {
    this.stop();
    this.song = song;
    const opens = [...song.tuning.strings].sort((a, b) => a.n - b.n).map((t) => t.midi);
    const match = allPresets.find((p) => p.open.length === opens.length && p.open.every((v, i) => v === opens[i]));
    this.set({
      tempo: song.tempo,
      swing: song.swing,
      totalEighths: totalEighths(song),
      positionEighth: 0,
      liveTuning: match ?? { name: song.tuning.name, open: opens },
    });
  }

  // Swap an edited song in without disturbing tempo/tuning/octave.
  refresh(song: TabSong) {
    const wasPlaying = this.state.isPlaying;
    if (wasPlaying) this.stop();
    this.song = song;
    const tot = totalEighths(song);
    this.set({ totalEighths: tot, positionEighth: this.state.positionEighth > tot ? 0 : this.state.positionEighth });
  }

  // MARK: - Live setters

  setTempo(v: number) { this.set({ tempo: v }); }
  setSwing(v: number) { this.set({ swing: v }); }
  setOctaveShift(v: number) { this.set({ octaveShift: v }); }
  setDrumsOn(v: boolean) { this.set({ drumsOn: v }); }
  setLoopOn(v: boolean) { this.set({ loopOn: v }); }
  setDrumVolume(v: number) { this.set({ drumVolume: v }); }
  setLiveTuning(t: Tuning) { this.set({ liveTuning: t }); }

  // MARK: - Transport

  togglePlay() {
    if (this.state.isPlaying) this.stop();
    else void this.play();
  }

  async play() {
    if (!this.synth) await this.init();
    if (!this.song || this.state.isPlaying || !this.synth) return;
    this.resumeContext();
    const startAt = this.state.positionEighth >= this.state.totalEighths ? 0 : this.state.positionEighth;
    this.set({ isPlaying: true });
    this.run(this.song, startAt);
  }

  stop() {
    if (this.timer != null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.noteOffTimers.forEach((t) => clearTimeout(t));
    this.noteOffTimers = [];
    this.set({ isPlaying: false, playheadEvent: null });
    this.allNotesOff();
  }

  seekToStart() {
    const wasPlaying = this.state.isPlaying;
    this.stop();
    this.set({ positionEighth: 0 });
    if (wasPlaying) void this.play();
  }

  seekToEighth(i: number) {
    const wasPlaying = this.state.isPlaying;
    this.stop();
    this.set({ positionEighth: Math.max(0, Math.min(this.state.totalEighths, i)) });
    if (wasPlaying) void this.play();
  }

  private allNotesOff() {
    if (!this.synth) return;
    this.activeNotes.clear();
    this.synth.stopAll(true);
  }

  // MARK: - Scheduler (real-time eighth grid; mirrors the native run() loop)

  private run(song: TabSong, startEighth: number) {
    const eventAt = new Map<number, TabEvent>();
    const ordinalAt = new Map<number, number>();
    let cursor = 0;
    song.events.forEach((ev, ord) => {
      eventAt.set(cursor, ev);
      ordinalAt.set(cursor, ord);
      cursor += Math.max(1, ev.d);
    });
    const total = cursor;
    const epm = eighthsPerMeasure(song);

    let i = startEighth;
    let nextTime = performance.now();

    const tick = () => {
      if (!this.state.isPlaying) return;
      if (i >= total) {
        if (this.state.loopOn) {
          this.allNotesOff();
          i = 0;
        } else {
          this.set({ positionEighth: total, isPlaying: false, playheadEvent: null });
          this.allNotesOff();
          return;
        }
      }

      this.set({ positionEighth: i });

      const ev = eventAt.get(i);
      if (ev) {
        this.set({ playheadEvent: ordinalAt.get(i) ?? null });
        this.fireEvent(ev, i);
      }
      if (this.state.drumsOn) this.fireDrums(i, epm);

      const dur = this.eighthSeconds(i) * 1000;
      nextTime += dur;
      i += 1;
      const delay = Math.max(0, nextTime - performance.now());
      this.timer = window.setTimeout(tick, delay);
    };
    tick();
  }

  private fireEvent(ev: TabEvent, startEighth: number) {
    if (!this.synth) return;
    const lengthSeconds = this.eventSeconds(ev, startEighth);
    for (const note of ev.notes) {
      const midi = this.pitch(note);
      const shifted = this.clampMidi(midi + this.state.octaveShift * 12);
      const vel = 78 + (shifted % 5);
      this.synth.noteOn(BANJO_CHANNEL, shifted, vel);
      this.activeNotes.add(shifted);
      const stopAfter = Math.max(0.12, lengthSeconds * 1.08);
      const t = window.setTimeout(() => {
        this.synth?.noteOff(BANJO_CHANNEL, shifted);
        this.activeNotes.delete(shifted);
      }, stopAfter * 1000);
      this.noteOffTimers.push(t);
    }
  }

  // A single pitch (Neck fret click / Theory "Hear").
  playNote(midi: number, velocity = 84, hold = 1.2) {
    if (!this.synth) {
      void this.init().then(() => this.playNote(midi, velocity, hold));
      return;
    }
    this.resumeContext();
    const m = this.clampMidi(midi + this.state.octaveShift * 12);
    this.synth.noteOn(BANJO_CHANNEL, m, velocity);
    this.activeNotes.add(m);
    window.setTimeout(() => {
      this.synth?.noteOff(BANJO_CHANNEL, m);
      this.activeNotes.delete(m);
    }, hold * 1000);
  }

  // Strum a chord with a slight roll (down = low-to-high).
  strum(midis: number[], down = true) {
    if (!this.synth) {
      void this.init().then(() => this.strum(midis, down));
      return;
    }
    this.resumeContext();
    const ordered = [...midis].sort((a, b) => (down ? a - b : b - a));
    ordered.forEach((m, idx) => {
      const mm = this.clampMidi(m + this.state.octaveShift * 12);
      window.setTimeout(() => {
        this.synth?.noteOn(BANJO_CHANNEL, mm, 82);
        this.activeNotes.add(mm);
        window.setTimeout(() => {
          this.synth?.noteOff(BANJO_CHANNEL, mm);
          this.activeNotes.delete(mm);
        }, 1500);
      }, idx * 30);
    });
  }

  // Generic backbeat: kick on odd beats, snare on even, closed hi-hat every eighth.
  private fireDrums(i: number, epm: number) {
    if (!this.synth) return;
    const pos = i % epm;
    const onBeat = pos % 2 === 0;
    const beat = Math.floor(pos / 2);
    const kick = 36, snare = 38, hat = 42;
    const v = Math.max(1, Math.min(127, Math.round(this.state.drumVolume * 127)));
    const hatVel = onBeat ? v : Math.round(v * 0.7);
    this.synth.noteOn(DRUM_CHANNEL, hat, hatVel);
    window.setTimeout(() => this.synth?.noteOff(DRUM_CHANNEL, hat), 60);
    if (onBeat) {
      const drum = beat % 2 === 0 ? kick : snare;
      this.synth.noteOn(DRUM_CHANNEL, drum, v);
      window.setTimeout(() => this.synth?.noteOff(DRUM_CHANNEL, drum), 120);
    }
  }

  // MARK: - Pitch / tuning / timing

  private pitch(note: TabNote): number {
    const idx = note.str - 1;
    const open = this.state.liveTuning.open;
    if (idx >= 0 && idx < open.length) return open[idx] + note.fret;
    return note.midi;
  }
  private clampMidi(m: number): number {
    return Math.max(0, Math.min(127, m));
  }
  private straightEighth(): number {
    return 60.0 / Math.max(20, this.state.tempo) / 2.0;
  }
  private eighthSeconds(i: number): number {
    const e = this.straightEighth();
    const beat = 2 * e;
    const firstFrac = 0.5 + 0.25 * Math.max(0, Math.min(1, this.state.swing));
    return i % 2 === 0 ? beat * firstFrac : beat * (1 - firstFrac);
  }
  private eventSeconds(ev: TabEvent, startEighth: number): number {
    let s = 0;
    for (let k = 0; k < Math.max(1, ev.d); k++) s += this.eighthSeconds(startEighth + k);
    return s;
  }
}

export const audioEngine = new AudioEngine();
